import { Injectable, Logger } from '@nestjs/common';
import { AuditService, InternalHttpClient, type AuthUser } from '@aci/nest-common';
import { requiredDocuments } from './athlete.service';
import { reviewState, type ReviewState } from './review-status';
import { PrismaService } from './prisma.service';
import type { AthleteDocument, IdentityVerification } from './generated/prisma';

interface View {
  documentId: string;
  userId: string | null;
  at: string;
}
/** A profile page loads its photo by itself (nothing else in the staff portal does), so a photo view means: opened the profile. */
const openedAs = (type: string | undefined) => (type === 'PROFILE_PHOTO' ? ('PROFILE_OPENED' as const) : ('OPENED' as const));

interface Person {
  id: string;
  fullName: string | null;
  phone: string;
}

export interface ReviewDocument {
  type: string;
  required: boolean;
  /** PENDING | VERIFIED | REJECTED */
  status: string;
  by: string | null;
  at: Date | null;
  openedBy: string | null;
  openedAt: string | null;
}
export interface ProfileReview {
  state: ReviewState;
  documents: ReviewDocument[];
  /** The latest decision on a document; while there is none, the latest time staff opened anything */
  last: { action: 'VERIFIED' | 'REJECTED' | 'OPENED' | 'PROFILE_OPENED'; by: string | null; at: Date | string } | null;
}
export interface ActivityItem {
  at: Date | string;
  by: string | null;
  /** SUBMITTED | OPENED | PROFILE_OPENED | DOCUMENT_* | PROFILE_* */
  action: string;
  documentType: string | null;
  remarks: string | null;
}

type Listed = { id: string; documents: AthleteDocument[]; identity: Pick<IdentityVerification, 'status' | 'verifiedDateOfBirth'> | null };

/** Shows staff who did what with an athlete's documents, from the audit logs that were kept all along. */
@Injectable()
export class ReviewTrailService {
  private readonly log = new Logger(ReviewTrailService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly http: InternalHttpClient,
    private readonly audit: AuditService,
  ) {}

  /** Records that staff opened a profile, once per person in 10 minutes (the page reloads itself). */
  async opened(profileId: string, u: AuthUser) {
    const recent = { actorId: u.id, action: 'profile.view', entityType: 'AthleteProfile', entityId: profileId, createdAt: { gt: new Date(Date.now() - 10 * 60_000) } };
    if (!(await this.prisma.auditLog.count({ where: recent }))) await this.audit.log(u, { action: 'profile.view', entityType: 'AthleteProfile', entityId: profileId });
  }

  /** The list must still open when the service that knows this is down, so a failure only leaves the detail out. */
  private async views(ids: string[]): Promise<View[]> {
    if (!ids.length) return [];
    return this.http.post<View[]>('document', '/internal/documents/views', { ids }).catch((e: Error) => {
      this.log.warn(`Could not read who opened documents: ${e.message}`);
      return [];
    });
  }

  private async names(ids: (string | null)[]): Promise<(id: string | null) => string | null> {
    const list = [...new Set(ids.filter((x): x is string => !!x))];
    const people = list.length
      ? await this.http.post<Person[]>('auth', '/internal/users/lookup', { ids: list }).catch((e: Error) => {
          this.log.warn(`Could not read staff names: ${e.message}`);
          return [] as Person[];
        })
      : [];
    const byId = new Map(people.map((x) => [x.id, x.fullName?.trim() || x.phone]));
    return (id) => (id ? byId.get(id) ?? null : null);
  }

  async forList(profiles: Listed[]): Promise<Map<string, ProfileReview>> {
    const docs = profiles.flatMap((p) => p.documents);
    const views = await this.views(docs.map((d) => d.documentId));
    // Newest first, so the first one seen per document is the latest.
    const opened = new Map<string, View>();
    for (const v of views) if (!opened.has(v.documentId)) opened.set(v.documentId, v);
    const name = await this.names([...docs.map((d) => d.verifiedById), ...[...opened.values()].map((v) => v.userId)]);

    return new Map(
      profiles.map((p) => {
        const required = requiredDocuments(p);
        const documents = p.documents
          .map((d): ReviewDocument => {
            const v = opened.get(d.documentId);
            const decided = d.verificationStatus !== 'PENDING';
            return {
              type: d.type,
              required: required.includes(d.type),
              status: d.verificationStatus,
              by: decided ? name(d.verifiedById) : null,
              at: decided ? d.verifiedAt : null,
              openedBy: v ? name(v.userId) : null,
              openedAt: v?.at ?? null,
            };
          })
          .sort((a, b) => Number(b.required) - Number(a.required));
        const latest = <T extends { at: Date | string }>(list: T[]): T | null => list.sort((a, b) => +new Date(b.at) - +new Date(a.at))[0] ?? null;
        const last =
          latest(documents.flatMap((d) => (d.at ? [{ action: d.status as 'VERIFIED' | 'REJECTED', by: d.by, at: d.at }] : []))) ??
          latest(documents.flatMap((d) => (d.openedAt ? [{ action: openedAs(d.type), by: d.openedBy, at: d.openedAt }] : [])));
        return [p.id, { state: reviewState(p.documents, required), documents, last }];
      }),
    );
  }

  async activity(p: { id: string; submittedAt: Date | null; documents: AthleteDocument[] }): Promise<ActivityItem[]> {
    const rowType = new Map(p.documents.map((d) => [d.id, d.type]));
    const fileType = new Map(p.documents.map((d) => [d.documentId, d.type]));
    const [logs, views] = await Promise.all([
      this.prisma.auditLog.findMany({
        where: {
          OR: [
            { entityType: 'AthleteProfile', entityId: p.id, action: { in: ['profile.view', 'profile.verified', 'profile.changes_requested', 'profile.rejected'] } },
            { entityType: 'AthleteDocument', entityId: { in: [...rowType.keys()] }, action: 'document.verify' },
          ],
        },
        orderBy: { createdAt: 'desc' },
        take: 200,
      }),
      this.views([...fileType.keys()]),
    ]);
    const name = await this.names([...logs.map((l) => l.actorId), ...views.map((v) => v.userId)]);
    const items: ActivityItem[] = [
      ...logs.map((l) => {
        const after = (l.after ?? {}) as { verificationStatus?: string; remarks?: string };
        const isDoc = l.entityType === 'AthleteDocument';
        return {
          at: l.createdAt,
          by: name(l.actorId),
          action: isDoc ? `DOCUMENT_${after.verificationStatus ?? 'PENDING'}` : l.action === 'profile.view' ? 'PROFILE_OPENED' : l.action.replace('profile.', 'PROFILE_').toUpperCase(),
          documentType: isDoc ? rowType.get(l.entityId) ?? null : null,
          remarks: after.remarks || null,
        };
      }),
      // Openings are recorded since the staff app came; before that, a view of the photo tells of them
      ...views.filter((v) => openedAs(fileType.get(v.documentId)) === 'OPENED' || !logs.some((l) => l.action === 'profile.view' && l.actorId === v.userId && +l.createdAt <= +new Date(v.at))).map((v) => {
        const type = fileType.get(v.documentId);
        const action = openedAs(type);
        return { at: v.at, by: name(v.userId), action, documentType: action === 'OPENED' ? type ?? null : null, remarks: null };
      }),
      ...(p.submittedAt ? [{ at: p.submittedAt, by: null, action: 'SUBMITTED', documentType: null, remarks: null }] : []),
    ];
    return items.sort((a, b) => +new Date(b.at) - +new Date(a.at));
  }
}
