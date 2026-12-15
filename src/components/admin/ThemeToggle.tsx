"use client";

import { useSyncExternalStore } from "react";
import { Moon, Sun } from "lucide-react";
import { t } from "@/lib/i18n";

type Theme = "light" | "dark" | "system";

function applyTheme(theme: Theme) {
  const root = document.documentElement;
  root.classList.remove("light", "dark");
  if (theme === "light" || theme === "dark") root.classList.add(theme);
}

function getSnapshot(): Theme {
  if (typeof window === "undefined") return "system";
  try {
    const stored = localStorage.getItem("qevyra-theme");
    return stored === "light" || stored === "dark" ? stored : "system";
  } catch {
    return "system";
  }
}

function getServerSnapshot(): Theme {
  return "system";
}

function subscribe(onChange: () => void) {
  window.addEventListener("qevyra-theme-change", onChange);
  return () => window.removeEventListener("qevyra-theme-change", onChange);
}

export default function ThemeToggle({ language = "EN" }: { language?: string }) {
  const theme = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  const toggle = () => {
    const next: Theme = theme === "dark" ? "light" : theme === "light" ? "system" : "dark";
    try {
      if (next === "system") localStorage.removeItem("qevyra-theme");
      else localStorage.setItem("qevyra-theme", next);
    } catch {}
    applyTheme(next);
    window.dispatchEvent(new Event("qevyra-theme-change"));
  };

  const label =
    theme === "dark"
      ? t(language, "Theme: dark", "थिम: डार्क")
      : theme === "light"
      ? t(language, "Theme: light", "थिम: लाइट")
      : t(language, "Theme: system", "थिम: सिस्टम");

  return (
    <button
      type="button"
      onClick={toggle}
      className="inline-flex h-11 w-11 items-center justify-center rounded-[10px] border border-border bg-card text-foreground hover:bg-muted transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      aria-label={label}
      title={label}
    >
      {theme === "dark" ? <Moon className="w-4 h-4" aria-hidden="true" /> : <Sun className="w-4 h-4" aria-hidden="true" />}
    </button>
  );
}
