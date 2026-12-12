export function cleanText(value: string) {
  return value
    .normalize('NFC')
    .replace(/[\p{Cc}\p{Bidi_Control}\u200B\uFEFF]/gu, '')
    .trim();
}
