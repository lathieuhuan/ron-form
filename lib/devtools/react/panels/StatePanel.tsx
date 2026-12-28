import { useMemo, useState } from "react";
import { ERROR_CAUSES } from "../../../core/constants";
import type { DebugFieldSnapshot } from "../../../core/types";
import type { RegisteredFormSnapshot } from "../../types";
import { CrosshairIcon } from "../components/Icons";
import { JsonTree } from "../components/JsonTree";

export interface StatePanelProps {
  readonly formSnapshot: RegisteredFormSnapshot;
  readonly selectedFieldPath: string | null;
  readonly onSelectField: (path: string) => void;
  readonly pickerActive: boolean;
  readonly onTogglePicker: () => void;
  readonly onReset: () => void;
  readonly onSubmit: () => void;
  readonly onValidateField: (path: string) => void;
}

function getFieldErrorCount(field: DebugFieldSnapshot<unknown>): number {
  let count = 0;
  for (const cause of ERROR_CAUSES) {
    count += field.meta.errors[cause].length;
  }
  return count;
}

export function StatePanel({
  formSnapshot,
  selectedFieldPath,
  onSelectField,
  pickerActive,
  onTogglePicker,
  onReset,
  onSubmit,
  onValidateField,
}: StatePanelProps) {
  const [fieldFilter, setFieldFilter] = useState("");
  const { debugSnapshot } = formSnapshot;
  const { formMeta, fields, values } = debugSnapshot;

  const selectablePaths = useMemo(() => new Set(fields.map((field) => field.path)), [fields]);

  const filteredFields = useMemo(() => {
    const query = fieldFilter.trim().toLowerCase();
    if (!query) {
      return fields;
    }
    return fields.filter(
      (field) =>
        field.path.toLowerCase().includes(query) ||
        Boolean(field.fieldId?.toLowerCase().includes(query)),
    );
  }, [fields, fieldFilter]);

  const activeField = useMemo(() => {
    if (selectedFieldPath) {
      const exact = fields.find((f) => f.path === selectedFieldPath);
      if (exact) {
        return exact;
      }
    }
    return fields[0] ?? null;
  }, [fields, selectedFieldPath]);

  const activeFieldErrors = useMemo(() => {
    if (!activeField) {
      return [];
    }
    return ERROR_CAUSES.map((cause) => ({
      cause,
      errors: activeField.meta.errors[cause],
    })).filter((group) => group.errors.length > 0);
  }, [activeField]);

  return (
    <div className="rfdt-panel" data-rfdt-panel="state">
      <div className="rfdt-subbar">
        <div className="rfdt-chips">
          <span className={`rfdt-pill ${formMeta.isDirty ? "rfdt-pill--on" : ""}`}>
            dirty: {String(formMeta.isDirty)}
          </span>
          <span className={`rfdt-pill ${formMeta.isTouched ? "rfdt-pill--on" : ""}`}>
            touched: {String(formMeta.isTouched)}
          </span>
          <span className={`rfdt-pill ${formMeta.isBlurred ? "rfdt-pill--on" : ""}`}>
            blurred: {String(formMeta.isBlurred)}
          </span>
          <span className={`rfdt-pill ${formMeta.isValidating ? "rfdt-pill--accent" : ""}`}>
            {formMeta.isValidating && <span className="rfdt-spinner" aria-hidden="true" />}
            validating: {String(formMeta.isValidating)}
          </span>
          <span className="rfdt-pill">submitCount: {formMeta.submitCount}</span>
        </div>

        <div className="rfdt-header-group">
          <button
            type="button"
            className={`rfdt-btn rfdt-btn--sm ${pickerActive ? "rfdt-btn--active" : ""}`}
            onClick={onTogglePicker}
            aria-pressed={pickerActive}
            title="Click a form input on the page to inspect its field"
          >
            <CrosshairIcon />
            {pickerActive ? "Picking..." : "Pick Field"}
          </button>
          <button type="button" className="rfdt-btn rfdt-btn--sm" onClick={onSubmit}>
            Submit
          </button>
          <button type="button" className="rfdt-btn rfdt-btn--sm" onClick={onReset}>
            Reset
          </button>
        </div>
      </div>

      <div className="rfdt-split">
        <div className="rfdt-pane">
          <div className="rfdt-section">
            <div className="rfdt-section-title">
              <span>Fields ({fields.length})</span>
              <input
                type="text"
                className="rfdt-input"
                placeholder="Filter fields..."
                aria-label="Filter fields"
                value={fieldFilter}
                onChange={(e) => setFieldFilter(e.target.value)}
              />
            </div>

            {filteredFields.length === 0 ? (
              <div className="rfdt-empty">No matching fields</div>
            ) : (
              <div className="rfdt-field-list" role="listbox" aria-label="Form fields">
                {filteredFields.map((field) => {
                  const errorCount = getFieldErrorCount(field);
                  const isSelected = activeField?.path === field.path;
                  const totalSubs = field.fieldSubscriberCount + field.valueSubscriberCount;

                  return (
                    <button
                      key={field.path}
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      className={`rfdt-field-row ${isSelected ? "rfdt-field-row--selected" : ""}`}
                      onClick={() => onSelectField(field.path)}
                    >
                      <span>{field.path}</span>
                      <span className="rfdt-field-dots">
                        {field.meta.isDirty && (
                          <span className="rfdt-dot rfdt-dot--dirty" title="Dirty" />
                        )}
                        {field.meta.isValidating && (
                          <span className="rfdt-dot rfdt-dot--validating" title="Validating" />
                        )}
                        {errorCount > 0 && (
                          <span className="rfdt-badge rfdt-badge--error" title="Errors">
                            {errorCount}
                          </span>
                        )}
                        {totalSubs > 0 && (
                          <span className="rfdt-badge rfdt-badge--neutral" title="Subscribers">
                            {totalSubs}s
                          </span>
                        )}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="rfdt-section">
            <div className="rfdt-section-title">
              <span>Values</span>
            </div>
            <JsonTree
              value={values}
              defaultExpandedDepth={2}
              onSelectPath={onSelectField}
              selectablePaths={selectablePaths}
            />
          </div>
        </div>

        <div className="rfdt-pane" data-rfdt-field-inspector="true">
          {!activeField ? (
            <div className="rfdt-empty">Select a field to inspect its state and metadata</div>
          ) : (
            <>
              <div className="rfdt-section">
                <div className="rfdt-section-title">
                  <span>Field Inspector</span>
                  <button
                    type="button"
                    className="rfdt-btn rfdt-btn--sm"
                    onClick={() => onValidateField(activeField.path)}
                  >
                    Validate
                  </button>
                </div>

                <div className="rfdt-card">
                  <div className="rfdt-card-header">
                    <span className="rfdt-mono" style={{ fontWeight: 700 }}>
                      {activeField.path}
                    </span>
                    <span className="rfdt-pill rfdt-pill--purple">
                      FieldId: {activeField.fieldId ?? "null"}
                    </span>
                  </div>

                  <div className="rfdt-chips" style={{ marginTop: 6 }}>
                    <span
                      className={`rfdt-pill ${activeField.meta.isDirty ? "rfdt-pill--on" : ""}`}
                    >
                      dirty: {String(activeField.meta.isDirty)}
                    </span>
                    <span
                      className={`rfdt-pill ${activeField.meta.isTouched ? "rfdt-pill--on" : ""}`}
                    >
                      touched: {String(activeField.meta.isTouched)}
                    </span>
                    <span
                      className={`rfdt-pill ${activeField.meta.isBlurred ? "rfdt-pill--on" : ""}`}
                    >
                      blurred: {String(activeField.meta.isBlurred)}
                    </span>
                    <span
                      className={`rfdt-pill ${activeField.meta.isValidating ? "rfdt-pill--accent" : ""}`}
                    >
                      validating: {String(activeField.meta.isValidating)}
                    </span>
                  </div>

                  <div className="rfdt-chips" style={{ marginTop: 6 }}>
                    <span className="rfdt-pill">
                      field subs: {activeField.fieldSubscriberCount}
                    </span>
                    <span className="rfdt-pill">
                      value subs: {activeField.valueSubscriberCount}
                    </span>
                  </div>
                </div>
              </div>

              <div className="rfdt-section">
                <div className="rfdt-section-title">
                  <span>Current Value</span>
                </div>
                <div className="rfdt-card">
                  <JsonTree value={activeField.value} defaultExpandedDepth={3} />
                </div>
              </div>

              <div className="rfdt-section">
                <div className="rfdt-section-title">
                  <span>Errors by Cause</span>
                </div>
                {activeFieldErrors.length === 0 ? (
                  <div className="rfdt-muted">No errors</div>
                ) : (
                  activeFieldErrors.map((group) => (
                    <div key={group.cause} className="rfdt-error-group">
                      <span className="rfdt-pill rfdt-pill--error">{group.cause}</span>
                      {group.errors.map((err, index) => (
                        <div key={`${group.cause}-${index}`} className="rfdt-error-item">
                          {err.message}
                        </div>
                      ))}
                    </div>
                  ))
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
