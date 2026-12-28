/** Marks a QR code as an EduMame card. */
export const CARD_PREFIX = "EDUMAME:";

/** The token of a scanned code, or null when the code is something else. */
export function readCardCode(text: string): string | null {
  const code = text.trim();
  if (!code.toUpperCase().startsWith(CARD_PREFIX)) return null;
  const token = code.slice(CARD_PREFIX.length).toLowerCase();
  return /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(token) ? token : null;
}
