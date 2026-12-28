import type { ComponentProps } from "react";
import { useFieldPicker } from "./FieldPicker";
import { CloseIcon } from "./Icons";

type DevToolsCloseProps = Pick<ComponentProps<"button">, "onClick">;

export function DevToolsClose({ onClick, ...rest }: DevToolsCloseProps) {
  const picker = useFieldPicker();

  return (
    <button
      type="button"
      className="rfdt-icon-btn"
      title="Close DevTools"
      aria-label="Close DevTools"
      onClick={(e) => {
        onClick?.(e);
        picker.toggle(false);
      }}
      {...rest}
    >
      <CloseIcon />
    </button>
  );
}
