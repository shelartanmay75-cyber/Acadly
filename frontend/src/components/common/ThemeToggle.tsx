import { useEffect, useState } from "react";
import { Moon, Sun } from "lucide-react";
import { useTheme } from "../../context/ThemeContext";

export function ThemeToggle() {
  const { theme, toggleTheme } = useTheme();
  const [anim, setAnim] = useState<"to-light" | "to-dark" | null>(null);

  useEffect(() => {
    if (!anim) {
      return;
    }
    const timer = window.setTimeout(() => setAnim(null), 360);
    return () => window.clearTimeout(timer);
  }, [anim]);

  const handleToggle = () => {
    setAnim(theme === "dark" ? "to-light" : "to-dark");
    toggleTheme();
  };

  return (
    <button
      type="button"
      onClick={handleToggle}
      role="switch"
      aria-checked={theme === "light"}
      aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} mode`}
      title={`Switch to ${theme === "dark" ? "light" : "dark"} mode`}
      className="relative inline-flex h-8 w-[54px] shrink-0 cursor-pointer items-center rounded-full border p-1 transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--cerulean)]"
      style={{
        backgroundColor: "var(--bg-subtle)",
        borderColor: "var(--border-strong)",
      }}
    >
      <span
        data-pos={theme}
        data-anim={anim ?? undefined}
        className="theme-thumb flex h-6 w-6 items-center justify-center rounded-full shadow-sm"
        style={{
          backgroundColor:
            theme === "dark" ? "var(--cerulean)" : "var(--rose)",
          color: "#ffffff",
        }}
      >
        {theme === "dark" ? (
          <Moon className="h-3.5 w-3.5" strokeWidth={2.2} />
        ) : (
          <Sun className="h-3.5 w-3.5" strokeWidth={2.2} />
        )}
      </span>
    </button>
  );
}
