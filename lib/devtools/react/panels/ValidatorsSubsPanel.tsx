import { useMemo, useState } from "react";
import type { FormDebugSnapshot } from "../../../core/types";

export interface ValidatorsSubsPanelProps {
  readonly debugSnapshot: FormDebugSnapshot<unknown>;
  readonly onInspectField: (path: string) => void;
}

interface ValidatorRow {
  readonly key: string;
  readonly kind: "sync" | "async";
  readonly cause: "change" | "blur";
}

function renderValidatorPattern(pattern: string) {
  const parts = pattern.split("[n]");
  if (parts.length === 1) {
    return <span className="rfdt-mono">{pattern}</span>;
  }

  return (
    <span className="rfdt-mono">
      {parts.map((part, index) => (
        <span key={`${part}-${index}`}>
          {part}
          {index < parts.length - 1 && <span className="rfdt-wildcard">[n]</span>}
        </span>
      ))}
    </span>
  );
}

export function ValidatorsSubsPanel({ debugSnapshot, onInspectField }: ValidatorsSubsPanelProps) {
  const [showAllFields, setShowAllFields] = useState(false);

  const validatorRows = useMemo<ValidatorRow[]>(() => {
    const rows: ValidatorRow[] = [];
    for (const key of debugSnapshot.validators.sync.change) {
      rows.push({ key, kind: "sync", cause: "change" });
    }
    for (const key of debugSnapshot.validators.sync.blur) {
      rows.push({ key, kind: "sync", cause: "blur" });
    }
    for (const key of debugSnapshot.validators.async.change) {
      rows.push({ key, kind: "async", cause: "change" });
    }
    for (const key of debugSnapshot.validators.async.blur) {
      rows.push({ key, kind: "async", cause: "blur" });
    }
    return rows;
  }, [debugSnapshot.validators]);

  const subscribedFields = useMemo(() => {
    if (showAllFields) {
      return debugSnapshot.fields;
    }
    return debugSnapshot.fields.filter(
      (field) => field.fieldSubscriberCount > 0 || field.valueSubscriberCount > 0,
    );
  }, [debugSnapshot.fields, showAllFields]);

  return (
    <div className="rfdt-panel" data-rfdt-panel="validators">
      <div className="rfdt-scroll">
        <div className="rfdt-section">
          <div className="rfdt-section-title">
            <span>Pending Async Validations ({debugSnapshot.pendingAsync.length})</span>
          </div>

          {debugSnapshot.pendingAsync.length === 0 ? (
            <div className="rfdt-muted">No pending or in-flight async validations</div>
          ) : (
            <table className="rfdt-table">
              <thead>
                <tr>
                  <th>Path</th>
                  <th>FieldId</th>
                  <th>Cause</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {debugSnapshot.pendingAsync.map((item, idx) => (
                  <tr key={`${item.fieldId}-${item.cause}-${item.status}-${idx}`}>
                    <td className="rfdt-mono">
                      {item.path ? (
                        <button
                          type="button"
                          className="rfdt-link"
                          onClick={() => onInspectField(item.path as string)}
                        >
                          {item.path}
                        </button>
                      ) : (
                        <span className="rfdt-dim">removed</span>
                      )}
                    </td>
                    <td className="rfdt-mono rfdt-muted">{item.fieldId}</td>
                    <td>
                      <span className="rfdt-pill">{item.cause}</span>
                    </td>
                    <td>
                      <span
                        className={`rfdt-pill ${
                          item.status === "running" ? "rfdt-pill--accent" : "rfdt-pill--warn"
                        }`}
                      >
                        {item.status === "running" && (
                          <span className="rfdt-spinner" aria-hidden="true" />
                        )}
                        {item.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        <div className="rfdt-section">
          <div className="rfdt-section-title">
            <span>Registered Validators ({validatorRows.length})</span>
          </div>

          {validatorRows.length === 0 ? (
            <div className="rfdt-muted">No validators registered</div>
          ) : (
            <table className="rfdt-table">
              <thead>
                <tr>
                  <th>Field / Pattern</th>
                  <th>Type</th>
                  <th>Cause</th>
                </tr>
              </thead>
              <tbody>
                {validatorRows.map((row) => (
                  <tr key={`${row.kind}-${row.cause}-${row.key}`}>
                    <td>{renderValidatorPattern(row.key)}</td>
                    <td>
                      <span
                        className={`rfdt-pill ${
                          row.kind === "async" ? "rfdt-pill--purple" : "rfdt-pill--accent"
                        }`}
                      >
                        {row.kind}
                      </span>
                    </td>
                    <td>
                      <span className="rfdt-pill">{row.cause}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        <div className="rfdt-section">
          <div className="rfdt-section-title">
            <span>Subscriptions ({subscribedFields.length})</span>
            <button
              type="button"
              className={`rfdt-chip ${showAllFields ? "rfdt-chip--active" : ""}`}
              onClick={() => setShowAllFields((prev) => !prev)}
            >
              {showAllFields ? "Showing all fields" : "Subscribed only"}
            </button>
          </div>

          {subscribedFields.length === 0 ? (
            <div className="rfdt-muted">No active field or value subscriptions</div>
          ) : (
            <table className="rfdt-table">
              <thead>
                <tr>
                  <th>Path</th>
                  <th>FieldId</th>
                  <th>Field Subs</th>
                  <th>Value Subs</th>
                </tr>
              </thead>
              <tbody>
                {subscribedFields.map((field) => (
                  <tr key={field.path}>
                    <td>
                      <button
                        type="button"
                        className="rfdt-link"
                        onClick={() => onInspectField(field.path)}
                      >
                        {field.path}
                      </button>
                    </td>
                    <td className="rfdt-mono rfdt-muted">{field.fieldId ?? "null"}</td>
                    <td className="rfdt-mono">{field.fieldSubscriberCount}</td>
                    <td className="rfdt-mono">{field.valueSubscriberCount}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}
