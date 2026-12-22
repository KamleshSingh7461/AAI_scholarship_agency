import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { hasRole, Role } from '@aci/contracts';
import type { AuthUser } from '../auth/decorators';

/**
 * Awards and publishing need two people. Refuses the approver when they also prepared the thing. When nobody else is
 * available a super admin may go ahead alone with a written reason, which the caller must put in the audit log.
 * Returns that reason, or null when a second person approved.
 */
export function assertSecondPerson(actor: AuthUser, preparedBy: (string | null | undefined)[], soloReason?: string): string | null {
  if (!preparedBy.includes(actor.id)) return null;
  if (!hasRole(actor, Role.SUPER_ADMIN)) {
    throw new ForbiddenException({ message: 'You prepared this, so someone else has to approve it', code: 'SECOND_PERSON_REQUIRED' });
  }
  const reason = soloReason?.trim() ?? '';
  if (reason.length < 10) {
    throw new BadRequestException({ message: 'You prepared this yourself. Ask someone else to approve it, or write why you are approving it alone.', code: 'SOLO_REASON_REQUIRED' });
  }
  return reason;
}
