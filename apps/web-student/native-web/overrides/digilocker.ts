/** Web version of the app's src/lib/digilocker: the portal is the registered return address, so go straight there. */
export const DIGILOCKER_HERE: boolean = true;

export async function openDigiLocker(url: string): Promise<void> {
  window.location.assign(url);
}
