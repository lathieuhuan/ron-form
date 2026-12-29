import { type ReactNode, useEffect, useRef, useState } from "react";
import { MoreVerticalIcon } from "./Icons";

type DevToolsMenuProps = {
  children: ReactNode;
  active?: boolean;
};

export function DevToolsMenu({ children, active = false }: DevToolsMenuProps) {
  const [open, setOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!open || typeof document === "undefined") {
      return;
    }

    const handlePointerOutside = (event: MouseEvent) => {
      const target = event.target;
      if (menuRef.current && target instanceof Node && !menuRef.current.contains(target)) {
        setOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };

    document.addEventListener("mousedown", handlePointerOutside);
    document.addEventListener("click", handlePointerOutside);
    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.removeEventListener("mousedown", handlePointerOutside);
      document.removeEventListener("click", handlePointerOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  return (
    <div className="rfdt-menu" ref={menuRef}>
      <button
        ref={triggerRef}
        type="button"
        className="rfdt-icon-btn rfdt-menu-trigger"
        title="More options"
        aria-label="More options"
        aria-haspopup="menu"
        aria-expanded={open}
        data-rfdt-menu-trigger="true"
        data-active={active}
        onClick={() => setOpen((prev) => !prev)}
      >
        <MoreVerticalIcon />
      </button>

      {open && (
        <div
          className="rfdt-menu-dropdown"
          role="menu"
          aria-label="More options"
          data-rfdt-menu="true"
        >
          {children}
        </div>
      )}
    </div>
  );
}
