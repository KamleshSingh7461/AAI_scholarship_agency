/** The portal keeps its session in an httpOnly cookie; there is no refresh token for the page to store. */
export async function readRefreshToken(): Promise<string | null> {
  return null;
}
export async function saveRefreshToken(_t: string): Promise<void> {}
export async function clearRefreshToken(): Promise<void> {}
