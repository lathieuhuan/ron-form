import { useMemo, useState } from "react";
import type { FormDiagnosticCode, FormDiagnosticSeverity } from "../../../core/types";
import type { DevToolsEventEntry } from "../../types";
import { filterDevToolsEvents } from "../../utils";
import { JsonTree } from "../components/JsonTree";
import { formatTime } from "../utils/format";

export interface DiagnosticsPanelProps {
  readonly events: readonly DevToolsEventEntry[];
  readonly onInspectField: (path: string) => void;
}

const DIAGNOSTIC_CODES: readonly FormDiagnosticCode[] = [
  "SET_VALUE_FAILED",
  "ARRAY_TARGET_NOT_ARRAY",
  "ARRAY_INDEX_OUT_OF_BOUNDS",
  "META_FIELD_UNRESOLVABLE",
  "ASYNC_VALIDATOR_THREW",
];

export function DiagnosticsPanel({ events, onInspectField }: DiagnosticsPanelProps) {
  const [severityFilter, setSeverityFilter] = useState<FormDiagnosticSeverity | "all">("all");
  const [selectedCodes, setSelectedCodes] = useState<readonly FormDiagnosticCode[]>([]);
  const [query, setQuery] = useState("");

  const allDiagnostics = useMemo(
    () => events.filter((entry) => entry.event.type === "diagnostic"),
    [events],
  );

  const counts = useMemo(() => {
    let errors = 0;
    let warns = 0;
    const byCode = new Map<FormDiagnosticCode, number>();

    for (const entry of allDiagnostics) {
      if (entry.event.type !== "diagnostic") {
        continue;
      }
      const { severity, code } = entry.event.diagnostic;
      if (severity === "error") {
        errors++;
      } else {
        warns++;
      }
      byCode.set(code, (byCode.get(code) ?? 0) + 1);
    }

    return { errors, warns, byCode };
  }, [allDiagnostics]);

  const filteredDiagnostics = useMemo(() => {
    const filtered = filterDevToolsEvents(allDiagnostics, {
      categories: ["diagnostic"],
      severities: severityFilter === "all" ? undefined : [severityFilter],
      codes: selectedCodes.length > 0 ? selectedCodes : undefined,
      query: query || undefined,
    });

    // Show newest diagnostics first
    return filtered.reverse();
  }, [allDiagnostics, severityFilter, selectedCodes, query]);

  const toggleCode = (code: FormDiagnosticCode) => {
    setSelectedCodes((prev) =>
      prev.includes(code) ? prev.filter((item) => item !== code) : [...prev, code],
    );
  };

  return (
    <div className="rfdt-panel" data-rfdt-panel="diagnostics">
      <div className="rfdt-subbar">
        <div className="rfdt-chips">
          <button
            type="button"
            className={`rfdt-chip ${severityFilter === "all" ? "rfdt-chip--active" : ""}`}
            onClick={() => setSeverityFilter("all")}
          >
            All ({allDiagnostics.length})
          </button>
          <button
            type="button"
            className={`rfdt-chip rfdt-chip--error ${severityFilter === "error" ? "rfdt-chip--active" : ""}`}
            onClick={() => setSeverityFilter("error")}
          >
            Errors ({counts.errors})
          </button>
          <button
            type="button"
            className={`rfdt-chip rfdt-chip--warn ${severityFilter === "warn" ? "rfdt-chip--active" : ""}`}
            onClick={() => setSeverityFilter("warn")}
          >
            Warnings ({counts.warns})
          </button>
        </div>

        <input
          type="text"
          className="rfdt-input"
          placeholder="Search diagnostics..."
          aria-label="Search diagnostics"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>

      <div className="rfdt-subbar">
        <div className="rfdt-chips">
          {DIAGNOSTIC_CODES.map((code) => {
            const count = counts.byCode.get(code) ?? 0;
            const active = selectedCodes.includes(code);
            return (
              <button
                key={code}
                type="button"
                className={`rfdt-chip rfdt-mono ${active ? "rfdt-chip--active" : ""}`}
                onClick={() => toggleCode(code)}
                aria-pressed={active}
              >
                {code}
                {count > 0 && <span className="rfdt-dim">({count})</span>}
              </button>
            );
          })}
        </div>
      </div>

      <div className="rfdt-scroll">
        {filteredDiagnostics.length === 0 ? (
          <div className="rfdt-empty">
            {allDiagnostics.length === 0
              ? "No diagnostics recorded"
              : "No diagnostics match the active filters"}
          </div>
        ) : (
          filteredDiagnostics.map((entry) => {
            if (entry.event.type !== "diagnostic") {
              return null;
            }
            const { diagnostic } = entry.event;
            const isError = diagnostic.severity === "error";

            return (
              <div
                key={entry.id}
                className={`rfdt-card ${isError ? "rfdt-card--error" : "rfdt-card--warn"}`}
                data-rfdt-diagnostic-code={diagnostic.code}
              >
                <div className="rfdt-card-header">
                  <div className="rfdt-card-meta">
                    <span
                      className={`rfdt-pill ${isError ? "rfdt-pill--error" : "rfdt-pill--warn"}`}
                    >
                      {diagnostic.severity.toUpperCase()}
                    </span>
                    <span className="rfdt-pill rfdt-mono">{diagnostic.code}</span>
                    {diagnostic.path && (
                      <button
                        type="button"
                        className="rfdt-link"
                        onClick={() => onInspectField(diagnostic.path as string)}
                        title={`Inspect field "${diagnostic.path}"`}
                      >
                        {diagnostic.path}
                      </button>
                    )}
                  </div>
                  <span className="rfdt-mono rfdt-dim">
                    #{entry.id} · {formatTime(entry.timestamp)}
                  </span>
                </div>

                <div>{diagnostic.message}</div>

                <details className="rfdt-details" open>
                  <summary>Context</summary>
                  <div className="rfdt-pre">
                    <JsonTree value={diagnostic.context} defaultExpandedDepth={2} />
                  </div>
                </details>

                {entry.stack && (
                  <details className="rfdt-details">
                    <summary>Call-site stack trace</summary>
                    <pre className="rfdt-pre">{entry.stack}</pre>
                  </details>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
