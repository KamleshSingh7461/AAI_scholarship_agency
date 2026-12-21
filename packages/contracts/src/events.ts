import type { Permission } from './permissions';
import type {
  AgreementType,
  ApplicationStatus,
  AwardStatus,
  Currency,
  NotificationChannel,
  PaymentProvider,
  PaymentPurpose,
  Role,
} from './enums';

/**
 * Every message on the bus is wrapped in this envelope. `id` is globally unique and
 * is what consumers de-duplicate on (inbox pattern), so redelivery is always safe.
 */
export interface EventEnvelope<T = unknown> {
  id: string;
  type: EventType;
  version: 1;
  source: string;
  occurredAt: string;
  correlationId?: string;
  data: T;
}

export const Events = {
  UserRegistered: 'auth.user.registered',

  ProfileSubmitted: 'athlete.profile.submitted',
  ProfileReviewed: 'athlete.profile.reviewed',

  ProgramPublished: 'university.program.published',

  ApplicationSubmitted: 'application.submitted',
  ApplicationStatusChanged: 'application.status_changed',
  UniversityRequestChanged: 'application.university_request_changed',

  AwardOffered: 'award.offered',
  AwardActivated: 'award.activated',
  AwardRenewalDue: 'award.renewal_due',
  AwardRenewalOpened: 'award.renewal_opened',
  AwardRenewed: 'award.renewed',
  AwardSuspended: 'award.suspended',
  AwardReinstated: 'award.reinstated',
  AwardRevoked: 'award.revoked',
  AwardCompleted: 'award.completed',
  AwardExpired: 'award.expired',
  AwardUniversityConfirmed: 'award.university_confirmed',

  PaymentSucceeded: 'payment.succeeded',
  PaymentFailed: 'payment.failed',
  PaymentRefunded: 'payment.refunded',

  /** An athlete's paid membership started, was refunded or ran out. */
  MembershipChanged: 'membership.changed',

  EnvelopeSent: 'esign.envelope.sent',
  EnvelopeViewed: 'esign.envelope.viewed',
  EnvelopeSigned: 'esign.envelope.signed',
  EnvelopeDeclined: 'esign.envelope.declined',
  EnvelopeExpired: 'esign.envelope.expired',

  NotificationRequested: 'notification.requested',
  StaffPushRequested: 'notification.staff_push_requested',
  UniversityAlert: 'notification.university_alert',
  StaffAccessEnded: 'auth.staff.access_ended',
} as const;
export type EventType = (typeof Events)[keyof typeof Events];

/**
 * A push message to staff phones. Only the kind travels: the notification service owns the wording, so no name, number
 * or ID detail can end up on a locked screen.
 */
export type StaffPushKind =
  | 'TEST'
  | 'PHONE_APPROVAL_ASKED'
  | 'PHONE_APPROVED'
  | 'CHAT_WAITING'
  | 'CHAT_GIVEN'
  | 'CHAT_REPLY'
  | 'CHAT_CLOSING'
  | 'CHAT_LATE'
  | 'REMINDER'
  | 'CHECK_WAITING'
  | 'APPLICATION_NEW'
  | 'APPLICATION_CONFIRMED'
  | 'REQUEST_NEW'
  | 'REQUEST_INTERESTED'
  | 'REQUEST_NOT_SELECTED'
  | 'RENEWAL_OVERDUE'
  | 'APPROVAL_WAITING'
  | 'UNIVERSITY_APPROVED'
  | 'AWARD_DISPUTED'
  | 'APPROVED'
  | 'RETURNED'
  // To the phones of a university
  | 'UNIVERSITY_APPLICATION'
  | 'UNIVERSITY_APPROVAL_RETURNED'
  | 'UNIVERSITY_REQUEST'
  | 'UNIVERSITY_AWARD'
  | 'UNIVERSITY_ITEM_APPROVED'
  | 'UNIVERSITY_ITEM_RETURNED';

/** Somebody was disabled or no longer answers WhatsApp chats. */
export interface StaffAccessEndedEvent {
  userId: string;
}

export type UniversityAlertKind =
  | 'APPLICATION_NEW'
  | 'APPROVAL_RETURNED'
  | 'REQUEST_NEW'
  | 'SCHOLARSHIP_APPROVED'
  | 'SCHOLARSHIP_RETURNED'
  | 'PAGE_APPROVED'
  | 'PAGE_RETURNED';

/**
 * A message to the people of one university who can sign in to its portal. It never names an athlete: only a number they
 * can look up after signing in.
 */
