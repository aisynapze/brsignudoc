/** Explicit schemes only; imported HTML still goes through its own sanitizer. */
export function composerLink(value: string): string | null {
  const text = value.trim();
  if (!text || /[\s\u0000-\u001f\u007f]/.test(text)) return null;
  try {
    const url = new URL(text);
    if (url.protocol === "https:" || url.protocol === "http:") {
      return url.hostname && !url.username && !url.password ? url.href : null;
    }
    if (url.protocol === "mailto:" && /^[^@?]+@[^@?]+\.[^@?]+$/.test(url.pathname) && !url.search && !url.hash) return url.href;
    if (url.protocol === "tel:" && /^\+?[0-9().-]+$/.test(url.pathname) && !url.search && !url.hash) return url.href;
  } catch { /* Invalid URL. */ }
  return null;
}
