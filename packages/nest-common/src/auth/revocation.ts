/**
 * Ending access tokens before they expire. Access tokens are short-lived JWTs that every service checks on its own,
 * so logging out only revoked the refresh token and the access token kept working until it expired (up to 15
 * minutes). The auth service now also writes these Redis keys, and the AuthGuard refuses a token that matches:
 *
 * - one session (logout on a device): the token's session id is listed;
 * - every session of a user (sign out everywhere, staff disabled or role changed): tokens issued at or before the
 *   listed time are refused.
 *
 * Both keys expire with the access-token lifetime, after which the tokens they cover have expired anyway.
 */
export const revokedSessionKey = (sessionId: string) => `auth:revoked:sid:${sessionId}`;
export const revokedUserKey = (userId: string) => `auth:revoked:user:${userId}`;
