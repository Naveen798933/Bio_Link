/**
 * Validates external URLs to allow only safe https/http or relative paths.
 * Blocks javascript:, data:, vbscript:, or malformed protocols.
 */
export function getSafeExternalUrl(rawUrl: string | null | undefined): string | null {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.includes('\\') || Array.from(trimmed).some(char => char.charCodeAt(0) < 32 || char.charCodeAt(0) === 127)) return null;

  if (trimmed.startsWith('/')) {
    return trimmed.startsWith('//') ? null : trimmed;
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.username || parsed.password) return null;
    if (/(^|\.)(whatsapp\.com|wa\.me|telegram\.org|telegram\.me|telegram\.dog|t\.me)$/i.test(parsed.hostname)) return null;
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function displayOrNotDisclosed(value: string | null | undefined): string {
  if (!value || !value.trim()) {
    return 'Not Disclosed';
  }
  return value.trim();
}

export function formatReadableDate(isoDate: string | null | undefined): string {
  if (!isoDate) return 'Not Disclosed';
  const parsed = new Date(isoDate);
  if (Number.isNaN(parsed.getTime())) return 'Not Disclosed';
  return parsed.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function isExpiredDate(expiryDate: string | null | undefined): boolean {
  if (!expiryDate) return false;
  const expiry = new Date(expiryDate);
  if (Number.isNaN(expiry.getTime())) return false;
  // Set expiry to end of day UTC/local safely
  expiry.setHours(23, 59, 59, 999);
  return expiry.getTime() < Date.now();
}

export function isRecentlyAdded(postedDate: string | null | undefined, days = 14): boolean {
  if (!postedDate) return false;
  const posted = new Date(postedDate);
  if (Number.isNaN(posted.getTime())) return false;
  const diffMs = Date.now() - posted.getTime();
  return diffMs >= 0 && diffMs <= days * 24 * 60 * 60 * 1000;
}

export function getCompanyInitials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return 'CO';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0]}${words[1][0]}`.toUpperCase();
}
