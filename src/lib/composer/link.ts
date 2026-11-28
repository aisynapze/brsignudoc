/** Shared URL allowlist for editing, imported HTML and PDF annotations. */
export function composerLink(value: string): string | null {
  const text = value.trim();
  if (!text || text.length > 2048 || /[\s\u0000-\u001f\u007f]/.test(text))
    return null;
  try {
    const url = new URL(text);
    if (url.protocol === "https:" || url.protocol === "http:") {
      return url.hostname && !url.username && !url.password ? url.href : null;
    }
    // Percent-encoded controls must never become mail headers or dial controls.
    if (/%(?:0[0-9a-f]|1[0-9a-f]|7f)/i.test(url.href)) return null;
    if (
      url.protocol === "mailto:" &&
      /^[^@?]+@[^@?]+\.[^@?]+$/.test(url.pathname) &&
      !url.search &&
      !url.hash
    )
      return url.href;
    if (
      url.protocol === "tel:" &&
      /^\+?[0-9().-]+$/.test(url.pathname) &&
      !url.search &&
      !url.hash
    )
      return url.href;
  } catch {
    /* Invalid URL. */
  }
  return null;
}
