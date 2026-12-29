import { useCallback, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { createFormDevTools } from "../FormDevTools";
import type { FormDevTools, RegisteredFormSnapshot } from "../types";
import { DevToolsClose } from "./components/DevToolsClose";
import { DevToolsDrawer } from "./components/DevToolsDrawer/DevToolsDrawer";
import { DevToolsMenu } from "./components/DevToolsMenu";
import { DevToolsTabs } from "./components/DevToolsTabs";
import { DevToolsToggle } from "./components/DevToolsToggle";
import { DockToggle } from "./components/DockToggle";
import { ExportJsonButton } from "./components/ExportJsonButton";
import { FieldPicker } from "./components/FieldPicker";
import { FieldPickerMessage } from "./components/FieldPickerMessage";
import { FormSelect } from "./components/FormSelect";
import { BugIcon } from "./components/Icons";
import { ThemeProvider } from "./components/ThemeProvider";
import { ThemeToggle } from "./components/ThemeToggle";
import { useDevToolsAdapters } from "./hooks/useDevToolsAdapters";
import { useRegisterPropForms } from "./hooks/useRegisterPropForms";
import { DiagnosticsPanel } from "./panels/DiagnosticsPanel";
import { StatePanel } from "./panels/StatePanel";
import { TimelinePanel } from "./panels/TimelinePanel";
import { ValidatorsSubsPanel } from "./panels/ValidatorsSubsPanel";
import type { DevToolsTab, RonFormDevToolsProps } from "./types";
import { triggerJsonDownload } from "./utils/dom";

export function RonFormDevTools({
  form,
  formId,
  formName,
  forms,
  devTools: externalDevtools,
  devToolsOptions,
  buttonPosition = "bottom-right",
  defaultDockPos = "bottom",
  defaultOpen = false,
  defaultTab = "state",
  theme,
  defaultSize,
  defaultConsoleLogger = false,
  consoleLoggerOptions,
  defaultStrictMode = false,
  strictModeOptions,
}: RonFormDevToolsProps) {
  //
  const internalDevtoolsRef = useRef<FormDevTools | null>(null);
  if (!externalDevtools && !internalDevtoolsRef.current) {
    internalDevtoolsRef.current = createFormDevTools(devToolsOptions);
  }
  const devTools = externalDevtools ?? (internalDevtoolsRef.current as FormDevTools);

  const snapshot = useSyncExternalStore(
    devTools.subscribe,
    devTools.getSnapshot,
    devTools.getSnapshot,
  );

  const [open, setOpen] = useState(defaultOpen);
  const [activeTab, setActiveTab] = useState<DevToolsTab>(defaultTab);
  const [selectedFieldByForm, setSelectedFieldByForm] = useState<Record<string, string>>({});
  const [consoleLoggerEnabled, setConsoleLoggerEnabled] = useState(defaultConsoleLogger);
  const [strictModeEnabled, setStrictModeEnabled] = useState(defaultStrictMode);

  useRegisterPropForms({ devTools, form, formId, formName, forms });

  useDevToolsAdapters({
    devtools: devTools,
    forms: snapshot.forms,
    consoleLoggerEnabled,
    consoleLoggerOptions,
    strictModeEnabled,
    strictModeOptions,
  });

  const activeForm: RegisteredFormSnapshot | null = useMemo(() => {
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

  const handleExportJSON = () => {
    const json = devTools.exportSnapshot(activeForm?.id);
    const filename = `ron-form-${activeForm?.id ?? "all"}-snapshot.json`;

    triggerJsonDownload(filename, json);
  };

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
      devTools.markDiagnosticsRead(activeForm.id);
    }
  };

  const selectedFieldPath = activeForm ? (selectedFieldByForm[activeForm.id] ?? null) : null;

  return (
    <FieldPicker activeForm={activeForm} onSelect={handleSelectField}>
      <ThemeProvider initialTheme={theme}>
        {!open && (
          <DevToolsToggle
            buttonPosition={buttonPosition}
            isAnyValidating={isAnyValidating}
            errorCount={snapshot.errorCount}
            warnCount={snapshot.warnCount}
            onClick={() => setOpen(true)}
          />
        )}

        <DevToolsDrawer open={open} defaultDockPos={defaultDockPos} defaultSize={defaultSize}>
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
                <FormSelect
                  forms={snapshot.forms}
                  value={activeForm.id}
                  onChange={(e) => devTools.selectForm(e.target.value)}
                />
              )}

              <div className="rfdt-header-group">
                <button
                  type="button"
                  className={`rfdt-btn ${snapshot.paused ? "rfdt-btn--warn" : ""}`}
                  aria-pressed={snapshot.paused}
                  onClick={() => (snapshot.paused ? devTools.resume() : devTools.pause())}
                >
                  {snapshot.paused ? "Resume" : "Pause"}
                </button>

                <button
                  type="button"
                  className="rfdt-btn"
                  disabled={!activeForm}
                  onClick={() => devTools.clear(activeForm?.id)}
                >
                  Clear
                </button>

                <button
                  type="button"
                  className="rfdt-btn"
                  disabled={!activeForm}
                  onClick={() => devTools.refresh(activeForm?.id)}
                >
                  Refresh
                </button>

                <ExportJsonButton disabled={!activeForm} onClick={handleExportJSON} />
              </div>
            </div>

            <div className="rfdt-header-group rfdt-header-actions">
              <DevToolsMenu active={consoleLoggerEnabled || strictModeEnabled}>
                <button
                  type="button"
                  role="menuitemcheckbox"
                  aria-checked={consoleLoggerEnabled}
                  className="rfdt-menu-item"
                  title="Toggle Console Logger adapter"
                  onClick={() => setConsoleLoggerEnabled((prev) => !prev)}
                >
                  <span>Console Logger</span>
                </button>

                <button
                  type="button"
                  role="menuitemcheckbox"
                  aria-checked={strictModeEnabled}
                  className="rfdt-menu-item"
                  title="Toggle Strict Mode adapter (throws RonFormError on error diagnostics)"
                  onClick={() => setStrictModeEnabled((prev) => !prev)}
                >
                  <span>Strict Mode</span>
                </button>

                <div className="rfdt-menu-divider" role="separator" />

                <DockToggle />

                <ThemeToggle />
              </DevToolsMenu>

              <DevToolsClose onClick={() => setOpen(false)} />
            </div>
          </header>

          <FieldPickerMessage />

          <DevToolsTabs
            activeTab={activeTab}
            activeForm={activeForm}
            onTabChange={handleTabChange}
          />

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
                onReset={() => devTools.reset(activeForm.id)}
                onSubmit={() => devTools.submit(activeForm.id)}
                onValidateField={(path) => {
                  void devTools.validateField(activeForm.id, path);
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
        </DevToolsDrawer>
      </ThemeProvider>
    </FieldPicker>
  );
}
