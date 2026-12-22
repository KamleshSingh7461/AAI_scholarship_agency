import type { Application, Award } from '@/lib/scholarships';

/** Applications and students with what only a university's own answers carry. Contact details are null for "View only". */
export interface UniversityApplication extends Application {
  forwardedAt: string | null;
  approvalReturnedAt: string | null;
  approvalReturnReason: string | null;
  approvalDocumentId: string | null;
  universityApprovalDocumentId: string | null;
  universityDecisionAt: string | null;
  history: { id: string; toStatus: string; note: string | null; actorRole: string | null; createdAt: string }[];
  award: { id: string } | null;
  guardian: { name?: string; relation?: string; phone?: string } | null;
}
export interface UniversityAward extends Award {
  grantDate: string | null;
  universityConfirmedAt: string | null;
  universityConfirmationDocumentId: string | null;
}
