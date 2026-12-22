import { Inject, Injectable } from '@nestjs/common';
import {
  Events,
  Role,
  toMajor,
  type ApplicationStatusChangedEvent,
  type AwardSnapshot,
  type AwardStatusEvent,
  type AwardYearEvent,
  type EnvelopeEvent,
  type NotificationRequestedEvent,
  type PaymentEvent,
  type ProfileReviewedEvent,
  type ProfileSubmittedEvent,
  type UniversityAlertEvent,
  type UniversityAlertKind,
  type UniversityRequestChangedEvent,
  type UserRegisteredEvent,
} from '@aci/contracts';
import { APP_CONFIG, InternalHttpClient, OnEvent, type EventContext } from '@aci/nest-common';
import type { NotificationConfig } from './config';
import { NotificationService } from './notification.service';
import { UNIVERSITY_PUSH } from './staff-push';
import { StaffPushService } from './staff-push.service';

const fmtDate = (iso: string) => new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' });
const money = (minor: number, currency: string) =>
  `${currency === 'INR' ? '₹' : currency === 'USD' ? '$' : `${currency} `}${toMajor(minor).toLocaleString(currency === 'INR' ? 'en-IN' : 'en-US', { maximumFractionDigits: 0 })}`;
const PURPOSE: Record<string, string> = { APPLICATION_FEE: 'scholarship application fee', AGENCY_FEE: 'scholarship admin fee', RENEWAL_FEE: 'scholarship renewal fee' };
const AGREEMENT_NAME: Record<string, string> = {
  SCHOLARSHIP_AWARD: 'Scholarship Award Agreement',
  AGENCY: 'Athlete Representation Agreement',
  SCHOLARSHIP_RENEWAL: 'Scholarship Renewal',
  AGENCY_RENEWAL: 'Representation Agreement Renewal',
};

const UNIVERSITY_ALERT: Record<UniversityAlertKind, string> = {
  APPLICATION_NEW: 'university_new_application',
  APPROVAL_RETURNED: 'university_approval_returned',
  REQUEST_NEW: 'university_new_request',
  SCHOLARSHIP_APPROVED: 'university_item_approved',
  SCHOLARSHIP_RETURNED: 'university_item_returned',
  PAGE_APPROVED: 'university_item_approved',
  PAGE_RETURNED: 'university_item_returned',
};

/** Translates domain events into athlete-facing messages. */
@Injectable()
export class NotificationEvents {
  constructor(
    private readonly notify: NotificationService,
    @Inject(APP_CONFIG) private readonly config: NotificationConfig,
    private readonly push: StaffPushService,
    private readonly http: InternalHttpClient,
  ) {}

  /** To everybody at the university who can sign in. When their names cannot be read this throws, and the event is tried again. */
  @OnEvent(Events.UniversityAlert)
  async onUniversityAlert(e: UniversityAlertEvent, { tx, event }: EventContext) {
    const [people, university] = await Promise.all([
      this.http.get<{ id: string; fullName: string | null; phone: string; email: string | null }[]>('auth', `/internal/users/university/${e.universityId}`),
      this.http.get<{ name: string }>('university', `/internal/universities/${e.universityId}`),
    ]);
    for (const p of people.filter((x) => !e.onlyUserIds || e.onlyUserIds.includes(x.id))) {
      await this.notify.enqueue(
        {
          templateKey: UNIVERSITY_ALERT[e.kind],
          channels: ['WHATSAPP', 'EMAIL'],
          to: { phone: p.phone, whatsapp: p.phone, email: p.email ?? undefined },
          data: { name: p.fullName ?? 'there', universityName: university.name, reference: e.reference },
          sourceEventId: event.id,
        },
        tx,
      );
    }
    const { kind, may } = UNIVERSITY_PUSH[e.kind];
    void this.push.toUniversity(kind, e.universityId, may, e.onlyUserIds);
  }

  @OnEvent(Events.UserRegistered)
  async onUserRegistered(e: UserRegisteredEvent, { tx, event }: EventContext) {
    if (e.role !== 'ATHLETE') return;
    await this.notify.enqueue({ templateKey: 'welcome', channels: ['WHATSAPP'], userId: e.userId, sourceEventId: event.id }, tx);
    // A WhatsApp contact (lead) with this number has now signed up: sign-up invites stop reaching them.
    if (e.phone) await tx.waContact.updateMany({ where: { phone: e.phone, userId: null }, data: { userId: e.userId, signedUpAt: new Date() } });
  }

