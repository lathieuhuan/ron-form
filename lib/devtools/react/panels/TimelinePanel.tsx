import { useMemo, useState } from "react";
import type { FormDevEvent } from "../../../core/types";
import type { DevToolsEventEntry, FormDevEventCategory } from "../../types";
import { filterDevToolsEvents, getEventPath } from "../../utils";
import { formatInlineValue, formatTime } from "../utils/format";

export interface TimelinePanelProps {
  readonly events: readonly DevToolsEventEntry[];
  readonly droppedEvents: number;
  readonly onInspectField: (path: string) => void;
}

const CATEGORY_OPTIONS: ReadonlyArray<{ id: FormDevEventCategory; label: string }> = [
  { id: "value", label: "Value" },
  { id: "meta", label: "Meta" },
  { id: "array", label: "Array" },
  { id: "validation", label: "Validation" },
  { id: "form", label: "Submit/Reset" },
  { id: "diagnostic", label: "Diagnostic" },
];

const MAX_DURATION_BAR_MS = 500;

function getCategoryPillClass(category: FormDevEventCategory): string {
  switch (category) {
    case "diagnostic":
      return "rfdt-pill--error";
    case "validation":
      return "rfdt-pill--accent";
    case "array":
      return "rfdt-pill--purple";
    case "value":
      return "rfdt-pill--on";
    case "form":
      return "rfdt-pill--warn";
    case "meta":
      return "";
    default:
      category satisfies never;
      throw new Error("Unhandled");
  }
}

function renderEventDetails(event: FormDevEvent) {
  switch (event.type) {
    case "field:value":
      return (
        <div className="rfdt-timeline-line">
          <span className="rfdt-pill">{event.cause}</span>
          {event.replacedArray && (
            <span className="rfdt-pill rfdt-pill--purple">replacedArray</span>
          )}
          <span className="rfdt-diff">
            <span className="rfdt-diff-old">{formatInlineValue(event.oldValue)}</span>
            <span className="rfdt-dim">→</span>
            <span className="rfdt-diff-new">{formatInlineValue(event.value)}</span>
          </span>
        </div>
      );

    case "field:array":
      return (
        <div className="rfdt-timeline-line">
          <span className="rfdt-pill rfdt-pill--purple">{event.operation}</span>
          <span className="rfdt-mono rfdt-muted">
            len {event.lengthBefore} → {event.lengthAfter}
          </span>
          <span className="rfdt-mono rfdt-dim">{formatInlineValue(event.args, 60)}</span>
        </div>
      );

    case "field:meta": {
      const changed: string[] = [];
      if (event.prevMeta.isDirty !== event.nextMeta.isDirty) {
        changed.push(`dirty:${String(event.nextMeta.isDirty)}`);
      }
      if (event.prevMeta.isTouched !== event.nextMeta.isTouched) {
        changed.push(`touched:${String(event.nextMeta.isTouched)}`);
      }
      if (event.prevMeta.isBlurred !== event.nextMeta.isBlurred) {
        changed.push(`blurred:${String(event.nextMeta.isBlurred)}`);
      }
      if (event.prevMeta.isValidating !== event.nextMeta.isValidating) {
        changed.push(`validating:${String(event.nextMeta.isValidating)}`);
      }
      if (event.prevMeta.errors !== event.nextMeta.errors) {
        changed.push("errors updated");
      }
      return (
        <div className="rfdt-timeline-line">
          {changed.length > 0 ? (
            changed.map((item) => (
              <span key={item} className="rfdt-pill">
                {item}
              </span>
            ))
          ) : (
            <span className="rfdt-dim">meta updated</span>
          )}
        </div>
      );
    }

    case "field:notify:skipped":
      return (
        <div className="rfdt-timeline-line">
          <span className="rfdt-pill">{event.reason}</span>
        </div>
      );

    case "validation:sync":
      return (
        <div className="rfdt-timeline-line">
          <span className="rfdt-pill">{event.cause}</span>
          <span
            className={`rfdt-pill ${event.errorCount > 0 ? "rfdt-pill--error" : "rfdt-pill--on"}`}
          >
            {event.errorCount} {event.errorCount === 1 ? "error" : "errors"}
          </span>
          <span className="rfdt-mono rfdt-dim">{event.durationMs.toFixed(2)}ms</span>
        </div>
      );

    case "validation:async:scheduled":
      return (
        <div className="rfdt-timeline-line">
          <span className="rfdt-pill">{event.cause}</span>
          <span className="rfdt-pill rfdt-pill--warn">debounce {event.debounceMs}ms</span>
        </div>
      );

    case "validation:async:start":
      return (
        <div className="rfdt-timeline-line">
          <span className="rfdt-pill">{event.cause}</span>
          <span className="rfdt-pill rfdt-pill--accent">started</span>
        </div>
      );

    case "validation:async:end": {
      const pct = Math.max(
        4,
        Math.min(100, Math.round((event.durationMs / MAX_DURATION_BAR_MS) * 100)),
      );
      const discarded = event.discardedReason !== undefined;
      return (
        <div className="rfdt-timeline-line">
          <span className="rfdt-pill">{event.cause}</span>
          {discarded ? (
            <span className="rfdt-pill rfdt-pill--warn">
              {event.discardedReason === "aborted" ? "aborted" : "discarded: field-removed"}
            </span>
          ) : (
            <span
              className={`rfdt-pill ${event.errorCount > 0 ? "rfdt-pill--error" : "rfdt-pill--on"}`}
            >
              {event.errorCount} {event.errorCount === 1 ? "error" : "errors"}
            </span>
          )}
          <span className="rfdt-duration-wrap">
            <span className="rfdt-duration-track" aria-hidden="true">
              <span
                className={`rfdt-duration-bar ${discarded ? "rfdt-duration-bar--discarded" : ""}`}
                style={{ width: `${pct}%` }}
              />
            </span>
            <span className="rfdt-mono rfdt-dim">{event.durationMs.toFixed(1)}ms</span>
          </span>
        </div>
      );
    }

    case "validation:async:cancelled":
      return (
        <div className="rfdt-timeline-line">
          <span className="rfdt-pill">{event.cause}</span>
          <span className="rfdt-pill rfdt-pill--warn">cancelled</span>
        </div>
      );

    case "form:submit":
      return (
        <div className="rfdt-timeline-line">
          <span className={`rfdt-pill ${event.valid ? "rfdt-pill--on" : "rfdt-pill--error"}`}>
            {event.valid ? "valid" : "invalid"}
          </span>
          <span className="rfdt-pill">#{event.submitCount}</span>
          {event.errorFields.length > 0 && (
            <span className="rfdt-mono rfdt-muted">errors: {event.errorFields.join(", ")}</span>
          )}
        </div>
      );

    case "form:reset":
      return (
        <div className="rfdt-timeline-line">
          <span className="rfdt-pill rfdt-pill--warn">reset to defaultValues</span>
        </div>
      );

    case "diagnostic":
      return (
        <div className="rfdt-timeline-line">
          <span
            className={`rfdt-pill ${
              event.diagnostic.severity === "error" ? "rfdt-pill--error" : "rfdt-pill--warn"
            }`}
          >
            {event.diagnostic.code}
          </span>
          <span className="rfdt-muted">{event.diagnostic.message}</span>
        </div>
      );

    default:
      event satisfies never;
      throw new Error("Unhandled");
  }
}

