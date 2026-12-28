import { useThemeControl } from "./ThemeProvider";

export function ThemeToggle() {
  const { theme, toggle } = useThemeControl();

  return (
    <button type="button" className="rfdt-btn" title="Toggle theme" onClick={toggle}>
      {theme === "dark" ? "Light" : "Dark"}
    </button>
  );
}