  @OnEvent(Events.ProfileSubmitted)
  async onProfileSubmitted(e: ProfileSubmittedEvent, { tx, event }: EventContext) {
    await this.notify.enqueue(
      { templateKey: 'profile_submitted', channels: ['WHATSAPP', 'EMAIL'], userId: e.userId, data: { name: e.fullName, athleteCode: e.athleteCode }, sourceEventId: event.id },
      tx,
    );
    // Verifiers only: admins may check profiles too, but it is not their daily work
    void this.push.toStaff('CHECK_WAITING', 'athletes.verify', { role: Role.REVIEWER });
  }

  @OnEvent(Events.ProfileReviewed)
  async onProfileReviewed(e: ProfileReviewedEvent, { tx, event }: EventContext) {
    const status = { VERIFIED: 'Verified', CHANGES_REQUESTED: 'Changes requested', REJECTED: 'Not approved' }[e.status];
    await this.notify.enqueue(
      { templateKey: 'profile_reviewed', channels: ['WHATSAPP'], userId: e.userId, data: { status, remarks: e.remarks?.trim() || 'None' }, sourceEventId: event.id },
      tx,
    );
  }

  @OnEvent(Events.UniversityRequestChanged)
  async onUniversityRequest(e: UniversityRequestChangedEvent, { tx, event }: EventContext) {
    const key = {
      // Something missing: one message that confirms the application and asks for it, not two.
      NEW: e.missing ? 'university_request_documents' : 'university_request_received',
      DOCUMENTS: 'university_request_documents',
      SENT: 'university_request_sent',
      INTERESTED: 'university_request_interested',
      NOT_SELECTED: 'university_request_not_selected',
    }[e.status];
    if (!key) return;
    const nextStep = e.profileComplete ? 'Our team will contact you with the details.' : 'Upload your ID documents and add one reference, so we can send your details.';
    await this.notify.enqueue(
      { templateKey: key, channels: ['WHATSAPP'], userId: e.athleteUserId, data: { name: e.athleteName, universityName: e.universityName, nextStep, missing: e.missing ?? '' }, sourceEventId: event.id },
      tx,
    );
    if (e.status !== 'NEW') return;
    void this.push.toStaff('REQUEST_NEW', 'requests.manage', { role: Role.REVIEWER });
    await this.notify.enqueue(
      {
        templateKey: 'university_request_staff',
        channels: ['EMAIL'],
        to: { email: this.config.env.STAFF_ALERT_EMAIL },
        data: { athleteName: e.athleteName, athleteCode: e.athleteCode, sport: e.sport ?? 'Not given', universityName: e.universityName },
        sourceEventId: event.id,
      },
      tx,
    );
  }

  /** Sent by the athlete, with the fee paid when there is one. Not for applications that staff enter themselves. */
  @OnEvent(Events.ApplicationSubmitted)
  onApplicationSubmitted() {
    void this.push.toStaff('APPLICATION_NEW', 'applications.review', { role: Role.REVIEWER });
  }

  @OnEvent(Events.ApplicationStatusChanged)
  async onApplicationStatus(e: ApplicationStatusChangedEvent, { tx, event }: EventContext) {
    const key: Record<string, string> = {
      SUBMITTED: 'application_submitted',
      FORWARDED_TO_UNIVERSITY: 'application_forwarded',
      REJECTED: 'application_rejected',
      UNIVERSITY_REJECTED: 'application_rejected',
      EXPIRED: 'application_expired',
    };
    if (!key[e.to]) return;
    await this.notify.enqueue(
      { templateKey: key[e.to], channels: ['WHATSAPP'], userId: e.athleteUserId, data: { applicationNo: e.applicationNo, note: e.note?.trim() || 'None' }, sourceEventId: event.id },
      tx,
    );
  }

  @OnEvent(Events.AwardOffered)
  async onAwardOffered(e: AwardSnapshot & { deadlineDays: number }, { tx, event }: EventContext) {
    await this.notify.enqueue(
      {
        templateKey: 'agreements_ready',
        channels: ['WHATSAPP', 'EMAIL'],
        userId: e.athleteUserId,
        to: { whatsapp: e.whatsappNumber },
        data: {
          name: e.athleteName,
          universityName: e.universityName,
          programName: e.programName,
          durationYears: e.durationYears,
          deadlineDays: e.deadlineDays,
          awardNo: e.awardNo,
          totalValue: money(e.totalValue, e.currency),
          deadline: fmtDate(new Date(Date.now() + e.deadlineDays * 86400_000).toISOString()),
        },
        sourceEventId: event.id,
      },
      tx,
    );
  }

