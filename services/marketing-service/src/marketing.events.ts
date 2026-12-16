import { Injectable } from '@nestjs/common';
import { Events, PaymentPurpose, Role, type PaymentEvent, type ProfileReviewedEvent, type ProfileSubmittedEvent, type UserRegisteredEvent } from '@aci/contracts';
import { OnEvent, type EventContext } from '@aci/nest-common';
import { AttributionService } from './attribution.service';
import { MembershipService } from './membership.service';
import { RewardsService } from './rewards.service';
import { SponsoredService } from './sponsored.service';

interface ApplicationSubmittedEvent {
  applicationId: string;
  applicationNo: string;
  athleteUserId: string;
  /** Sent since the sponsored cards (older events lack it). */
  universityId?: string;
}

const PROFILE_REJECTED_NOTE = 'Held automatically: profile rejected by our reviewers';

/** Turns business events into conversions. Only ids and timestamps are kept (no phone numbers). */
@Injectable()
export class MarketingEvents {
  constructor(
    private readonly attribution: AttributionService,
    private readonly rewards: RewardsService,
    private readonly membership: MembershipService,
    private readonly sponsored: SponsoredService,
  ) {}

  @OnEvent(Events.UserRegistered)
  async onRegistered(e: UserRegisteredEvent, { tx, event }: EventContext) {
    if (e.role !== Role.ATHLETE) return;
    await this.attribution.recordConversion(tx, { type: 'SIGNUP', referenceId: e.userId, userId: e.userId, occurredAt: new Date(event.occurredAt) });
    const raw = e.referralCode?.trim().toUpperCase().slice(0, 40);
    if (raw) {
      // Only active codes are credited; anything else is kept as typed so it can be reviewed.
      const code = await tx.referralCode.findUnique({ where: { code: raw } });
      await tx.referral.upsert({
        where: { userId: e.userId },
        update: {},
        create: { userId: e.userId, codeId: code?.active ? code.id : null, rawCode: raw, createdAt: new Date(event.occurredAt) },
      });
    }
  }

  @OnEvent(Events.ProfileSubmitted)
  async onProfileSubmitted(e: ProfileSubmittedEvent, { tx, event }: EventContext) {
    await tx.athleteName.upsert({
      where: { userId: e.userId },
      update: { athleteCode: e.athleteCode ?? null, fullName: e.fullName ?? null },
      create: { userId: e.userId, athleteCode: e.athleteCode ?? null, fullName: e.fullName ?? null },
    });
    // The first submission counts; re-submissions after "changes requested" do not.
    await this.attribution.recordConversion(tx, { type: 'PROFILE_COMPLETED', referenceId: e.userId, userId: e.userId, occurredAt: new Date(event.occurredAt) });
    // Rewards wait for a complete profile: this athlete's own, their referrer's milestone, and employee points.
    await this.rewards.markCompleted(tx, e.userId, new Date(event.occurredAt));
    await this.rewards.settleAthlete(tx, e.userId);
  }

  /**
   * A profile our reviewers reject (fake or not genuine) stops counting as a referral: the referral is held,
   * so it earns its referrer nothing more. Verifying the profile later puts it back and settles what is owed.
   * Holds made by an admin by hand are never touched.
   */
  @OnEvent(Events.ProfileReviewed)
  async onProfileReviewed(e: ProfileReviewedEvent, { tx }: EventContext) {
    const r = await tx.referral.findUnique({ where: { userId: e.userId } });
    if (!r) return;
    if (e.status === 'REJECTED' && r.review === 'OK') {
      await tx.referral.update({ where: { userId: e.userId }, data: { review: 'HELD', reviewNote: PROFILE_REJECTED_NOTE } });
      // No longer counts: the referrer's member-referral rewards are rechecked.
      await this.rewards.settleAthlete(tx, e.userId);
    } else if (e.status === 'VERIFIED' && r.review === 'HELD' && r.reviewNote === PROFILE_REJECTED_NOTE) {
      await tx.referral.update({ where: { userId: e.userId }, data: { review: 'OK', reviewNote: null } });
      await this.rewards.settleAthlete(tx, e.userId);
    }
  }

  @OnEvent(Events.ApplicationSubmitted)
  async onApplicationSubmitted(e: ApplicationSubmittedEvent, { tx, event }: EventContext) {
    await this.attribution.recordConversion(tx, {
      type: 'APPLICATION_SUBMITTED',
      referenceId: e.applicationId,
      userId: e.athleteUserId,
      occurredAt: new Date(event.occurredAt),
    });
    // An athlete who tapped this university's sponsored card first: the card gets the credit.
    await this.sponsored.creditApplication(tx, e, new Date(event.occurredAt));
  }

  /** The 6% admin fee (internally AGENCY_FEE) paid after an award. */
  @OnEvent(Events.PaymentSucceeded)
  async onPayment(e: PaymentEvent, { tx, event }: EventContext) {
    if (e.purpose === PaymentPurpose.MEMBERSHIP) return this.membership.onPaid(tx, e);
    if (e.purpose !== PaymentPurpose.AGENCY_FEE) return;
    await this.attribution.recordConversion(tx, {
      type: 'ADMIN_FEE_PAID',
      referenceId: e.orderId,
      userId: e.userId,
      occurredAt: new Date(e.occurredAt ?? event.occurredAt),
      // Fee excluding GST (amount is the total charged, taxAmount the GST in it).
      valueMinor: Number(e.amount) - Number(e.taxAmount ?? 0),
      currency: e.currency,
    });
    await this.rewards.settleEmployeePoints(tx, e.userId);
  }

  /** Refunds take back what the payment earned: the membership (and its rewards) or the admin-fee points. */
  @OnEvent(Events.PaymentRefunded)
  async onRefund(e: PaymentEvent, { tx, event }: EventContext) {
    if (e.purpose === PaymentPurpose.MEMBERSHIP) return this.membership.onRefunded(tx, e);
    if (e.purpose === PaymentPurpose.AGENCY_FEE) {
      await tx.employeePoints.updateMany({
        where: { kind: 'ADMIN_FEE', sourceId: e.orderId, reversedAt: null },
        data: { reversedAt: new Date(e.occurredAt ?? event.occurredAt), reverseReason: 'Admin fee refunded' },
      });
    }
  }
}