export function TimelinePanel({ events, droppedEvents, onInspectField }: TimelinePanelProps) {
  const [selectedCategories, setSelectedCategories] = useState<readonly FormDevEventCategory[]>([]);
  const [query, setQuery] = useState("");

  const toggleCategory = (category: FormDevEventCategory) => {
    setSelectedCategories((prev) =>
      prev.includes(category) ? prev.filter((item) => item !== category) : [...prev, category],
    );
  };

  const filteredEvents = useMemo(
    () =>
      filterDevToolsEvents(events, {
        categories: selectedCategories.length > 0 ? selectedCategories : undefined,
        query: query || undefined,
      }),
    [events, selectedCategories, query],
  );

  return (
    <div className="rfdt-panel" data-rfdt-panel="timeline">
      <div className="rfdt-subbar">
        <div className="rfdt-chips">
          <button
            type="button"
            className={`rfdt-chip ${selectedCategories.length === 0 ? "rfdt-chip--active" : ""}`}
            onClick={() => setSelectedCategories([])}
          >
            All ({events.length})
          </button>
          {CATEGORY_OPTIONS.map((option) => {
            const active = selectedCategories.includes(option.id);
            return (
              <button
                key={option.id}
                type="button"
                className={`rfdt-chip ${active ? "rfdt-chip--active" : ""}`}
                onClick={() => toggleCategory(option.id)}
                aria-pressed={active}
              >
                {option.label}
              </button>
            );
          })}
        </div>

        <div className="rfdt-header-group">
          {droppedEvents > 0 && (
            <span className="rfdt-dim" title="Older events evicted by ring buffer limit">
              +{droppedEvents} evicted
            </span>
          )}
          <input
            type="text"
            className="rfdt-input"
            placeholder="Filter timeline..."
            aria-label="Filter timeline"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
      </div>

      <div className="rfdt-scroll" style={{ padding: 0 }}>
        {filteredEvents.length === 0 ? (
          <div className="rfdt-empty">
            {events.length === 0 ? "No events recorded yet" : "No events match the active filters"}
          </div>
        ) : (
          filteredEvents.map((entry) => {
            const path = getEventPath(entry.event);
            return (
              <div
                key={entry.id}
                className="rfdt-timeline-row"
                data-rfdt-event-type={entry.event.type}
              >
                <span className="rfdt-timeline-seq">#{entry.id}</span>
                <span className="rfdt-timeline-time">{formatTime(entry.timestamp)}</span>
                <div className="rfdt-timeline-main">
                  <div className="rfdt-timeline-line">
                    <span className={`rfdt-pill ${getCategoryPillClass(entry.category)}`}>
                      {entry.event.type}
                    </span>
                    {path && (
                      <button
                        type="button"
                        className="rfdt-link"
                        onClick={() => onInspectField(path)}
                      >
                        {path}
                      </button>
                    )}
                  </div>
                  {renderEventDetails(entry.event)}
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
