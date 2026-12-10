"use client";

/** Light/dark theme toggle button backed by next-themes. */

import { Button } from "@/components/ui/button";
import { Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";

export default function ThemeToggle({
  label = "Toggle theme",
}: {
  label?: string;
}) {
  const { setTheme, resolvedTheme } = useTheme();

  return (
    <Button
      variant="ghost"
      size="icon"
      type="button"
      onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
      className="h-9 w-9 lg:h-8 lg:w-8 rounded-full border border-border/80 bg-card/70 text-foreground/85 hover:bg-emerald-500/15 hover:text-emerald-700 hover:border-emerald-500/40 dark:border-zinc-700/80 dark:bg-zinc-800/60 dark:text-zinc-200 dark:hover:bg-emerald-500/20 dark:hover:text-emerald-300 dark:hover:border-emerald-400/50 transition-all shadow-xs cursor-pointer select-none focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-2"
      title={label}
      aria-label={label}
    >
      {/* Both icons rendered — CSS shows/hides based on .dark class */}
      <Sun className="size-5 lg:size-4 scale-100 rotate-0 transition-all dark:scale-0 dark:-rotate-90" />
      <Moon className="absolute size-5 lg:size-4 scale-0 rotate-90 transition-all dark:scale-100 dark:rotate-0" />
    </Button>
  );
}
