import { createContext, useContext } from "react";
import type { DevToolsTheme } from "../../types";

export type ThemeContextType = {
  theme: DevToolsTheme;
  toggle: () => void;
};

export const ThemeContext = createContext<ThemeContextType | null>(null);

export function useThemeControl() {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error("useThemeControl must be used inside a ThemeProvider");
  }
  return context;
}
