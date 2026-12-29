import type { RegisteredFormSnapshot } from "../../types";
import type { DevToolsTab } from "../types";

export type DevToolsTabsProps = {
  activeTab: DevToolsTab;
  activeForm: RegisteredFormSnapshot | null;
  onTabChange: (tab: DevToolsTab) => void;
};

export function DevToolsTabs({ activeTab, activeForm, onTabChange }: DevToolsTabsProps) {
  return (
    <nav className="rfdt-tabs" role="tablist" aria-label="DevTools sections">
      <button
        type="button"
        role="tab"
        aria-selected={activeTab === "state"}
        className={`rfdt-tab ${activeTab === "state" ? "rfdt-tab--active" : ""}`}
        onClick={() => onTabChange("state")}
      >
        State &amp; Fields
      </button>

      <button
        type="button"
        role="tab"
        aria-selected={activeTab === "diagnostics"}
        className={`rfdt-tab ${activeTab === "diagnostics" ? "rfdt-tab--active" : ""}`}
        onClick={() => onTabChange("diagnostics")}
      >
        Diagnostics
        {activeForm && activeForm.errorCount > 0 && (
          <span className="rfdt-badge rfdt-badge--error">{activeForm.errorCount}</span>
        )}
        {activeForm && activeForm.warnCount > 0 && (
          <span className="rfdt-badge rfdt-badge--warn">{activeForm.warnCount}</span>
        )}
      </button>

      <button
        type="button"
        role="tab"
        aria-selected={activeTab === "timeline"}
        className={`rfdt-tab ${activeTab === "timeline" ? "rfdt-tab--active" : ""}`}
        onClick={() => onTabChange("timeline")}
      >
        Timeline
        {activeForm && activeForm.events.length > 0 && (
          <span className="rfdt-badge rfdt-badge--neutral">{activeForm.events.length}</span>
        )}
      </button>

      <button
        type="button"
        role="tab"
        aria-selected={activeTab === "validators"}
        className={`rfdt-tab ${activeTab === "validators" ? "rfdt-tab--active" : ""}`}
        onClick={() => onTabChange("validators")}
      >
        Validators &amp; Subs
        {activeForm && activeForm.debugSnapshot.pendingAsync.length > 0 && (
          <span className="rfdt-badge rfdt-badge--secondary">
            {activeForm.debugSnapshot.pendingAsync.length}
          </span>
        )}
      </button>
    </nav>
  );
}
