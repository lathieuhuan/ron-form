import { useContainerContext } from "./DevToolsDrawer";
import { DockIcon } from "./Icons";

export function ToggleDockButton() {
  const { dockPos, toggleDockPos } = useContainerContext();

  return (
    <button
      type="button"
      className="rfdt-icon-btn"
      onClick={toggleDockPos}
      title={dockPos === "bottom" ? "Dock right" : "Dock bottom"}
      aria-label={dockPos === "bottom" ? "Dock right" : "Dock bottom"}
    >
      <DockIcon />
    </button>
  );
}
