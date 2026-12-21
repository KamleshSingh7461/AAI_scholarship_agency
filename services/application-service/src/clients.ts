import { Injectable } from '@nestjs/common';
import type { AgreementType, Currency, FeeQuote } from '@aci/contracts';
import { InternalHttpClient } from '@aci/nest-common';

export interface AthleteSummary {
  profileId: string;
  userId: string;
  athleteCode: string;
  status: string;
  /** The short form is complete (athlete-service apply-ready.ts) */
  canApply: boolean;
  fullName: string | null;
  dateOfBirth: string | null;
  age: number | null;
  isMinor: boolean;
  gender: string | null;
  email: string | null;
  phone: string;
  whatsappNumber: string;
  nationality?: string | null;
  addressLine?: string | null;
  city: string | null;
  state: string | null;
  zipCode?: string | null;
  country?: string | null;
  primarySport: string | null;
  guardian: { name: string; relation?: string; phone?: string; email?: string } | null;
}

/** Where an applicant's profile stands (athlete-service /internal/athletes/needs) */
export interface AthleteNeeds {
  userId: string;
  status: string;
  review: 'NOT_CHECKED' | 'IN_PROGRESS' | 'SEND_BACK' | 'READY';
  documents: number;
  verified: number;
  missing: string[];
  missingText: string;
}

export interface AthleteBrief {
  athleteCode: string;
  status: string;
  fullName: string;
  age: number | null;
  phone: string;
  email: string | null;
  city: string | null;
  state: string | null;
  currentClass: string | null;
  photoDocumentId: string | null;
  sport: string | null;
  level: string | null;
  ranking: string | null;
  ageGroup: string | null;
  club: string | null;
  yearsOfTraining: number | null;
  bestPerformance: string | null;
  medals: { gold: number; silver: number; bronze: number };
  international: string | null;
}

export interface ProgramView {
  id: string;
  code: string;
  slug: string;
  name: string;
  universityId: string;
  university: { id: string; name: string; status: string } | null;
  academicYear: string;
  durationYears: number;
  intakeDate: string | null;
  status: string;
  isOpen: boolean;
  seatsLeft: number;
  eligibleSports: string[];
  courses: string[];
  minAge: number | null;
  maxAge: number | null;
  genderEligibility: string;
  commissionBps: number;
  universityCommissionShareBps: number;
  feeRefundableOnRejection: boolean;
  value: {
    currency: Currency;
    tuitionPerYear: number;
    roomPerYear: number;
    foodPerYear: number;
    otherPerYear: number;
    annualValue: number;
    totalValue: number;
    universityFundedAnnual: number;
    companyFundedAnnual: number;
    usdInrRate4: number;
  };
  fee: FeeQuote;
}

export interface EnvelopeRequest {
  agreementType: AgreementType;
  referenceType: 'AWARD' | 'AWARD_YEAR';
  referenceId: string;
  signer: { userId: string; name: string; email: string; phone: string };
  guardian?: { name: string; email?: string; phone?: string } | null;
  mergeFields: Record<string, string | number>;
  expiresInDays: number;
}

/** Typed wrappers around the synchronous internal APIs this service depends on. */
@Injectable()
export class Clients {
  constructor(private readonly http: InternalHttpClient) {}

  athleteByUser(userId: string) {
    return this.http.get<AthleteSummary>('athlete', `/internal/athletes/by-user/${userId}`);
  }

  athleteNeeds(userIds: string[]) {
    return this.http.post<AthleteNeeds[]>('athlete', '/internal/athletes/needs', { userIds });
  }

  athleteBrief(userId: string) {
    return this.http.get<AthleteBrief>('athlete', `/internal/athletes/by-user/${userId}/brief`);
  }

  documentContent(id: string) {
    return this.http.get<{ mimeType: string; contentBase64: string }>('document', `/internal/documents/${id}/content`);
  }

  async document(id: string) {
    const [r] = await this.http.post<{ id: string; ok: boolean; document: { category: string; uploadedById?: string | null } | null }[]>('document', '/internal/documents/validate', { ids: [id] });
    return r?.ok ? r.document : null;
  }

  program(id: string) {
    return this.http.get<ProgramView>('university', `/internal/programs/${id}`);
  }

  university(id: string) {
    return this.http.get<{ id: string; name: string; status: string }>('university', `/internal/universities/${id}`);
  }

  /** Membership and non-member limits (marketing-service). null when it cannot be reached: athletes' own applications then wait (see assertCanApply). */
  membership(userId: string) {
    return this.http
      .get<{ member: boolean; endsAt: string | null; limits: { nonMemberUniversities: number | null; nonMemberOpenApplications: number | null } }>('marketing', `/internal/membership/${userId}`)
      .catch(() => null);
  }

  reserveSeat(programId: string, applicationId: string) {
    return this.http.post('university', '/internal/seats/reserve', { programId, applicationId }, { retry: true });
  }

  confirmSeat(applicationId: string) {
    return this.http.post('university', '/internal/seats/confirm', { applicationId }, { retry: true });
  }

  releaseSeat(applicationId: string, reason: string) {
    return this.http.post('university', '/internal/seats/release', { applicationId, reason }, { retry: true });
  }

  returnSeat(applicationId: string, reason: string) {
    return this.http.post('university', '/internal/seats/return', { applicationId, reason }, { retry: true });
  }

  createPaymentOrder(body: {
    purpose: 'APPLICATION_FEE' | 'RENEWAL_FEE' | 'AGENCY_FEE';
    referenceType: string;
    referenceId: string;
    userId: string;
    amount: number;
    taxAmount: number;
    description: string;
    customer: { name: string; phone: string; email?: string | null };
  }) {
    return this.http.post<{ orderId: string; orderNo: string; provider: string; status: string; checkout: Record<string, unknown> }>(
      'payment',
      '/internal/orders',
      body,
      { retry: true },
    );
  }

  requestRefund(orderId: string, reason: string) {
    return this.http.post('payment', `/internal/orders/${orderId}/refund`, { reason }, { retry: true });
  }

  storeDocument(body: { category: string; subType: string; ownerUserId: string; fileName: string; mimeType: string; contentBase64: string; sourceService: string }) {
    return this.http.post<{ id: string }>('document', '/internal/documents', body, { timeoutMs: 30_000, retry: true });
  }

  notify(body: {
    templateKey: string;
    channels: ('EMAIL' | 'WHATSAPP' | 'SMS')[];
    userId: string;
    data: Record<string, string | number>;
    attachments?: { documentId: string; fileName: string }[];
  }) {
    return this.http.post<{ queued: number }>('notification', '/internal/notify', body, { retry: true });
  }

  createEnvelope(req: EnvelopeRequest) {
    return this.http.post<{ id: string; status: string }>('esign', '/internal/envelopes', req, { timeoutMs: 30_000 });
  }

  voidEnvelope(id: string, reason: string) {
    return this.http.post('esign', `/internal/envelopes/${id}/void`, { reason }, { retry: true });
  }
}
