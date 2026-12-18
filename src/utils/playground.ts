export const demo = 'a = 10\nb = 20\nc = a + b\nprint(c)\n';
export function sharedSource(hash: string) {
  if (!hash.startsWith('#python=') || hash.length > 16000) return null;
  try {
    return decodeURIComponent(hash.slice(8));
  } catch {
    return null;
  }
}
