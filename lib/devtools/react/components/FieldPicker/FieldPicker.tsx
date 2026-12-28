import type { RegisteredFormSnapshot } from "@lib/devtools";
import { type ReactNode, useEffect, useMemo, useState } from "react";
import { resolveFieldPathFromElement } from "../../utils/dom";
import { FieldPickerContext, type FieldPickerContextType } from "./FieldPicker.context";

interface FieldPickerProps {
  activeForm: RegisteredFormSnapshot | null;
  children: ReactNode;
  onSelect?: (path: string) => void;
}

export function FieldPicker({ activeForm, children, onSelect }: FieldPickerProps) {
  const [active, setActive] = useState(false);

  // biome-ignore lint/correctness/useExhaustiveDependencies: onSelect
  useEffect(() => {
    if (!active || !activeForm || typeof document === "undefined") {
      return;
    }

    const knownPaths = new Set(activeForm.debugSnapshot.fields.map((field) => field.path));

    const handleClick = (event: MouseEvent) => {
      const target = event.target;
      if (target instanceof Element && target.closest('[data-rfdt-root="true"]')) {
        return;
      }

      const matchedPath = resolveFieldPathFromElement(target, knownPaths);
      if (!matchedPath) {
        return;
      }

      event.preventDefault();
      event.stopPropagation();
      onSelect?.(matchedPath);
      setActive(false);
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setActive(false);
      }
    };

    document.addEventListener("click", handleClick, true);
    document.addEventListener("keydown", handleKeyDown, true);

    return () => {
      document.removeEventListener("click", handleClick, true);
      document.removeEventListener("keydown", handleKeyDown, true);
    };
  }, [active, activeForm]);

  const contextValue = useMemo<FieldPickerContextType>(() => {
    return {
      active,
      toggle: (active) => setActive((prev) => active ?? !prev),
    };
  }, [active]);

  return <FieldPickerContext.Provider value={contextValue}>{children}</FieldPickerContext.Provider>;
}
