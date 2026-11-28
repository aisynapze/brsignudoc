"use client";
import { useEffect } from "react";
import { usePathname } from "next/navigation";
import {
  applyThemePreference,
  readThemePreference,
  THEME_STORAGE_KEY,
} from "@/lib/theme";

export function ThemeSync() {
  const pathname = usePathname() ?? "/";
  useEffect(() => {
    const query = matchMedia("(prefers-color-scheme: dark)");
    const update = () => applyThemePreference(readThemePreference(), pathname);
    const storage = (event: StorageEvent) => {
      if (event.key === THEME_STORAGE_KEY || event.key === null) update();
    };
    update();
    query.addEventListener("change", update);
    window.addEventListener("storage", storage);
    return () => {
      query.removeEventListener("change", update);
      window.removeEventListener("storage", storage);
    };
  }, [pathname]);
  return null;
}
