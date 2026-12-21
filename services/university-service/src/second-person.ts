import { ConflictException } from '@nestjs/common';
import { Events, Role, type StaffPushRequestedEvent, type UniversityAlertEvent } from '@aci/contracts';
import type { AuthUser, OutboxService } from '@aci/nest-common';
import { Prisma } from './generated/prisma';

/** What universities and scholarships share about being prepared by one person and published by another. */
interface Prepared {
  preparedByIds: string[];
  pendingChanges: Prisma.JsonValue | null;
  submittedAt: Date | null;
  updatedAt: Date;
}

const plain = (v: unknown): unknown => {
  if (v === undefined || v === null || v === '') return null;
  if (typeof v === 'bigint') return Number(v);
  if (v instanceof Date) return v.toISOString();
  if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}(T.*)?$/.test(v) && !Number.isNaN(Date.parse(v))) return new Date(v).toISOString();
  if (Array.isArray(v)) return v.map(plain);
  if (typeof v === 'object') return Object.fromEntries(Object.entries(v).filter(([, x]) => plain(x) !== null).sort(([a], [b]) => a.localeCompare(b)).map(([k, x]) => [k, plain(x)]));
  return v;
};
const same = (a: unknown, b: unknown) => JSON.stringify(plain(a)) === JSON.stringify(plain(b));

/** Only the fields sent that differ from the live row. */
export function changesFrom(live: object, dto: object): Record<string, unknown> {
  return Object.fromEntries(Object.entries(dto).filter(([k, v]) => v !== undefined && !same((live as Record<string, unknown>)[k], v)));
}

/** Adds an edit to what is already waiting. Setting a field back to its live value takes it off the list. */
export function hold(row: Prepared, dto: object, actor: AuthUser) {
  const pending = changesFrom(row, { ...((row.pendingChanges as object | null) ?? {}), ...dto });
  if (!Object.keys(pending).length) return NOTHING_WAITING;
  // Saving the form again without changing anything does not make the person one of its editors.
  if (row.submittedAt && same(pending, row.pendingChanges)) return {};
  return { pendingChanges: pending as Prisma.InputJsonValue, ...prepared(row, actor), submittedById: actor.id, submittedAt: new Date(), returnNote: null };
}

export const prepared = (row: Pick<Prepared, 'preparedByIds'> | null, actor: AuthUser) => ({ preparedByIds: [...new Set([...(row?.preparedByIds ?? []), actor.id])] });

export const NOTHING_WAITING = { pendingChanges: Prisma.DbNull, preparedByIds: [], submittedById: null, submittedAt: null, returnNote: null };

/** Our remarks on a draft are for those who prepared it. A university sees the ones on its own proposals only. */
export const ownRemarks = <T extends { returnNote: string | null; preparedByIds: string[] }>(row: T, u: AuthUser): T =>
  u.role !== Role.UNIVERSITY_REP || row.preparedByIds.includes(u.id) ? row : { ...row, returnNote: null };

/** A message on the staff phones: to those who publish when something starts to wait, and to those who prepared it when it is decided. */
export async function tell(outbox: OutboxService, tx: Prisma.TransactionClient, kind: 'APPROVAL_WAITING' | 'APPROVED' | 'RETURNED', preparedByIds: string[], actor: AuthUser, about: { universityId: string; kind: 'SCHOLARSHIP' | 'PAGE'; reference: string }) {
  const waiting = kind === 'APPROVAL_WAITING';
  await outbox.add<StaffPushRequestedEvent>(tx, Events.StaffPushRequested, {
    kind,
    userIds: waiting ? [] : preparedByIds.filter((id) => id !== actor.id),
    ...(waiting ? { may: 'catalogue.publish', except: [...preparedByIds, actor.id] } : {}),
  });
  // The university's own people have no staff app: they get a message when what they prepared is decided.
  if (kind === 'APPROVAL_WAITING' || !preparedByIds.length) return;
  await outbox.add<UniversityAlertEvent>(tx, Events.UniversityAlert, { universityId: about.universityId, kind: `${about.kind}_${kind}`, reference: about.reference, onlyUserIds: preparedByIds });
}

/** `version` is the row's updatedAt as the approver saw it: nobody approves an edit they have not seen. */
export function assertVersion(row: { updatedAt: Date }, version: string) {
  if (row.updatedAt.getTime() !== new Date(version).getTime()) throw stale();
}

export const stale = () => new ConflictException({ message: 'This was changed after you opened it. Reload the page and check it again.', code: 'STALE' });