export interface UniversityAlertEvent {
  universityId: string;
  kind: UniversityAlertKind;
  /** Application no., athlete code or scholarship name */
  reference: string;
  /** Only the people among these. For something they prepared themselves: our own drafts are not their business. */
  onlyUserIds?: string[];
}

export interface StaffPushRequestedEvent {
  kind: StaffPushKind;
  userIds: string[];
  /** Instead of `userIds`: everyone who may do this, without the people in `except` */
  may?: Permission;
  /** With `may`: only those among them with this role */
  role?: Role;
  except?: string[];
}

export interface UserRegisteredEvent {
  userId: string;
  phone: string;
  role: Role;
  /** Staff referral code the athlete entered when signing up (upper-case, unvalidated; marketing-service matches it). */
  referralCode?: string;
}

export interface MembershipChangedEvent {
  userId: string;
  membershipId: string;
  /** True while the membership is ACTIVE. */
  active: boolean;
  /** End of the paid year (ISO), or null when it ended early (refund). */
  endsAt: string | null;
}

/** An athlete applied to a university without a listed scholarship, or staff recorded an outcome. */
export interface UniversityRequestChangedEvent {
  requestId: string;
  athleteUserId: string;
  athleteCode: string;
  athleteName: string;
  sport: string | null;
  universityName: string;
  /** DOCUMENTS: a reminder about what is still missing, not a change of status */
  status: 'NEW' | 'DOCUMENTS' | 'SENT' | 'INTERESTED' | 'NOT_SELECTED';
  /** With NEW and DOCUMENTS: what the athlete still has to add, e.g. "Government ID, Address proof" */
  missing?: string;
  /** Sent only with INTERESTED: whether the athlete still has documents or a reference to add. */
  profileComplete?: boolean;
}

export interface ProfileSubmittedEvent {
  userId: string;
  profileId: string;
  athleteCode: string;
  fullName: string;
}

export interface ProfileReviewedEvent {
  userId: string;
  profileId: string;
  status: 'VERIFIED' | 'CHANGES_REQUESTED' | 'REJECTED';
  remarks?: string;
}

export interface ApplicationStatusChangedEvent {
  applicationId: string;
  applicationNo: string;
  athleteUserId: string;
  programId: string;
  universityId: string;
  from: ApplicationStatus;
  to: ApplicationStatus;
  note?: string;
}

/** Full, denormalised award snapshot. Finance keeps its own projection from this. */
export interface AwardSnapshot {
  awardId: string;
  awardNo: string;
  applicationId: string;
  athleteUserId: string;
  athleteCode: string;
  athleteName: string;
  whatsappNumber: string;
  sport: string;
  universityId: string;
  universityName: string;
  programId: string;
  programName: string;
  durationYears: number;
  currency: Currency;
  tuitionPerYear: number;
  roomPerYear: number;
  foodPerYear: number;
  otherPerYear: number;
  annualValue: number;
  totalValue: number;
  /** Per-year value funded by the university in kind (e.g. tuition waiver) vs. paid by the company (e.g. hostel, food). */
  universityFundedAnnual: number;
  companyFundedAnnual: number;
  /** 1 USD = rate/10000 INR, snapshotted at grant time. */
  usdInrRate4: number;
  commissionBps: number;
  universityCommissionShareBps: number;
  grantDate: string | null;
  startDate: string;
  endDate: string;
  status: AwardStatus;
}

export interface AwardYearEvent {
  awardId: string;
  awardNo: string;
  athleteUserId: string;
  yearNumber: number;
  academicYear: string;
  dueDate: string;
  amount: number;
  currency: Currency;
}

export interface AwardStatusEvent {
  awardId: string;
  awardNo: string;
  athleteUserId: string;
  reason?: string;
  effectiveDate: string;
}

export interface PaymentEvent {
  orderId: string;
  orderNo: string;
  purpose: PaymentPurpose;
  referenceType: string;
  referenceId: string;
  userId: string;
  amount: number;
  taxAmount: number;
  currency: Currency;
  provider: PaymentProvider;
  providerPaymentId?: string;
  occurredAt: string;
  reason?: string;
}

export interface EnvelopeEvent {
  envelopeId: string;
  agreementType: AgreementType;
  referenceType: 'AWARD' | 'AWARD_YEAR';
  referenceId: string;
  signerUserId: string;
  signedDocumentId?: string;
  occurredAt: string;
}

export interface NotificationRequestedEvent {
  templateKey: string;
  userId?: string;
  to: { phone?: string; email?: string; whatsapp?: string };
  channels: NotificationChannel[];
  data: Record<string, string | number>;
}
