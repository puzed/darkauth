import { setThemePreference, useTheme } from "@DarkAuth/ui/theme";
import { Moon, Sun } from "lucide-react";

export default function ThemeToggle() {
  const next = useTheme() === "light" ? "dark" : "light";
  const Icon = next === "dark" ? Moon : Sun;

  return (
    <button
      type="button"
      className="theme-toggle-btn"
      onClick={() => setThemePreference(next)}
      aria-label={`Switch to ${next} mode`}
      title={`Switch to ${next} mode`}
    >
      <Icon size={16} aria-hidden="true" />
    </button>
  );
}
