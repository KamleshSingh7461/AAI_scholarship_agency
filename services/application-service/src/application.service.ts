import { BadRequestException, ConflictException, ForbiddenException, Inject, Injectable, Logger, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { SAMPLE_UNIVERSITY_ID, courseOffered, Events, hasRole, Role, sportEligible, type StaffPushRequestedEvent, type UniversityAlertEvent } from '@aci/contracts';
import { APP_CONFIG, assertSecondPerson, AuditService, OutboxService, RedisService, refNo, type AuthUser } from '@aci/nest-common';
import type { ApplicationConfig } from './config';
import { PrismaService } from './prisma.service';
import { Clients, type AthleteSummary, type ProgramView } from './clients';
import { AwardService } from './award.service';
import { ApplicationStateMachine } from './state-machine';
import { CONSENT_VERSION, consentNote, consentRecord, consentTerms, waitsForAthlete, WITH_OUR_TEAM, type ConsentRecord } from './consent';
import { DEAD, REQUEST_ACTIVE, TERMINAL, freeLimitReached, limitMessage } from './free-limits';
import { universitySees } from './university-view';
import type { AgencyConsentDto, ConfirmApplicationDto, ConfirmApprovalDto, CreateApplicationDto, StaffCreateApplicationDto, UniversityDecisionDto } from './dto';
import type { Application, Prisma } from './generated/prisma';

const NOTHING_WAITING = { approvalRecordedById: null, approvalRecordedByRole: null, approvalRecordedAt: null, approvalNote: null, approvalDocumentId: null };
const NOT_RETURNED = { approvalReturnedAt: null, approvalReturnReason: null };

@Injectable()
export class ApplicationService {
  private readonly logger = new Logger(ApplicationService.name);

  constructor(
    @Inject(APP_CONFIG) private readonly config: ApplicationConfig,
    private readonly prisma: PrismaService,
    private readonly clients: Clients,
    private readonly outbox: OutboxService,
    private readonly audit: AuditService,
    private readonly awards: AwardService,
    private readonly sm: ApplicationStateMachine,
    private readonly redis: RedisService,
  ) {}

  private checkEligibility(athlete: AthleteSummary, program: ProgramView) {
    const problems: string[] = [];
    if (!athlete.canApply) problems.push(athlete.status === 'REJECTED' ? 'Your profile was not approved. Please contact us' : 'Fill in the short form first');
    if (program.minAge && (athlete.age ?? 0) < program.minAge) problems.push(`Minimum age is ${program.minAge}`);
    if (program.maxAge && (athlete.age ?? 99) > program.maxAge) problems.push(`Maximum age is ${program.maxAge}`);
    if (program.genderEligibility !== 'ANY' && athlete.gender !== program.genderEligibility) problems.push(`Open to ${program.genderEligibility.toLowerCase()} athletes only${athlete.gender ? '' : '. Add your gender in your profile'}`);
    // Shared rule (also used by the mobile app's badges): older profile names such as "Swimming" or "Kho-Kho" count as their canonical sport.
    if (!sportEligible(athlete.primarySport, program.eligibleSports)) problems.push(`Open to: ${program.eligibleSports.join(', ')}`);
    if (problems.length) throw new BadRequestException({ message: problems[0], code: 'NOT_ELIGIBLE', problems });
  }

  /**
   * One application per scholarship, the platform-wide cap on open applications and, for athletes applying
   * themselves without a membership, the non-member limits (open applications, different universities).
   * Returns the member's end date, used to show members' applications first to universities.
   */
  private async assertCanApply(athleteUserId: string, program: { id: string; universityId: string }, enforceMembership: boolean): Promise<Date | null> {
    const [dup, open, ms] = await Promise.all([
      this.prisma.application.findFirst({ where: { athleteUserId, programId: program.id, status: { notIn: DEAD } } }),
      this.prisma.application.count({ where: { athleteUserId, status: { notIn: TERMINAL } } }),
      this.clients.membership(athleteUserId),
    ]);
    if (dup) throw new ConflictException({ message: 'You already have an application for this scholarship', code: 'DUPLICATE_APPLICATION', applicationId: dup.id });
    if (open >= this.config.env.MAX_OPEN_APPLICATIONS) {
      throw new ConflictException({ message: `You can have at most ${this.config.env.MAX_OPEN_APPLICATIONS} open applications`, code: 'TOO_MANY_APPLICATIONS' });
    }
    // The free limits must hold even when the membership check is down: refuse for now rather than let anyone through.
    if (enforceMembership && !ms) {
      throw new ServiceUnavailableException({ message: 'We could not check your membership just now. Please try again in a minute.', code: 'MEMBERSHIP_CHECK_UNAVAILABLE' });
    }
    if (enforceMembership && ms && !ms.member) {
      const [applications, requests] = await Promise.all([
        this.prisma.application.findMany({ where: { athleteUserId, status: { notIn: DEAD } }, select: { universityId: true, status: true } }),
        this.prisma.universityRequest.findMany({ where: { athleteUserId, status: { in: REQUEST_ACTIVE } }, select: { universityId: true, status: true } }),
      ]);
      const hit = freeLimitReached(ms.limits, applications, requests, program.universityId);
      if (hit) throw new ConflictException({ message: limitMessage(hit), code: 'MEMBERSHIP_REQUIRED', limit: hit.limit });
    }
    return ms?.member && ms.endsAt ? new Date(ms.endsAt) : null;
  }

  private baseData(athlete: AthleteSummary, program: ProgramView) {
    return {
      athleteUserId: athlete.userId,
      athleteProfileId: athlete.profileId,
      athleteCode: athlete.athleteCode,
      athleteName: athlete.fullName ?? 'Athlete',
      athletePhone: athlete.phone,
      whatsappNumber: athlete.whatsappNumber,
      athleteEmail: athlete.email,
      sport: athlete.primarySport,
      isMinor: athlete.isMinor,
      guardian: (athlete.guardian ?? undefined) as any,
      programId: program.id,
      programName: program.name,
      universityId: program.universityId,
      universityName: program.university?.name ?? '',
      academicYear: program.academicYear,
      durationYears: program.durationYears,
      currency: program.value.currency,
      annualValue: BigInt(program.value.annualValue),
      totalValue: BigInt(program.value.totalValue),
      usdInrRate4: program.value.usdInrRate4,
      programSnapshot: program as any,
    };
  }

  private feeTerms() {
    return { companyName: this.config.env.COMPANY_LEGAL_NAME, feeBps: this.config.env.AGENCY_FEE_BPS, taxBps: this.config.env.AGENCY_FEE_TAX_BPS };
  }

  /** The agency-fee consent text the athlete must accept before applying to this program. */
  async consentFor(user: AuthUser, programId: string) {
    const [athlete, program] = await Promise.all([this.clients.athleteByUser(user.id), this.clients.program(programId)]);
    return consentTerms(this.feeTerms(), athlete, program);
  }

  /** Consent is rebuilt here from server-side data; the client only says which version it showed and that it was accepted. */
  private acceptedConsent(athlete: AthleteSummary, program: ProgramView, given: AgencyConsentDto, meta: { ip?: string; userAgent?: string }): ConsentRecord {
    if (!given?.accepted) throw new BadRequestException({ message: 'You must accept the admin fee terms to apply', code: 'CONSENT_REQUIRED' });
    if (given.version !== CONSENT_VERSION) {
      throw new ConflictException({ message: 'The admin fee terms have been updated. Please reload the page and review them again.', code: 'CONSENT_OUTDATED' });
    }
    if (athlete.isMinor && !given.guardianName?.trim()) {
      throw new BadRequestException({ message: 'You are under 18: a parent or guardian must give this consent and enter their name', code: 'GUARDIAN_CONSENT_REQUIRED' });
    }
    return consentRecord(consentTerms(this.feeTerms(), athlete, program, given.guardianName), athlete.fullName ?? 'Athlete', meta);
  }

  // --- An application our team made from an "Apply here" request: the athlete chooses the course and accepts the fee ---

  /** Asks (or reminds) the athlete. Until they answer, the application stays with our team. */
  async askToConfirm(tx: Prisma.TransactionClient, app: Pick<Application, 'id' | 'athleteUserId' | 'whatsappNumber' | 'athleteName' | 'universityName' | 'programName'>) {
    const { count } = await tx.application.updateMany({
      where: { id: app.id, agencyConsentAt: null, status: { in: WITH_OUR_TEAM } },
      data: { confirmAskedAt: new Date(), confirmAskCount: { increment: 1 } },
    });
    if (!count) return;
    await this.outbox.add(tx, Events.NotificationRequested, {
      templateKey: 'application_confirm',
      userId: app.athleteUserId,
      to: { whatsapp: app.whatsappNumber },
      channels: ['WHATSAPP'],
      data: { name: app.athleteName, universityName: app.universityName, programName: app.programName, applicationId: app.id },
    });
  }

  private async mineToConfirm(id: string, user: AuthUser) {
    const app = await this.get(id);
    this.assertCanView(app, user);
    return { app, program: app.programSnapshot as unknown as ProgramView };
  }

  /** The courses to choose from and the fee terms, for the scholarship as it stands in this application. */
  async confirmTerms(id: string, user: AuthUser) {
    const { app, program } = await this.mineToConfirm(id, user);
    if (!waitsForAthlete(app)) throw this.nothingToConfirm();
    const athlete = await this.clients.athleteByUser(user.id);
    return { ...consentTerms(this.feeTerms(), athlete, program), courses: program.courses ?? [], preferredCourse: app.preferredCourse };
  }

  async confirm(id: string, user: AuthUser, dto: ConfirmApplicationDto, meta: { ip?: string; userAgent?: string } = {}) {
    const { app, program } = await this.mineToConfirm(id, user);
    // A second tap is not an error: the first one already did it.
    if (app.confirmAskedAt && app.agencyConsentAt) return app;
    if (!waitsForAthlete(app)) throw this.nothingToConfirm();
    const courses = program.courses ?? [];
    const course = courses.length ? courseOffered(courses, dto.preferredCourse) : dto.preferredCourse.trim();
    if (!course || course.length < 2) {
      throw new BadRequestException({ message: courses.length ? `Choose one of the courses this scholarship covers: ${courses.join(', ')}` : 'Enter the course you want', code: courses.length ? 'COURSE_NOT_OFFERED' : 'COURSE_REQUIRED' });
    }
    const consent = this.acceptedConsent(await this.clients.athleteByUser(user.id), program, dto.consent, meta);
    return this.prisma.$transaction(async (tx) => {
      const { count } = await tx.application.updateMany({
        where: { id, agencyConsentAt: null, status: { in: WITH_OUR_TEAM } },
        data: { preferredCourse: course, agencyConsent: consent as unknown as Prisma.InputJsonValue, agencyConsentAt: new Date(consent.acceptedAt) },
      });
      const now = await tx.application.findUniqueOrThrow({ where: { id } });
      if (!count) {
        if (now.agencyConsentAt) return now;
        throw this.nothingToConfirm();
      }
      await tx.applicationStatusHistory.create({
        data: { applicationId: id, fromStatus: now.status, toStatus: now.status, actorId: user.id, actorRole: user.role, note: `Course: ${course}. ${consentNote(consent)}` },
      });
      // Whoever is checking it goes on; nobody yet: everyone who checks applications.
      await this.outbox.add<StaffPushRequestedEvent>(tx, Events.StaffPushRequested, {
        kind: 'APPLICATION_CONFIRMED',
        ...(now.reviewerId ? { userIds: [now.reviewerId] } : { userIds: [], may: 'applications.review', role: Role.REVIEWER }),
      });
      return now;
    });
  }

  private nothingToConfirm = () => new ConflictException({ message: 'There is nothing to confirm on this application. Reload the page.', code: 'NOTHING_TO_CONFIRM' });

  /** Athlete applies. If the program charges a fee the application waits in PAYMENT_PENDING. */
  async create(user: AuthUser, dto: CreateApplicationDto, meta: { ip?: string; userAgent?: string } = {}) {
    const [athlete, program] = await Promise.all([this.clients.athleteByUser(user.id), this.clients.program(dto.programId)]);
    if (!program.isOpen) throw new ConflictException({ message: 'This scholarship is not accepting applications', code: 'PROGRAM_CLOSED' });
    this.checkEligibility(athlete, program);
    if (program.courses.length && !courseOffered(program.courses, dto.preferredCourse)) {
      throw new BadRequestException({ message: `Choose one of the courses this scholarship covers: ${program.courses.join(', ')}`, code: dto.preferredCourse ? 'COURSE_NOT_OFFERED' : 'COURSE_REQUIRED' });
    }

    const consent = this.acceptedConsent(athlete, program, dto.consent, meta);

    // One submission per athlete at a time, so two quick taps cannot both pass the limit checks below.
    const created = await this.redis.withLock(`apply:${user.id}`, 30_000, async () => {
      const memberUntil = await this.assertCanApply(user.id, program, true);

      const needsPayment = program.fee.totalInr > 0;
      return this.prisma.$transaction(async (tx) => {
        const app = await tx.application.create({
          data: {
            ...this.baseData(athlete, program),
            memberUntil,
            applicationNo: refNo('APP'),
            statement: dto.statement,
            // As the university wrote it, whatever the capitals the athlete's app sent
            preferredCourse: courseOffered(program.courses, dto.preferredCourse) ?? dto.preferredCourse,
            agencyConsent: consent as unknown as Prisma.InputJsonValue,
            agencyConsentAt: new Date(consent.acceptedAt),
            feeBaseInr: BigInt(program.fee.baseInr),
            feeTaxInr: BigInt(program.fee.taxInr),
            feeTotalInr: BigInt(program.fee.totalInr),
            feeExplanation: program.fee.explanation,
            paymentStatus: needsPayment ? 'PENDING' : 'NOT_REQUIRED',
          },
        });
        await tx.applicationStatusHistory.create({
          data: {
            applicationId: app.id,
            toStatus: 'DRAFT',
            actorId: user.id,
            actorRole: user.role,
            note: consentNote(consent),
          },
        });
        if (needsPayment) return this.sm.transition(tx, app, 'PAYMENT_PENDING', user, `Application fee ₹${(program.fee.totalInr / 100).toLocaleString('en-IN')}`);
        const submitted = await this.sm.transition(tx, app, 'SUBMITTED', user, 'No application fee', { submittedAt: new Date() });
        await this.outbox.add(tx, Events.ApplicationSubmitted, { applicationId: app.id, applicationNo: app.applicationNo, athleteUserId: user.id });
        return submitted;
      });
    });
    if (!created) throw new ConflictException({ message: 'Another application is being submitted. Please wait a moment and try again.', code: 'APPLY_IN_PROGRESS' });
    return created;
  }

  /** Staff "Award Scholarship": create on behalf of an athlete, optionally fee-waived and pre-approved by the university. */
  /** `unlisted`: also from a closed programme, i.e. one made for a single athlete and never listed on the website. */
  async staffCreate(actor: AuthUser, dto: StaffCreateApplicationDto, unlisted = false) {
    const [athlete, program] = await Promise.all([this.clients.athleteByUser(dto.athleteUserId), this.clients.program(dto.programId)]);
    if (program.status !== 'PUBLISHED' && !(unlisted && program.status === 'CLOSED')) throw new ConflictException({ message: 'Program is not published', code: 'PROGRAM_CLOSED' });
    if (program.value.annualValue <= 0) throw new ConflictException({ message: 'Set the scholarship value first', code: 'VALUE_REQUIRED' });
    if (dto.universityApproved) {
      if (athlete.status !== 'VERIFIED') throw this.notVerified();
      await this.assertLetter(dto.universityApprovalDocumentId, actor);
    }
    // Staff awarding on an athlete's behalf are not held to the non-member limits.
    const memberUntil = await this.assertCanApply(dto.athleteUserId, program, false);
    const waive = dto.waiveFee || program.fee.totalInr === 0;
    const app = await this.prisma.$transaction(async (tx) => {
      const created = await tx.application.create({
        data: {
          ...this.baseData(athlete, program),
          memberUntil,
          applicationNo: refNo('APP'),
          feeBaseInr: BigInt(waive ? 0 : program.fee.baseInr),
          feeTaxInr: BigInt(waive ? 0 : program.fee.taxInr),
          feeTotalInr: BigInt(waive ? 0 : program.fee.totalInr),
          feeExplanation: waive ? 'Fee waived by staff' : program.fee.explanation,
          feeWaived: !!dto.waiveFee,
          paymentStatus: waive ? 'NOT_REQUIRED' : 'PENDING',
          createdByStaffId: actor.id,
        },
      });
      // The athlete reads this history. An approval that a second person still has to confirm must not show in it.
      const note = dto.universityApproved ? 'Created by staff' : dto.note ?? 'Created by staff';
      await tx.applicationStatusHistory.create({ data: { applicationId: created.id, toStatus: 'DRAFT', actorId: actor.id, actorRole: actor.role, note } });
      await this.audit.log(actor, { action: 'application.staff_create', entityType: 'Application', entityId: created.id, after: dto }, tx);
      if (!waive) return this.sm.transition(tx, created, 'PAYMENT_PENDING', actor, 'Created by staff; awaiting fee');
      let a = await this.sm.transition(tx, created, 'SUBMITTED', actor, note, { submittedAt: new Date() });
      if (dto.universityApproved) {
        a = await this.sm.transition(tx, a, 'UNDER_REVIEW', actor, note);
        a = await this.sm.transition(tx, a, 'FORWARDED_TO_UNIVERSITY', actor, note, { forwardedAt: new Date() });
      }
      return a;
    });
    if (dto.universityApproved) {
      return this.universityDecision(app.id, { decision: 'APPROVED', note: dto.note ?? 'Approved by university (recorded by staff)', documentId: dto.universityApprovalDocumentId }, actor);
    }
    return app;
  }

  async get(id: string): Promise<Application> {
    const a = await this.prisma.application.findUnique({ where: { id } });
    if (!a) throw new NotFoundException({ message: 'Application not found', code: 'NOT_FOUND' });
    return a;
  }

  assertCanView(app: Application, u: AuthUser) {
    if (u.role === Role.ATHLETE && app.athleteUserId !== u.id) throw new NotFoundException({ message: 'Application not found', code: 'NOT_FOUND' });
    if (u.role !== Role.UNIVERSITY_REP) return;
    if (app.universityId !== u.universityId) throw new ForbiddenException({ message: 'Not your university', code: 'FORBIDDEN' });
    // Until our team has sent it, the university does not know it exists.
    if (!universitySees(app)) throw new NotFoundException({ message: 'Application not found', code: 'NOT_FOUND' });
  }

  /** Creates (or reuses) a payment order for the application fee and returns gateway checkout data. */
  async initiatePayment(id: string, user: AuthUser) {
    const app = await this.get(id);
    this.assertCanView(app, user);
    if (app.status !== 'PAYMENT_PENDING') throw new ConflictException({ message: 'This application does not need a payment', code: 'NO_PAYMENT_DUE' });
    const order = await this.clients.createPaymentOrder({
      purpose: 'APPLICATION_FEE',
      referenceType: 'APPLICATION',
      referenceId: app.id,
      userId: app.athleteUserId,
      amount: Number(app.feeTotalInr),
      taxAmount: Number(app.feeTaxInr),
      description: `Application fee ${app.applicationNo} — ${app.programName}`,
      customer: { name: app.athleteName, phone: app.athletePhone, email: app.athleteEmail },
    });
    await this.prisma.application.update({ where: { id }, data: { paymentOrderId: order.orderId } });
    return order;
  }

  /** Called from the payment.succeeded handler. Idempotent. */
  async markPaid(tx: Prisma.TransactionClient, applicationId: string, orderId: string, paidAt: Date) {
    const app = await tx.application.findUnique({ where: { id: applicationId } });
    if (!app) return;
    if (app.status !== 'PAYMENT_PENDING') {
      if (app.paymentStatus !== 'PAID') await tx.application.update({ where: { id: app.id }, data: { paymentStatus: 'PAID', paidAt, paymentOrderId: orderId } });
      return;
    }
    await this.sm.transition(tx, app, 'SUBMITTED', null, 'Application fee paid', { paymentStatus: 'PAID', paidAt, paymentOrderId: orderId, submittedAt: new Date() });
    await this.outbox.add(tx, Events.ApplicationSubmitted, { applicationId: app.id, applicationNo: app.applicationNo, athleteUserId: app.athleteUserId });
  }

  async startReview(id: string, actor: AuthUser, note?: string) {
    const app = await this.get(id);
    return this.prisma.$transaction((tx) => this.sm.transition(tx, app, 'UNDER_REVIEW', actor, note, { reviewerId: actor.id }));
  }

  async forward(id: string, actor: AuthUser, note?: string) {
    const app = await this.get(id);
    if (waitsForAthlete(app)) {
      throw new ConflictException({ message: 'The athlete still has to choose a course and accept the admin fee terms', code: 'ATHLETE_NOT_CONFIRMED' });
    }
    const athlete = await this.clients.athleteByUser(app.athleteUserId);
    if (athlete.status !== 'VERIFIED') {
      throw new ConflictException({ message: "Verify the athlete's profile and documents before forwarding to the university", code: 'ATHLETE_NOT_VERIFIED' });
    }
    return this.prisma.$transaction(async (tx) => {
      const sent = await this.sm.transition(tx, app, 'FORWARDED_TO_UNIVERSITY', actor, note, { forwardedAt: new Date() });
      await this.outbox.add<UniversityAlertEvent>(tx, Events.UniversityAlert, { universityId: app.universityId, kind: 'APPLICATION_NEW', reference: app.applicationNo });
      return sent;
    });
  }

  async reject(id: string, actor: AuthUser, reason: string) {
    const app = await this.get(id);
    const updated = await this.prisma.$transaction((tx) => this.sm.transition(tx, app, 'REJECTED', actor, reason, { rejectionReason: reason }));
    await this.maybeRefund(updated, reason);
    return updated;
  }

  private async maybeRefund(app: Application, reason: string) {
    const snap = app.programSnapshot as unknown as ProgramView;
    if (app.paymentStatus === 'PAID' && app.paymentOrderId && snap?.feeRefundableOnRejection) {
      try {
        await this.clients.requestRefund(app.paymentOrderId, reason);
        await this.prisma.application.update({ where: { id: app.id }, data: { paymentStatus: 'REFUND_REQUESTED' } });
      } catch (err) {
        this.logger.error(`Refund request failed for ${app.applicationNo}: ${(err as Error).message}`);
      }
    }
  }

  /**
   * The university's final decision (MoU: the university keeps the absolute right to accept or reject). A rejection
   * applies at once. An approval is only recorded here: a second person confirms it (confirmApproval) before anything
   * is awarded.
   */
  async universityDecision(id: string, dto: UniversityDecisionDto, actor: AuthUser) {
    const app = await this.get(id);
    this.assertCanView(app, actor);
    // The university's own login is the university speaking. Anyone else has to attach what the university wrote.
    if (dto.documentId || (dto.decision === 'APPROVED' && !hasRole(actor, Role.UNIVERSITY_REP))) await this.assertLetter(dto.documentId, actor);
    if (dto.decision === 'REJECTED') {
      const updated = await this.prisma.$transaction((tx) =>
        this.sm.transition(tx, app, 'UNIVERSITY_REJECTED', actor, dto.note, {
          universityDecisionAt: new Date(),
          universityDecisionById: actor.id,
          universityDecisionNote: dto.note,
          universityApprovalDocumentId: dto.documentId,
          rejectionReason: dto.note,
          ...NOTHING_WAITING,
          ...NOT_RETURNED,
        }),
      );
      await this.maybeRefund(updated, dto.note ?? 'Rejected by university');
      return updated;
    }

    await this.assertCanAward(app);
    if (app.approvalRecordedAt) throw new ConflictException({ message: 'An approval is already recorded and waiting for a second person', code: 'APPROVAL_WAITING' });
    return this.prisma.$transaction(async (tx) => {
      const { count } = await tx.application.updateMany({
        where: { id, status: 'FORWARDED_TO_UNIVERSITY', approvalRecordedAt: null },
        data: { approvalRecordedById: actor.id, approvalRecordedByRole: actor.role, approvalRecordedAt: new Date(), approvalNote: dto.note ?? null, approvalDocumentId: dto.documentId ?? null, ...NOT_RETURNED },
      });
      if (count !== 1) throw new ConflictException({ message: 'Application was changed by someone else, please reload', code: 'STALE' });
      await this.audit.log(actor, { action: 'application.approval_recorded', entityType: 'Application', entityId: id, after: { note: dto.note, documentId: dto.documentId } }, tx);
      await this.outbox.add<StaffPushRequestedEvent>(tx, Events.StaffPushRequested, { kind: 'UNIVERSITY_APPROVED', userIds: [], may: 'awards.confirm', except: [actor.id] });
      return tx.application.findUniqueOrThrow({ where: { id } });
    });
  }

  /** The second person did not accept the recorded approval: it is cleared and the application waits for a decision again. */
  async returnApproval(id: string, reason: string, actor: AuthUser) {
    const app = await this.get(id);
    if (app.status !== 'FORWARDED_TO_UNIVERSITY' || !app.approvalRecordedAt) throw this.nothingWaiting();
    // The university reads the reason only for its own approval; a remark on a letter our team attached stays with us.
    const theirs = app.approvalRecordedByRole === Role.UNIVERSITY_REP;
    return this.prisma.$transaction(async (tx) => {
      const { count } = await tx.application.updateMany({
        where: { id, status: 'FORWARDED_TO_UNIVERSITY', approvalRecordedAt: app.approvalRecordedAt },
        data: { ...NOTHING_WAITING, ...(theirs ? { approvalReturnedAt: new Date(), approvalReturnReason: reason } : {}) },
      });
      if (count !== 1) throw new ConflictException({ message: 'Application was changed by someone else, please reload', code: 'STALE' });
      await tx.applicationNote.create({ data: { applicationId: id, authorId: actor.id, authorName: actor.name ?? actor.phone, body: `Approval sent back: ${reason}` } });
      if (theirs) await this.outbox.add<UniversityAlertEvent>(tx, Events.UniversityAlert, { universityId: app.universityId, kind: 'APPROVAL_RETURNED', reference: app.applicationNo });
      await this.audit.log(
        actor,
        { action: 'application.approval_returned', entityType: 'Application', entityId: id, before: { recordedById: app.approvalRecordedById, documentId: app.approvalDocumentId }, after: { reason } },
        tx,
      );
      return tx.application.findUniqueOrThrow({ where: { id } });
    });
  }

  private nothingWaiting = () => new ConflictException({ message: 'No approval is waiting on this application. Reload the page.', code: 'NOTHING_WAITING' });
  private notVerified = () => new ConflictException({ message: "Verify the athlete's profile and documents before recording the university's approval", code: 'ATHLETE_NOT_VERIFIED' });

  private async assertLetter(documentId: string | undefined, actor: AuthUser) {
    if (!documentId) throw new BadRequestException({ message: "Attach the university's approval letter", code: 'LETTER_REQUIRED' });
    const doc = await this.clients.document(documentId);
    const theirs = actor.role !== Role.UNIVERSITY_REP || doc?.uploadedById === actor.id;
    if (doc?.category !== 'UNIVERSITY_LETTER' || !theirs) throw new BadRequestException({ message: "The attached file is not a university letter. Upload it again.", code: 'LETTER_REQUIRED' });
  }

  private async assertCanAward(app: Application) {
    if (app.status !== 'FORWARDED_TO_UNIVERSITY') {
      throw new ConflictException({ message: `Cannot approve an application in ${app.status}`, code: 'INVALID_TRANSITION' });
    }
    const activeAward = await this.prisma.award.findFirst({
      where: { athleteUserId: app.athleteUserId, status: { in: ['ACTIVE', 'RENEWAL_DUE', 'PENDING_SIGNATURE', 'SUSPENDED'] } },
    });
    if (activeAward) {
      throw new ConflictException({ message: `This athlete already holds scholarship ${activeAward.awardNo}`, code: 'ALREADY_AWARDED' });
    }

    const athlete = await this.clients.athleteByUser(app.athleteUserId);
    if (athlete.status !== 'VERIFIED') throw this.notVerified();
  }

  /** Confirms a recorded approval: reserves a seat, creates the award and sends both agreements for e-signature. */
  async confirmApproval(id: string, dto: ConfirmApprovalDto, actor: AuthUser) {
    const app = await this.get(id);
    if (!app.approvalRecordedAt) throw this.nothingWaiting();
    if (app.universityId === SAMPLE_UNIVERSITY_ID) throw new ConflictException({ message: 'This is sample data for the app stores. It is never awarded.', code: 'SAMPLE' });
    if (app.approvalRecordedAt.getTime() !== new Date(dto.recordedAt).getTime()) {
      throw new ConflictException({ message: 'Another approval was recorded after you opened this. Reload the page and check it again.', code: 'STALE' });
    }
    const alone = assertSecondPerson(actor, [app.approvalRecordedById], dto.soloReason);
    await this.assertCanAward(app);

    // Seat first: if the program is full we stop here and nothing else changes.
    await this.clients.reserveSeat(app.programId, app.id);
    const program = await this.clients.program(app.programId);
    try {
      const award = await this.prisma.$transaction(async (tx) => {
        // Still the approval that was looked at? The row stays locked until the award exists.
        const { count } = await tx.application.updateMany({ where: { id, status: 'FORWARDED_TO_UNIVERSITY', approvalRecordedAt: app.approvalRecordedAt }, data: NOTHING_WAITING });
        if (count !== 1) throw new ConflictException({ message: 'Application was changed by someone else, please reload', code: 'STALE' });
        let a = await this.sm.transition(tx, app, 'UNIVERSITY_APPROVED', actor, app.approvalNote ?? undefined, {
          universityDecisionAt: app.approvalRecordedAt,
          universityDecisionById: app.approvalRecordedById,
          universityDecisionNote: app.approvalNote,
          universityApprovalDocumentId: app.approvalDocumentId,
        });
        await this.audit.log(
          actor,
          { action: 'application.approval_confirmed', entityType: 'Application', entityId: id, before: { recordedById: app.approvalRecordedById }, after: { documentId: app.approvalDocumentId, ...(alone ? { approvedAlone: alone } : {}) } },
          tx,
        );
        const created = await this.awards.createOffer(tx, a, program);
        a = await this.sm.transition(tx, a, 'AGREEMENTS_PENDING', null, 'Scholarship Award Agreement and Representation Agreement sent for signature');
        return created;
      });
      await this.awards.sendInitialEnvelopes(award.id);
    } catch (err) {
      // Roll back the seat hold if we could not record the offer.
      const current = await this.prisma.application.findUnique({ where: { id } });
      if (current?.status === 'FORWARDED_TO_UNIVERSITY') await this.clients.releaseSeat(app.id, 'offer failed').catch(() => undefined);
      throw err;
    }
    return this.prisma.application.findUniqueOrThrow({ where: { id }, include: { award: true } });
  }

  async withdraw(id: string, user: AuthUser, reason?: string) {
    const app = await this.get(id);
    this.assertCanView(app, user);
    const updated = await this.prisma.$transaction(async (tx) => {
      const a = await this.sm.transition(tx, app, 'WITHDRAWN', user, reason ?? 'Withdrawn by athlete');
      if (app.status === 'AGREEMENTS_PENDING') await this.awards.expireOffer(tx, app.id, 'Application withdrawn');
      return a;
    });
    if (['UNIVERSITY_APPROVED', 'AGREEMENTS_PENDING'].includes(app.status)) {
      await this.clients.releaseSeat(app.id, 'withdrawn').catch((e) => this.logger.error(`Seat release failed: ${e.message}`));
      await this.awards.voidPendingEnvelopes(app.id, 'Application withdrawn');
    }
    return updated;
  }
}
