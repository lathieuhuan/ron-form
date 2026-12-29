import type { ComponentProps } from "react";
import type { DevToolsButtonPosition } from "../types";
import { BugIcon } from "./Icons";

export type DevToolsToggleProps = Pick<ComponentProps<"button">, "onClick"> & {
  buttonPosition: DevToolsButtonPosition;
  isAnyValidating: boolean;
  errorCount: number;
  warnCount: number;
};

export function DevToolsToggle({
  buttonPosition,
  isAnyValidating,
  errorCount,
  warnCount,
  ...rest
}: DevToolsToggleProps) {
  return (
    <button
      type="button"
      className={`rfdt-toggle rfdt-toggle--${buttonPosition}`}
      data-rfdt-toggle="true"
      aria-label="Open Ron Form DevTools"
      {...rest}
    >
      <BugIcon />
      <span>Ron Form</span>
      {isAnyValidating && (
        <span
          className="rfdt-spinner"
          data-rfdt-validating-spinner="true"
          aria-label="Validating"
        />
      )}
      {errorCount > 0 && (
        <span
          className="rfdt-badge rfdt-badge--error"
          data-rfdt-error-badge="true"
          title={`${errorCount} unread errors`}
        >
          {errorCount}
        </span>
      )}
      {warnCount > 0 && (
        <span
          className="rfdt-badge rfdt-badge--warn"
          data-rfdt-warn-badge="true"
          title={`${warnCount} unread warnings`}
        >
          {warnCount}
        </span>
      )}
    </button>
  );
}
