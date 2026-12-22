import { Inject, Injectable, Logger } from '@nestjs/common';
import { can, Events, Role, type Permission, type StaffPushKind, type StaffPushRequestedEvent } from '@aci/contracts';
import { APP_CONFIG, InternalHttpClient, OnEvent } from '@aci/nest-common';
import type { NotificationConfig } from './config';
import { goneTokens, STAFF_PUSH, type PushTicket } from './staff-push';

/** Expo takes at most 100 messages in one call. */
const BATCH = 100;

/** Push messages to staff phones, through Expo (which hands them to Google and Apple). */
@Injectable()
export class StaffPushService {
  private readonly logger = new Logger(StaffPushService.name);

  constructor(
    @Inject(APP_CONFIG) private readonly config: NotificationConfig,
    private readonly http: InternalHttpClient,
  ) {}

  /** A push is a hint, not a record: when it fails it is logged and dropped, never sent twice. */
  @OnEvent(Events.StaffPushRequested)
  onRequested(e: StaffPushRequestedEvent) {
    return e.may ? this.toStaff(e.kind, e.may, { role: e.role, except: e.except }) : this.push(e.kind, e.userIds);
  }

  /** To everyone who may do something, or only those among them with this role. Never throws. */
  async toStaff(kind: StaffPushKind, may: Permission, { role, except = [] }: { role?: Role; except?: string[] } = {}) {
    try {
      const staff = await this.http.get<{ id: string; role: Role; extraRoles: Role[] }[]>('auth', `/internal/users/staff?can=${may}`);
      await this.push(kind, staff.filter((s) => !except.includes(s.id) && (!role || s.role === role || s.extraRoles.includes(role))).map((s) => s.id));
    } catch (err) {
      this.logger.warn(`Staff push ${kind} not sent: ${(err as Error).message}`);
    }
  }

  /** To the people of one university who may do something. Never throws. */
  async toUniversity(kind: StaffPushKind, universityId: string, may: Permission, only?: string[]) {
    try {
      const people = await this.http.get<{ id: string; universityAccess: string[] }[]>('auth', `/internal/users/university/${universityId}`);
      await this.push(kind, people.filter((p) => (!only || only.includes(p.id)) && can({ role: Role.UNIVERSITY_REP, universityAccess: p.universityAccess }, may)).map((p) => p.id));
    } catch (err) {
      this.logger.warn(`University push ${kind} not sent: ${(err as Error).message}`);
    }
  }

  /** Never throws. */
  async push(kind: StaffPushKind, userIds: string[]) {
    const text = STAFF_PUSH[kind];
    if (!text || !userIds?.length) return;
    try {
      const tokens = await this.http.post<string[]>('auth', '/internal/phones/push-tokens', { userIds });
      for (let i = 0; i < tokens.length; i += BATCH) await this.send(tokens.slice(i, i + BATCH), text);
    } catch (err) {
      this.logger.warn(`Staff push ${kind} not sent: ${(err as Error).message}`);
    }
  }

  private async send(tokens: string[], { title, body, path }: { title: string; body: string; path: string }) {
    const { PUSH_PROVIDER, EXPO_PUSH_URL, EXPO_ACCESS_TOKEN } = this.config.env;
    if (PUSH_PROVIDER === 'console') return this.logger.log(`[push] ${title} -> ${tokens.length} phone(s)`);
    const res = await fetch(EXPO_PUSH_URL, {
      method: 'POST',
      signal: AbortSignal.timeout(10_000),
      headers: { 'content-type': 'application/json', accept: 'application/json', ...(EXPO_ACCESS_TOKEN ? { authorization: `Bearer ${EXPO_ACCESS_TOKEN}` } : {}) },
      body: JSON.stringify(tokens.map((to) => ({ to, title, body, data: { path }, sound: 'default', channelId: 'staff', priority: 'high' }))),
    });
    if (!res.ok) throw new Error(`Expo answered ${res.status}`);
    const tickets = ((await res.json()) as { data?: PushTicket[] }).data ?? [];
    const gone = goneTokens(tokens, tickets);
    if (gone.length) await this.http.post('auth', '/internal/phones/push-tokens/forget', { tokens: gone });
    const other = tickets.find((t) => t.status === 'error' && t.details?.error !== 'DeviceNotRegistered');
    if (other) this.logger.warn(`Expo refused a push: ${other.details?.error ?? other.message}`);
  }
}
