/** expo-web-browser on the web: a new tab. */
export async function openBrowserAsync(url: string) {
  window.open(url, '_blank', 'noopener');
  return { type: 'opened' as const };
}
