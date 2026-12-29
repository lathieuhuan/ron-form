import { useContainerContext } from "./DevToolsDrawer";
import { DockIcon } from "./Icons";

export function DockToggle() {
  const { dockPos, toggleDockPos } = useContainerContext();
  const label = dockPos === "bottom" ? "Dock right" : "Dock bottom";

  return (
    <button
      type="button"
      role="menuitem"
      className="rfdt-menu-item"
      onClick={toggleDockPos}
      title={label}
      aria-label={label}
    >
      <span>{label}</span>
      <span className="rfdt-menu-item-icon">
        <DockIcon />
      </span>
    </button>
  );
}
