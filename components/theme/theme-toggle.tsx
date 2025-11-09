"use client";

import { Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";

const ICON_SIZE = 18;

export function ThemeToggle() {
  const { theme, setTheme, systemTheme } = useTheme();

  const resolvedTheme = theme === "system" ? systemTheme : theme;

  const handleClick = () => {
    const nextTheme = resolvedTheme === "dark" ? "light" : "dark";
    setTheme(nextTheme ?? "light");
  };

  const isDark = resolvedTheme === "dark";

  return (
    <button
      type="button"
      onClick={handleClick}
      className="flex h-9 w-9 items-center justify-center rounded-full border border-white/10 bg-neutral-900/60 text-white transition hover:border-white/40 hover:bg-neutral-900/80"
      aria-label="Przelacz motyw"
    >
      {isDark ? <Sun size={ICON_SIZE} /> : <Moon size={ICON_SIZE} />}
    </button>
  );
}

