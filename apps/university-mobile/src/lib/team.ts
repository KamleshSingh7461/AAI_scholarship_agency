export const TEAM = '/auth/university-team';
export interface Colleague {
  id: string;
  phone: string;
  fullName: string | null;
  email: string | null;
  status: string;
  universityAccess: string[];
  lastLoginAt: string | null;
  you: boolean;
}
export interface TeamList {
  items: Colleague[];
  max: number;
}
/** The head changes colleagues, never themselves or another head: our team sets those up. */
export const mayChange = (c: Pick<Colleague, 'you' | 'status' | 'universityAccess'>) => !c.you && c.status === 'ACTIVE' && !c.universityAccess.includes('HEAD');
