import {
  type MouseEvent as ReactMouseEvent,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import type { Noop } from "../../core/types";
import { attachConsoleLogger } from "../adapters/consoleLogger";
import { attachStrictMode } from "../adapters/strictMode";
import { createFormDevTools } from "../FormDevTools";
import type { AnyInspectableForm, FormDevTools } from "../types";
import { BugIcon, CloseIcon, DockIcon } from "./components/Icons";
import { DiagnosticsPanel } from "./panels/DiagnosticsPanel";
import { StatePanel } from "./panels/StatePanel";
import { TimelinePanel } from "./panels/TimelinePanel";
import { ValidatorsSubsPanel } from "./panels/ValidatorsSubsPanel";
import { useInjectDevToolsStyles } from "./styles";
import type {
  DevToolsDockPosition,
  DevToolsFormEntry,
  DevToolsTab,
  DevToolsTheme,
  RonFormDevToolsProps,
} from "./types";

const DEFAULT_BOTTOM_HEIGHT = 380;
const DEFAULT_RIGHT_WIDTH = 480;
const MIN_DRAWER_SIZE = 220;
const MAX_DRAWER_RATIO = 0.85;

function resolveFieldPathFromElement(
  target: EventTarget | null,
  knownPaths: ReadonlySet<string>,
): string | null {
  if (!(target instanceof Element)) {
    return null;
  }

  let current: Element | null = target;

  while (current && current !== document.body) {
    const explicit = current.getAttribute("data-rf-field") || current.getAttribute("data-field");
    if (explicit) {
      return explicit;
    }

    const nameAttr = current.getAttribute("name");
    if (nameAttr && (knownPaths.size === 0 || knownPaths.has(nameAttr))) {
      return nameAttr;
    }

    if (current instanceof HTMLLabelElement && current.htmlFor) {
      const labeled = document.getElementById(current.htmlFor);
      if (labeled) {
        const labeledName =
          labeled.getAttribute("data-rf-field") ||
          labeled.getAttribute("data-field") ||
          labeled.getAttribute("name") ||
          labeled.id;
        if (labeledName && (knownPaths.size === 0 || knownPaths.has(labeledName))) {
          return labeledName;
        }
      }
    }

    if (current.id && knownPaths.has(current.id)) {
      return current.id;
    }

    if (nameAttr) {
      return nameAttr;
    }

    current = current.parentElement;
  }

  return null;
}

function triggerJsonDownload(filename: string, content: string): void {
  if (typeof document === "undefined" || typeof URL === "undefined" || !URL.createObjectURL) {
    return;
  }

  const blob = new Blob([content], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

export function RonFormDevTools({
  form,
  formId,
  formName,
  forms,
  devtools: externalDevtools,
  devtoolsOptions,
  buttonPosition = "bottom-right",
  defaultDock = "bottom",
  defaultOpen = false,
  defaultTab = "state",
  theme: initialTheme = "dark",
  defaultSize,
  defaultConsoleLogger = false,
  consoleLoggerOptions,
  defaultStrictMode = false,
  strictModeOptions,
}: RonFormDevToolsProps) {
  useInjectDevToolsStyles();

  const internalDevtoolsRef = useRef<FormDevTools | null>(null);
  if (!externalDevtools && !internalDevtoolsRef.current) {
    internalDevtoolsRef.current = createFormDevTools(devtoolsOptions);
  }
  const devtools = externalDevtools ?? (internalDevtoolsRef.current as FormDevTools);

  const snapshot = useSyncExternalStore(
    devtools.subscribe,
    devtools.getSnapshot,
    devtools.getSnapshot,
  );

  const [isOpen, setIsOpen] = useState(defaultOpen);
  const [activeTab, setActiveTab] = useState<DevToolsTab>(defaultTab);
  const [dock, setDock] = useState<DevToolsDockPosition>(defaultDock);
  const [theme, setTheme] = useState<DevToolsTheme>(initialTheme);
  const [drawerSize, setDrawerSize] = useState<number>(
    defaultSize ?? (defaultDock === "bottom" ? DEFAULT_BOTTOM_HEIGHT : DEFAULT_RIGHT_WIDTH),
  );
  const [isResizing, setIsResizing] = useState(false);
  const [selectedFieldByForm, setSelectedFieldByForm] = useState<Record<string, string>>({});
  const [pickerActive, setPickerActive] = useState(false);
  const [consoleLoggerEnabled, setConsoleLoggerEnabled] = useState(defaultConsoleLogger);
  const [strictModeEnabled, setStrictModeEnabled] = useState(defaultStrictMode);
  const [exportFeedback, setExportFeedback] = useState(false);

  const exportTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Sync external theme prop updates
  useEffect(() => {
    setTheme(initialTheme);
  }, [initialTheme]);

  // Register prop-supplied forms stably without resetting timelines on inline array re-renders
  const managedRegsRef = useRef<
    Map<AnyInspectableForm, { id?: string; name?: string; unsub: Noop }>
  >(new Map());
  const managedDevtoolsRef = useRef<FormDevTools>(devtools);

  const desiredEntries = useMemo<DevToolsFormEntry[]>(() => {
    const list: DevToolsFormEntry[] = [];
    if (form) {
      list.push({ form, id: formId, name: formName });
    }
    if (forms) {
      for (const entry of forms) {
        list.push(entry);
      }
    }
    return list;
  }, [form, formId, formName, forms]);

  useEffect(() => {
    const managed = managedRegsRef.current;

    // If the devtools controller instance changed, tear down old registrations first
    if (managedDevtoolsRef.current !== devtools) {
      for (const reg of managed.values()) {
        reg.unsub();
      }
      managed.clear();
      managedDevtoolsRef.current = devtools;
    }

    const desiredMap = new Map<AnyInspectableForm, DevToolsFormEntry>();
    for (const entry of desiredEntries) {
      desiredMap.set(entry.form, entry);
    }

    // Unsubscribe removed forms or forms whose explicit id changed
    for (const [registeredForm, reg] of Array.from(managed.entries())) {
      const next = desiredMap.get(registeredForm);
      if (!next || next.id !== reg.id) {
        reg.unsub();
        managed.delete(registeredForm);
      }
    }

    // Register newly added forms
    for (const entry of desiredEntries) {
      const existing = managed.get(entry.form);
      if (!existing) {
        const unsub = devtools.register(entry.form, {
          id: entry.id,
          name: entry.name,
        });
        managed.set(entry.form, { id: entry.id, name: entry.name, unsub });
      } else if (existing.name !== entry.name && entry.name !== undefined) {
        // Update display name via idempotent re-register + release extra ref
        const tempUnsub = devtools.register(entry.form, {
          id: entry.id,
          name: entry.name,
        });
        tempUnsub();
        existing.name = entry.name;
      }
    }
  }, [devtools, desiredEntries]);

  // Clean up all prop-managed registrations on unmount
  useEffect(() => {
    return () => {
      for (const reg of managedRegsRef.current.values()) {
        reg.unsub();
      }
      managedRegsRef.current.clear();

      if (exportTimerRef.current !== null) {
        clearTimeout(exportTimerRef.current);
      }
    };
  }, []);

  // Stable key of registered form IDs for attaching live adapters
  const registeredFormIdsKey = snapshot.forms.map((f) => `${f.id}\u0001${f.name}`).join("\u0000");

  // Live Console Logger adapter toggle
  useEffect(() => {
    if (!consoleLoggerEnabled || !registeredFormIdsKey) {
      return;
    }

    const unsubs: Noop[] = [];
    for (const pair of registeredFormIdsKey.split("\u0000")) {
      const [id, name] = pair.split("\u0001");
      const target = devtools._getForm(id);
      if (target) {
        unsubs.push(
          attachConsoleLogger(target, {
            ...consoleLoggerOptions,
            formName: name,
          }),
        );
      }
    }

    return () => {
      for (const unsub of unsubs) {
        unsub();
      }
    };
  }, [consoleLoggerEnabled, consoleLoggerOptions, devtools, registeredFormIdsKey]);

  // Live Strict Mode adapter toggle
  useEffect(() => {
    if (!strictModeEnabled || !registeredFormIdsKey) {
      return;
    }

    const unsubs: Noop[] = [];
    for (const pair of registeredFormIdsKey.split("\u0000")) {
      const [id] = pair.split("\u0001");
      const target = devtools._getForm(id);
      if (target) {
        unsubs.push(attachStrictMode(target, strictModeOptions));
      }
    }

    return () => {
      for (const unsub of unsubs) {
        unsub();
      }
    };
  }, [strictModeEnabled, strictModeOptions, devtools, registeredFormIdsKey]);

  const activeForm = useMemo(() => {
    if (snapshot.selectedFormId) {
      const found = snapshot.forms.find((f) => f.id === snapshot.selectedFormId);
      if (found) {
        return found;
      }
    }
    return snapshot.forms[0] ?? null;
  }, [snapshot.forms, snapshot.selectedFormId]);

  const isAnyValidating = useMemo(
    () =>
      snapshot.forms.some(
        (f) => f.debugSnapshot.formMeta.isValidating || f.debugSnapshot.pendingAsync.length > 0,
      ),
    [snapshot.forms],
  );

  // Page DOM click-to-select field picker
  useEffect(() => {
    if (!pickerActive || !activeForm || typeof document === "undefined") {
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

      setSelectedFieldByForm((prev) => ({
        ...prev,
        [activeForm.id]: matchedPath,
      }));
      setActiveTab("state");
      setPickerActive(false);
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setPickerActive(false);
      }
    };

    document.addEventListener("click", handleClick, true);
    document.addEventListener("keydown", handleKeyDown, true);

    return () => {
      document.removeEventListener("click", handleClick, true);
      document.removeEventListener("keydown", handleKeyDown, true);
    };
  }, [pickerActive, activeForm]);

  const handleSelectField = useCallback(
    (path: string) => {
      if (!activeForm) {
        return;
      }
      setSelectedFieldByForm((prev) => ({
        ...prev,
        [activeForm.id]: path,
      }));
      setActiveTab("state");
    },
    [activeForm],
  );

  const handleTabChange = (tab: DevToolsTab) => {
    setActiveTab(tab);
    if (
      tab === "diagnostics" &&
      activeForm &&
      (activeForm.errorCount > 0 || activeForm.warnCount > 0)
    ) {
      devtools.markDiagnosticsRead(activeForm.id);
    }
  };

  const handleToggleDock = () => {
    setDock((prev) => {
      const next: DevToolsDockPosition = prev === "bottom" ? "right" : "bottom";
      setDrawerSize(next === "bottom" ? DEFAULT_BOTTOM_HEIGHT : DEFAULT_RIGHT_WIDTH);
      return next;
    });
  };

  const handleExport = () => {
    const json = devtools.exportSnapshot(activeForm?.id);
    const filename = `ron-form-${activeForm?.id ?? "all"}-snapshot.json`;
    triggerJsonDownload(filename, json);

    setExportFeedback(true);
    if (exportTimerRef.current !== null) {
      clearTimeout(exportTimerRef.current);
    }
    exportTimerRef.current = setTimeout(() => {
      setExportFeedback(false);
    }, 1500);
  };

  const handleResizeStart = (event: ReactMouseEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsResizing(true);

    const handleMove = (moveEvent: MouseEvent) => {
      if (dock === "bottom") {
        const maxH = Math.floor(window.innerHeight * MAX_DRAWER_RATIO);
        const nextSize = Math.min(
          maxH,
          Math.max(MIN_DRAWER_SIZE, window.innerHeight - moveEvent.clientY),
        );
        setDrawerSize(nextSize);
      } else {
        const maxW = Math.floor(window.innerWidth * MAX_DRAWER_RATIO);
        const nextSize = Math.min(
          maxW,
          Math.max(MIN_DRAWER_SIZE, window.innerWidth - moveEvent.clientX),
        );
        setDrawerSize(nextSize);
      }
    };

    const handleUp = () => {
      setIsResizing(false);
      window.removeEventListener("mousemove", handleMove);
      window.removeEventListener("mouseup", handleUp);
    };

    window.addEventListener("mousemove", handleMove);
    window.addEventListener("mouseup", handleUp);
  };

  const selectedFieldPath = activeForm ? (selectedFieldByForm[activeForm.id] ?? null) : null;
  const drawerStyle =
    dock === "bottom" ? { height: `${drawerSize}px` } : { width: `${drawerSize}px` };

  return (
    <div className="rfdt-root" data-rfdt-root="true" data-theme={theme}>
      {!isOpen && (
        <button
          type="button"
          className={`rfdt-toggle rfdt-toggle--${buttonPosition}`}
          data-rfdt-toggle="true"
          onClick={() => setIsOpen(true)}
          aria-label="Open Ron Form DevTools"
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
          {snapshot.errorCount > 0 && (
            <span
              className="rfdt-badge rfdt-badge--error"
              data-rfdt-error-badge="true"
              title={`${snapshot.errorCount} unread errors`}
            >
              {snapshot.errorCount}
            </span>
          )}
          {snapshot.warnCount > 0 && (
            <span
              className="rfdt-badge rfdt-badge--warn"
              data-rfdt-warn-badge="true"
              title={`${snapshot.warnCount} unread warnings`}
            >
              {snapshot.warnCount}
            </span>
          )}
        </button>
      )}

      {isOpen && (
        <section
          className={`rfdt-drawer rfdt-drawer--${dock}`}
          style={drawerStyle}
          data-rfdt-drawer="true"
          data-dock={dock}
          aria-label="Ron Form DevTools"
        >
          <div
            className={`rfdt-resize-handle rfdt-resize-handle--${dock} ${
              isResizing ? "rfdt-resize-handle--active" : ""
            }`}
            onMouseDown={handleResizeStart}
            aria-hidden="true"
          />

          <header className="rfdt-header">
            <div className="rfdt-header-group">
              <span className="rfdt-brand">
                <BugIcon />
                Ron Form DevTools
                {isAnyValidating && (
                  <span className="rfdt-spinner" data-rfdt-validating-spinner="true" />
                )}
              </span>

              {snapshot.forms.length > 0 && (
                <select
                  className="rfdt-select"
                  aria-label="Select form"
                  data-rfdt-form-select="true"
                  value={activeForm?.id ?? ""}
                  onChange={(e) => devtools.selectForm(e.target.value)}
                >
                  {snapshot.forms.map((f) => {
                    const issues = f.errorCount + f.warnCount;
                    return (
                      <option key={f.id} value={f.id}>
                        {f.name}
                        {issues > 0 ? ` (${f.errorCount}E/${f.warnCount}W)` : ""}
                      </option>
                    );
                  })}
                </select>
              )}

              <button
                type="button"
                className={`rfdt-btn ${snapshot.paused ? "rfdt-btn--warn" : ""}`}
                onClick={() => (snapshot.paused ? devtools.resume() : devtools.pause())}
                aria-pressed={snapshot.paused}
              >
                {snapshot.paused ? "Resume" : "Pause"}
              </button>

              <button
                type="button"
                className="rfdt-btn"
                onClick={() => devtools.clear(activeForm?.id)}
                disabled={!activeForm}
              >
                Clear
              </button>

              <button
                type="button"
                className="rfdt-btn"
                onClick={() => devtools.refresh(activeForm?.id)}
                disabled={!activeForm}
              >
                Refresh
              </button>

              <button
                type="button"
                className="rfdt-btn"
                onClick={handleExport}
                disabled={!activeForm}
              >
                {exportFeedback ? "Exported!" : "Export JSON"}
              </button>
            </div>

            <div className="rfdt-header-group">
              <button
                type="button"
                className={`rfdt-btn ${consoleLoggerEnabled ? "rfdt-btn--active" : ""}`}
                onClick={() => setConsoleLoggerEnabled((prev) => !prev)}
                aria-pressed={consoleLoggerEnabled}
                title="Toggle Console Logger adapter"
              >
                Console Logger
              </button>

              <button
                type="button"
                className={`rfdt-btn ${strictModeEnabled ? "rfdt-btn--danger" : ""}`}
                onClick={() => setStrictModeEnabled((prev) => !prev)}
                aria-pressed={strictModeEnabled}
                title="Toggle Strict Mode adapter (throws RonFormError on error diagnostics)"
              >
                Strict Mode
              </button>

              <button
                type="button"
                className="rfdt-icon-btn"
                onClick={handleToggleDock}
                title={dock === "bottom" ? "Dock right" : "Dock bottom"}
                aria-label={dock === "bottom" ? "Dock right" : "Dock bottom"}
              >
                <DockIcon />
              </button>

              <button
                type="button"
                className="rfdt-btn"
                onClick={() => setTheme((prev) => (prev === "dark" ? "light" : "dark"))}
                title="Toggle theme"
              >
                {theme === "dark" ? "Light" : "Dark"}
              </button>

              <button
                type="button"
                className="rfdt-icon-btn"
                onClick={() => {
                  setPickerActive(false);
                  setIsOpen(false);
                }}
                title="Close DevTools"
                aria-label="Close DevTools"
              >
                <CloseIcon />
              </button>
            </div>
          </header>

          {pickerActive && (
            <div className="rfdt-picker-banner">
              <span>Click any form field on the page to inspect it (Esc to cancel)</span>
              <button
                type="button"
                className="rfdt-btn rfdt-btn--sm"
                onClick={() => setPickerActive(false)}
              >
                Cancel
              </button>
            </div>
          )}

          <nav className="rfdt-tabs" role="tablist" aria-label="DevTools sections">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "state"}
              className={`rfdt-tab ${activeTab === "state" ? "rfdt-tab--active" : ""}`}
              onClick={() => handleTabChange("state")}
            >
              State &amp; Fields
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "diagnostics"}
              className={`rfdt-tab ${activeTab === "diagnostics" ? "rfdt-tab--active" : ""}`}
              onClick={() => handleTabChange("diagnostics")}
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
              onClick={() => handleTabChange("timeline")}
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
              onClick={() => handleTabChange("validators")}
            >
              Validators &amp; Subs
              {activeForm && activeForm.debugSnapshot.pendingAsync.length > 0 && (
                <span className="rfdt-badge rfdt-badge--accent">
                  {activeForm.debugSnapshot.pendingAsync.length}
                </span>
              )}
            </button>
          </nav>

          <div className="rfdt-body">
            {!activeForm ? (
              <div className="rfdt-empty">
                No forms registered. Pass a <code>form</code>, <code>forms</code>, or{" "}
                <code>devtools</code> prop to inspect forms.
              </div>
            ) : activeTab === "state" ? (
              <StatePanel
                formSnapshot={activeForm}
                selectedFieldPath={selectedFieldPath}
                onSelectField={handleSelectField}
                pickerActive={pickerActive}
                onTogglePicker={() => setPickerActive((prev) => !prev)}
                onReset={() => devtools.reset(activeForm.id)}
                onSubmit={() => devtools.submit(activeForm.id)}
                onValidateField={(path) => {
                  void devtools.validateField(activeForm.id, path);
                }}
              />
            ) : activeTab === "diagnostics" ? (
              <DiagnosticsPanel events={activeForm.events} onInspectField={handleSelectField} />
            ) : activeTab === "timeline" ? (
              <TimelinePanel
                events={activeForm.events}
                droppedEvents={activeForm.droppedEvents}
                onInspectField={handleSelectField}
              />
            ) : (
              <ValidatorsSubsPanel
                debugSnapshot={activeForm.debugSnapshot}
                onInspectField={handleSelectField}
              />
            )}
          </div>
        </section>
      )}
    </div>
  );
}
