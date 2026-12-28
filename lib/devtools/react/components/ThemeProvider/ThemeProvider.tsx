import { type ReactNode, useEffect, useMemo, useState } from "react";
import { DEVTOOLS_CSS } from "../../styles";
import type { DevToolsTheme } from "../../types";
import { ThemeContext, type ThemeContextType } from "./Theme.context";

const STYLE_ELEMENT_ATTR = "data-rfdt-styles";

let mountedInstances = 0;
let injectedStyleElement: HTMLStyleElement | null = null;

interface ThemeProviderProps {
  initialTheme?: DevToolsTheme;
  children: ReactNode;
}

export function ThemeProvider({ initialTheme = "dark", children }: ThemeProviderProps) {
  const [theme, setTheme] = useState<DevToolsTheme>(initialTheme);

  // Sync external theme prop updates
  useEffect(() => {
    setTheme(initialTheme);
  }, [initialTheme]);

  useEffect(() => {
    if (typeof document === "undefined") {
      return;
    }

    mountedInstances++;

    if (!injectedStyleElement) {
      const existing = document.head.querySelector<HTMLStyleElement>(
        `style[${STYLE_ELEMENT_ATTR}="true"]`,
      );
      if (existing) {
        injectedStyleElement = existing;
      } else {
        const styleEl = document.createElement("style");
        styleEl.setAttribute(STYLE_ELEMENT_ATTR, "true");
        styleEl.textContent = DEVTOOLS_CSS;
        document.head.appendChild(styleEl);
        injectedStyleElement = styleEl;
      }
    }

    return () => {
      mountedInstances = Math.max(0, mountedInstances - 1);
      if (mountedInstances === 0 && injectedStyleElement) {
        injectedStyleElement.remove();
        injectedStyleElement = null;
      }
    };
  }, []);

  const context = useMemo<ThemeContextType>(() => {
    return {
      theme,
      toggle: () => setTheme((prev) => (prev === "dark" ? "light" : "dark")),
    };
  }, [theme]);

  return (
    <div className="rfdt-root" data-rfdt-root="true" data-theme={theme}>
      <ThemeContext.Provider value={context}>{children}</ThemeContext.Provider>
    </div>
  );
}
