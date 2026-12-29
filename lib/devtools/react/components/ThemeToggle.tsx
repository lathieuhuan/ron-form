import { MoonIcon, SunIcon } from "./Icons";
import { useThemeControl } from "./ThemeProvider";

export function ThemeToggle() {
  const { theme, toggle } = useThemeControl();
  const isDark = theme === "dark";
  const label = isDark ? "Light theme" : "Dark theme";

  return (
    <button
      type="button"
      role="menuitem"
      className="rfdt-menu-item"
      title="Toggle theme"
      aria-label={label}
      onClick={toggle}
    >
      <span>{label}</span>
      <span className="rfdt-menu-item-icon">{isDark ? <SunIcon /> : <MoonIcon />}</span>
    </button>
  );
}
