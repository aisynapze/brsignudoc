export type ThemePreference = "light" | "dark" | "system";
export const THEME_STORAGE_KEY = "brsignudoc-theme";

/** Preserve public/legal and signing canvas presentation until their own redesign. */
export function isWorkspaceThemePath(path: string) {
  return (
    /^\/(dashboard|templates|settings|activity|contacts)(\/|$)/.test(path) ||
    /^\/envelopes\/(?:new|[^/]+(?:\/(?:signers|review))?)$/.test(path)
  );
}
export function normalizeThemePreference(value: unknown): ThemePreference {
  return value === "light" || value === "dark" ? value : "system";
}
export function shouldUseDarkTheme(
  preference: ThemePreference,
  systemDark: boolean,
  path: string,
) {
  return (
    isWorkspaceThemePath(path) &&
    (preference === "dark" || (preference === "system" && systemDark))
  );
}
// Fixed script; no user or installation data is interpolated into executable source.
export const themeInitScript = `(function(){try{var p=localStorage.getItem("brsignudoc-theme");var path=location.pathname;var workspace=/^\\/(dashboard|templates|settings|activity|contacts)(\\/|$)/.test(path)||/^\\/envelopes\\/(?:new|[^/]+(?:\\/(?:signers|review))?)$/.test(path);document.documentElement.classList.toggle("dark",workspace&&(p==="dark"||((p!=="light"&&p!=="dark")&&matchMedia("(prefers-color-scheme: dark)").matches)))}catch(e){}})()`;
export function readThemePreference(): ThemePreference {
  try {
    return normalizeThemePreference(localStorage.getItem(THEME_STORAGE_KEY));
  } catch {
    return "system";
  }
}
export function applyThemePreference(
  preference: ThemePreference,
  path = location.pathname,
) {
  try {
    localStorage.setItem(THEME_STORAGE_KEY, preference);
  } catch {}
  document.documentElement.classList.toggle(
    "dark",
    shouldUseDarkTheme(
      preference,
      matchMedia("(prefers-color-scheme: dark)").matches,
      path,
    ),
  );
}