  @OnEvent(Events.AwardActivated)
  async onAwardActivated(e: AwardSnapshot, { tx, event }: EventContext) {
    await this.notify.enqueue(
      { templateKey: 'award_activated', channels: ['WHATSAPP'], userId: e.athleteUserId, to: { whatsapp: e.whatsappNumber }, data: { name: e.athleteName, awardNo: e.awardNo, universityName: e.universityName }, sourceEventId: event.id },
      tx,
    );
    void this.push.toUniversity('UNIVERSITY_AWARD', e.universityId, 'awards.registration');
  }

  @OnEvent(Events.AwardRenewalDue)
  async onRenewalDue(e: AwardYearEvent, { tx, event }: EventContext) {
    await this.notify.enqueue(
      { templateKey: 'renewal_reminder', channels: ['WHATSAPP', 'EMAIL'], userId: e.athleteUserId, data: { yearNumber: e.yearNumber, dueDate: fmtDate(e.dueDate) }, sourceEventId: event.id },
      tx,
    );
  }

  @OnEvent(Events.AwardRenewalOpened)
  async onRenewalOpened(e: AwardYearEvent & { deadline: string }, { tx, event }: EventContext) {
    await this.notify.enqueue(
      { templateKey: 'renewal_open', channels: ['WHATSAPP'], userId: e.athleteUserId, data: { yearNumber: e.yearNumber, deadline: fmtDate(e.deadline) }, sourceEventId: event.id },
      tx,
    );
  }

  @OnEvent(Events.AwardRenewed)
  async onRenewed(e: AwardYearEvent, { tx, event }: EventContext) {
    await this.notify.enqueue(
      { templateKey: 'renewal_done', channels: ['WHATSAPP'], userId: e.athleteUserId, data: { yearNumber: e.yearNumber, academicYear: e.academicYear }, sourceEventId: event.id },
      tx,
    );
  }

  @OnEvent(Events.AwardSuspended)
  async onSuspended(e: AwardStatusEvent, { tx, event }: EventContext) {
    await this.notify.enqueue(
      { templateKey: 'award_suspended', channels: ['WHATSAPP', 'EMAIL'], userId: e.athleteUserId, data: { awardNo: e.awardNo, reason: e.reason ?? 'renewal not completed' }, sourceEventId: event.id },
      tx,
    );
  }

  @OnEvent(Events.PaymentSucceeded)
  async onPaid(e: PaymentEvent, { tx, event }: EventContext) {
    await this.notify.enqueue(
      {
        templateKey: 'payment_receipt',
        channels: ['WHATSAPP', 'EMAIL'],
        userId: e.userId,
        data: {
          amount: toMajor(e.amount).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
          purpose: PURPOSE[e.purpose] ?? 'scholarship fee',
          purposeLabel: (PURPOSE[e.purpose] ?? 'scholarship fee').replace(/^./, (c) => c.toUpperCase()),
          orderNo: e.orderNo,
        },
        sourceEventId: event.id,
      },
      tx,
    );
  }

  @OnEvent(Events.PaymentFailed)
  async onPaymentFailed(e: PaymentEvent, { tx, event }: EventContext) {
    await this.notify.enqueue(
      { templateKey: 'payment_failed', channels: ['WHATSAPP'], userId: e.userId, data: { purpose: PURPOSE[e.purpose] ?? 'scholarship fee' }, sourceEventId: event.id },
      tx,
    );
  }

  /** Signed copy of each agreement, on WhatsApp (as a PDF) and by email (attached). */
  @OnEvent(Events.EnvelopeSigned)
  async onEnvelopeSigned(e: EnvelopeEvent, { tx, event }: EventContext) {
    if (!e.signedDocumentId) return;
    const agreementName = AGREEMENT_NAME[e.agreementType] ?? 'agreement';
    await this.notify.enqueue(
      {
        templateKey: 'agreement_signed',
        channels: ['WHATSAPP', 'EMAIL'],
        userId: e.signerUserId,
        data: { agreementName, signedOn: fmtDate(e.occurredAt) },
        attachments: [{ documentId: e.signedDocumentId, fileName: `${agreementName} (signed).pdf` }],
        sourceEventId: event.id,
      },
      tx,
    );
  }

  /** Generic hook other services use for ad-hoc messages (e.g. agreement reminders). */
  @OnEvent(Events.NotificationRequested)
  async onRequested(e: NotificationRequestedEvent, { tx, event }: EventContext) {
    await this.notify.enqueue(
      { templateKey: e.templateKey, channels: e.channels, userId: e.userId, to: e.to, data: e.data, sourceEventId: event.id },
      tx,
    );
  }
}
