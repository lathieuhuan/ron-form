import { useEffect } from "react";

const STYLE_ELEMENT_ATTR = "data-rfdt-styles";

let mountedInstances = 0;
let injectedStyleElement: HTMLStyleElement | null = null;

export const DEVTOOLS_CSS = `
.rfdt-root,
.rfdt-root *,
.rfdt-root *::before,
.rfdt-root *::after {
  box-sizing: border-box;
}

.rfdt-root {
  --rfdt-bg: #0f172a;
  --rfdt-bg-elevated: #1e293b;
  --rfdt-bg-subtle: #162033;
  --rfdt-bg-hover: #263449;
  --rfdt-border: #334155;
  --rfdt-border-subtle: #1e293b;
  --rfdt-text: #f1f5f9;
  --rfdt-text-muted: #94a3b8;
  --rfdt-text-dim: #64748b;
  --rfdt-accent: #38bdf8;
  --rfdt-accent-bg: rgba(56, 189, 248, 0.14);
  --rfdt-error: #f87171;
  --rfdt-error-solid: #ef4444;
  --rfdt-error-bg: rgba(239, 68, 68, 0.14);
  --rfdt-warn: #fbbf24;
  --rfdt-warn-solid: #f59e0b;
  --rfdt-warn-bg: rgba(245, 158, 11, 0.14);
  --rfdt-ok: #34d399;
  --rfdt-ok-bg: rgba(16, 185, 129, 0.14);
  --rfdt-purple: #c084fc;
  --rfdt-purple-bg: rgba(168, 85, 247, 0.14);
  --rfdt-shadow: 0 12px 32px rgba(2, 6, 23, 0.55);
  --rfdt-font-sans: ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
  --rfdt-font-mono: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", monospace;

  font-family: var(--rfdt-font-sans);
  font-size: 12px;
  line-height: 1.45;
  color: var(--rfdt-text);
  text-align: left;
  letter-spacing: normal;
  font-weight: 400;
  -webkit-font-smoothing: antialiased;
}

.rfdt-root[data-theme="light"] {
  --rfdt-bg: #ffffff;
  --rfdt-bg-elevated: #f8fafc;
  --rfdt-bg-subtle: #f1f5f9;
  --rfdt-bg-hover: #e2e8f0;
  --rfdt-border: #cbd5e1;
  --rfdt-border-subtle: #e2e8f0;
  --rfdt-text: #0f172a;
  --rfdt-text-muted: #475569;
  --rfdt-text-dim: #64748b;
  --rfdt-accent: #0284c7;
  --rfdt-accent-bg: rgba(2, 132, 199, 0.1);
  --rfdt-error: #dc2626;
  --rfdt-error-solid: #dc2626;
  --rfdt-error-bg: rgba(220, 38, 38, 0.1);
  --rfdt-warn: #b45309;
  --rfdt-warn-solid: #d97706;
  --rfdt-warn-bg: rgba(217, 119, 6, 0.12);
  --rfdt-ok: #059669;
  --rfdt-ok-bg: rgba(5, 150, 105, 0.12);
  --rfdt-purple: #7e22ce;
  --rfdt-purple-bg: rgba(126, 34, 206, 0.1);
  --rfdt-shadow: 0 12px 32px rgba(15, 23, 42, 0.18);
}

.rfdt-root button,
.rfdt-root input,
.rfdt-root select {
  font-family: inherit;
  font-size: inherit;
  line-height: inherit;
  color: inherit;
  margin: 0;
}

.rfdt-root button {
  background: transparent;
  border: 1px solid transparent;
  cursor: pointer;
}

.rfdt-root button:focus-visible,
.rfdt-root input:focus-visible,
.rfdt-root select:focus-visible {
  outline: 2px solid var(--rfdt-accent);
  outline-offset: 1px;
}

/* Floating Toggle Button */
.rfdt-toggle {
  position: fixed;
  bottom: 16px;
  z-index: 99999;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  height: 36px;
  padding: 0 12px;
  border-radius: 999px;
  background: var(--rfdt-bg) !important;
  color: var(--rfdt-text) !important;
  border: 1px solid var(--rfdt-border) !important;
  box-shadow: var(--rfdt-shadow);
  font-weight: 600;
  transition: transform 120ms ease, border-color 120ms ease;
}

.rfdt-toggle:hover {
  border-color: var(--rfdt-accent) !important;
  transform: translateY(-1px);
}

.rfdt-toggle--bottom-right {
  right: 16px;
}

.rfdt-toggle--bottom-left {
  left: 16px;
}

/* Badges & Spinner */
.rfdt-badge {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 18px;
  height: 18px;
  padding: 0 5px;
  border-radius: 999px;
  font-size: 10px;
  font-weight: 700;
  font-family: var(--rfdt-font-mono);
}

.rfdt-badge--error {
  background: var(--rfdt-error-solid);
  color: #ffffff;
}

.rfdt-badge--warn {
  background: var(--rfdt-warn-solid);
  color: #0f172a;
}

.rfdt-badge--neutral {
  background: var(--rfdt-bg-hover);
  color: var(--rfdt-text-muted);
}

.rfdt-badge--accent {
  background: var(--rfdt-accent-bg);
  color: var(--rfdt-accent);
}

@keyframes rfdt-spin {
  to {
    transform: rotate(360deg);
  }
}

.rfdt-spinner {
  display: inline-block;
  width: 13px;
  height: 13px;
  border-radius: 50%;
  border: 2px solid var(--rfdt-border);
  border-top-color: var(--rfdt-accent);
  animation: rfdt-spin 0.7s linear infinite;
  flex-shrink: 0;
}

/* Drawer Shell */
.rfdt-drawer {
  position: fixed;
  z-index: 99998;
  display: flex;
  flex-direction: column;
  background: var(--rfdt-bg);
  color: var(--rfdt-text);
  box-shadow: var(--rfdt-shadow);
  overflow: hidden;
}

.rfdt-drawer--bottom {
  left: 0;
  right: 0;
  bottom: 0;
  border-top: 1px solid var(--rfdt-border);
}

.rfdt-drawer--right {
  top: 0;
  right: 0;
  bottom: 0;
  border-left: 1px solid var(--rfdt-border);
}

.rfdt-resize-handle {
  position: absolute;
  z-index: 2;
  background: transparent;
  transition: background 120ms ease;
}

.rfdt-resize-handle:hover,
.rfdt-resize-handle--active {
  background: var(--rfdt-accent);
}

.rfdt-resize-handle--bottom {
  top: 0;
  left: 0;
  right: 0;
  height: 5px;
  cursor: ns-resize;
}

.rfdt-resize-handle--right {
  top: 0;
  left: 0;
  bottom: 0;
  width: 5px;
  cursor: ew-resize;
}

/* Header & Toolbar */
.rfdt-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 6px 10px;
  background: var(--rfdt-bg-elevated);
  border-bottom: 1px solid var(--rfdt-border);
  flex-wrap: wrap;
  flex-shrink: 0;
}

.rfdt-header-group {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.rfdt-brand {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-weight: 700;
  font-size: 12px;
  color: var(--rfdt-text);
  padding-right: 4px;
}

.rfdt-select {
  height: 26px;
  padding: 0 8px;
  border-radius: 5px;
  border: 1px solid var(--rfdt-border);
  background: var(--rfdt-bg);
  color: var(--rfdt-text);
  font-size: 12px;
  max-width: 220px;
}

.rfdt-btn {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  height: 26px;
  padding: 0 8px;
  border-radius: 5px;
  border: 1px solid var(--rfdt-border) !important;
  background: var(--rfdt-bg) !important;
  color: var(--rfdt-text) !important;
  font-size: 11px;
  font-weight: 500;
  white-space: nowrap;
  transition: background 100ms ease, border-color 100ms ease;
}

.rfdt-btn:hover:not(:disabled) {
  background: var(--rfdt-bg-hover) !important;
}

.rfdt-btn:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.rfdt-btn--active {
  background: var(--rfdt-accent-bg) !important;
  border-color: var(--rfdt-accent) !important;
  color: var(--rfdt-accent) !important;
}

.rfdt-btn--warn {
  background: var(--rfdt-warn-bg) !important;
  border-color: var(--rfdt-warn) !important;
  color: var(--rfdt-warn) !important;
}

.rfdt-btn--danger {
  background: var(--rfdt-error-bg) !important;
  border-color: var(--rfdt-error) !important;
  color: var(--rfdt-error) !important;
}

.rfdt-btn--sm {
  height: 22px;
  padding: 0 6px;
  font-size: 11px;
}

.rfdt-icon-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 26px;
  height: 26px;
  border-radius: 5px;
  border: 1px solid var(--rfdt-border) !important;
  background: var(--rfdt-bg) !important;
  color: var(--rfdt-text-muted) !important;
}

.rfdt-icon-btn:hover {
  background: var(--rfdt-bg-hover) !important;
  color: var(--rfdt-text) !important;
}

/* Tabs */
.rfdt-tabs {
  display: flex;
  align-items: center;
  gap: 2px;
  padding: 0 10px;
  background: var(--rfdt-bg-elevated);
  border-bottom: 1px solid var(--rfdt-border);
  flex-shrink: 0;
  overflow-x: auto;
}

.rfdt-tab {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 7px 10px;
  font-size: 12px;
  font-weight: 500;
  color: var(--rfdt-text-muted) !important;
  border-bottom: 2px solid transparent !important;
  white-space: nowrap;
}

.rfdt-tab:hover {
  color: var(--rfdt-text) !important;
}

.rfdt-tab--active {
  color: var(--rfdt-accent) !important;
  border-bottom-color: var(--rfdt-accent) !important;
  font-weight: 600;
}

/* Main Body */
.rfdt-body {
  flex: 1;
  min-height: 0;
  overflow: hidden;
  display: flex;
  flex-direction: column;
}

.rfdt-panel {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.rfdt-subbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 6px 10px;
  background: var(--rfdt-bg-subtle);
  border-bottom: 1px solid var(--rfdt-border-subtle);
  flex-wrap: wrap;
  flex-shrink: 0;
}

.rfdt-chips {
  display: flex;
  align-items: center;
  gap: 4px;
  flex-wrap: wrap;
}

.rfdt-chip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  height: 22px;
  padding: 0 8px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 500;
  color: var(--rfdt-text-muted) !important;
  border: 1px solid var(--rfdt-border) !important;
  background: var(--rfdt-bg) !important;
}

.rfdt-chip:hover {
  color: var(--rfdt-text) !important;
  background: var(--rfdt-bg-hover) !important;
}

.rfdt-chip--active {
  background: var(--rfdt-accent-bg) !important;
  border-color: var(--rfdt-accent) !important;
  color: var(--rfdt-accent) !important;
}

.rfdt-chip--error.rfdt-chip--active {
  background: var(--rfdt-error-bg) !important;
  border-color: var(--rfdt-error) !important;
  color: var(--rfdt-error) !important;
}

.rfdt-chip--warn.rfdt-chip--active {
  background: var(--rfdt-warn-bg) !important;
  border-color: var(--rfdt-warn) !important;
  color: var(--rfdt-warn) !important;
}

.rfdt-input {
  height: 24px;
  padding: 0 8px;
  border-radius: 5px;
  border: 1px solid var(--rfdt-border);
  background: var(--rfdt-bg);
  color: var(--rfdt-text);
  font-size: 11px;
  min-width: 150px;
}

.rfdt-input::placeholder {
  color: var(--rfdt-text-dim);
}

/* Pills */
.rfdt-pill {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 1px 6px;
  border-radius: 4px;
  font-size: 10px;
  font-weight: 600;
  font-family: var(--rfdt-font-mono);
  background: var(--rfdt-bg-hover);
  color: var(--rfdt-text-muted);
}

.rfdt-pill--on {
  background: var(--rfdt-ok-bg);
  color: var(--rfdt-ok);
}

.rfdt-pill--accent {
  background: var(--rfdt-accent-bg);
  color: var(--rfdt-accent);
}

.rfdt-pill--error {
  background: var(--rfdt-error-bg);
  color: var(--rfdt-error);
}

.rfdt-pill--warn {
  background: var(--rfdt-warn-bg);
  color: var(--rfdt-warn);
}

.rfdt-pill--purple {
  background: var(--rfdt-purple-bg);
  color: var(--rfdt-purple);
}

/* State Panel Split View */
.rfdt-split {
  flex: 1;
  min-height: 0;
  display: grid;
  grid-template-columns: minmax(220px, 1fr) minmax(240px, 1.2fr);
  overflow: hidden;
}

.rfdt-drawer--right .rfdt-split {
  grid-template-columns: 1fr;
  grid-template-rows: 1fr 1fr;
}

.rfdt-pane {
  min-height: 0;
  overflow: auto;
  padding: 10px;
}

.rfdt-pane + .rfdt-pane {
  border-left: 1px solid var(--rfdt-border-subtle);
}

.rfdt-drawer--right .rfdt-pane + .rfdt-pane {
  border-left: none;
  border-top: 1px solid var(--rfdt-border-subtle);
}

.rfdt-section {
  margin-bottom: 12px;
}

.rfdt-section:last-child {
  margin-bottom: 0;
}

.rfdt-section-title {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  font-size: 11px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  color: var(--rfdt-text-muted);
  margin-bottom: 6px;
}

/* Field List */
.rfdt-field-list {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.rfdt-field-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  width: 100%;
  padding: 4px 8px;
  border-radius: 4px;
  text-align: left;
  font-family: var(--rfdt-font-mono);
  font-size: 11px;
  color: var(--rfdt-text) !important;
}

.rfdt-field-row:hover {
  background: var(--rfdt-bg-hover) !important;
}

.rfdt-field-row--selected {
  background: var(--rfdt-accent-bg) !important;
  color: var(--rfdt-accent) !important;
  font-weight: 600;
}

.rfdt-field-dots {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  flex-shrink: 0;
}

.rfdt-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  display: inline-block;
}

.rfdt-dot--error {
  background: var(--rfdt-error-solid);
}

.rfdt-dot--dirty {
  background: var(--rfdt-ok);
}

.rfdt-dot--validating {
  background: var(--rfdt-accent);
}

/* Scrollable Lists & Cards */
.rfdt-scroll {
  flex: 1;
  min-height: 0;
  overflow: auto;
  padding: 8px 10px;
}

.rfdt-card {
  border: 1px solid var(--rfdt-border);
  border-radius: 6px;
  background: var(--rfdt-bg-elevated);
  padding: 8px 10px;
  margin-bottom: 8px;
}

.rfdt-card--error {
  border-left: 3px solid var(--rfdt-error-solid);
}

.rfdt-card--warn {
  border-left: 3px solid var(--rfdt-warn-solid);
}

.rfdt-card-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
  margin-bottom: 4px;
}

.rfdt-card-meta {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.rfdt-link {
  color: var(--rfdt-accent) !important;
  font-family: var(--rfdt-font-mono);
  font-size: 11px;
  text-decoration: underline;
  text-underline-offset: 2px;
  padding: 0;
}

.rfdt-link:hover {
  opacity: 0.85;
}

.rfdt-mono {
  font-family: var(--rfdt-font-mono);
}

.rfdt-muted {
  color: var(--rfdt-text-muted);
}

.rfdt-dim {
  color: var(--rfdt-text-dim);
}

.rfdt-pre {
  margin: 6px 0 0;
  padding: 8px;
  border-radius: 4px;
  background: var(--rfdt-bg);
  border: 1px solid var(--rfdt-border-subtle);
  font-family: var(--rfdt-font-mono);
  font-size: 11px;
  white-space: pre-wrap;
  word-break: break-word;
  overflow-x: auto;
  color: var(--rfdt-text-muted);
}

.rfdt-details {
  margin-top: 6px;
}

.rfdt-details summary {
  cursor: pointer;
  font-size: 11px;
  color: var(--rfdt-text-muted);
  user-select: none;
}

.rfdt-details summary:hover {
  color: var(--rfdt-text);
}

/* Timeline Rows */
.rfdt-timeline-row {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  padding: 6px 8px;
  border-bottom: 1px solid var(--rfdt-border-subtle);
  font-size: 11px;
}

.rfdt-timeline-row:hover {
  background: var(--rfdt-bg-subtle);
}

.rfdt-timeline-seq {
  font-family: var(--rfdt-font-mono);
  color: var(--rfdt-text-dim);
  min-width: 34px;
  flex-shrink: 0;
}

.rfdt-timeline-time {
  font-family: var(--rfdt-font-mono);
  color: var(--rfdt-text-dim);
  min-width: 72px;
  flex-shrink: 0;
}

.rfdt-timeline-main {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.rfdt-timeline-line {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.rfdt-diff {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-family: var(--rfdt-font-mono);
  font-size: 11px;
  max-width: 100%;
  flex-wrap: wrap;
}

.rfdt-diff-old {
  color: var(--rfdt-error);
  background: var(--rfdt-error-bg);
  padding: 0 4px;
  border-radius: 3px;
}

.rfdt-diff-new {
  color: var(--rfdt-ok);
  background: var(--rfdt-ok-bg);
  padding: 0 4px;
  border-radius: 3px;
}

.rfdt-duration-wrap {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.rfdt-duration-track {
  width: 64px;
  height: 6px;
  border-radius: 999px;
  background: var(--rfdt-bg-hover);
  overflow: hidden;
  display: inline-block;
}

.rfdt-duration-bar {
  height: 100%;
  border-radius: 999px;
  background: var(--rfdt-accent);
  display: block;
}

.rfdt-duration-bar--discarded {
  background: var(--rfdt-warn-solid);
}

/* Tables */
.rfdt-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 11px;
}

.rfdt-table th,
.rfdt-table td {
  text-align: left;
  padding: 5px 8px;
  border-bottom: 1px solid var(--rfdt-border-subtle);
}

.rfdt-table th {
  font-weight: 600;
  color: var(--rfdt-text-muted);
  background: var(--rfdt-bg-subtle);
  position: sticky;
  top: 0;
}

.rfdt-wildcard {
  display: inline-block;
  padding: 0 4px;
  margin: 0 1px;
  border-radius: 3px;
  background: var(--rfdt-purple-bg);
  color: var(--rfdt-purple);
  font-weight: 700;
}

/* JSON Tree */
.rfdt-json {
  font-family: var(--rfdt-font-mono);
  font-size: 11px;
  line-height: 1.5;
}

.rfdt-json-node {
  padding-left: 14px;
}

.rfdt-json-root {
  padding-left: 0;
}

.rfdt-json-row {
  display: flex;
  align-items: baseline;
  gap: 4px;
}

.rfdt-json-caret {
  width: 12px;
  height: 14px;
  padding: 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: var(--rfdt-text-dim) !important;
  flex-shrink: 0;
}

.rfdt-json-key {
  color: var(--rfdt-accent);
}

.rfdt-json-key-btn {
  padding: 0;
  color: var(--rfdt-accent) !important;
  font-family: var(--rfdt-font-mono);
  font-size: 11px;
}

.rfdt-json-key-btn:hover {
  text-decoration: underline;
}

.rfdt-json-string {
  color: var(--rfdt-ok);
}

.rfdt-json-number {
  color: var(--rfdt-warn);
}

.rfdt-json-boolean {
  color: var(--rfdt-purple);
}

.rfdt-json-null {
  color: var(--rfdt-text-dim);
  font-style: italic;
}

/* Picker Banner */
.rfdt-picker-banner {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 5px 10px;
  background: var(--rfdt-accent-bg);
  border-bottom: 1px solid var(--rfdt-accent);
  color: var(--rfdt-accent);
  font-size: 11px;
  font-weight: 600;
  flex-shrink: 0;
}

.rfdt-empty {
  padding: 20px 12px;
  text-align: center;
  color: var(--rfdt-text-dim);
  font-size: 12px;
}

.rfdt-error-group {
  margin-bottom: 6px;
}

.rfdt-error-item {
  color: var(--rfdt-error);
  padding: 2px 6px;
  border-radius: 4px;
  background: var(--rfdt-error-bg);
  margin-top: 3px;
  font-size: 11px;
}
`;

export function useInjectDevToolsStyles(): void {
  useEffect(() => {
    if (typeof document === "undefined") {
      return;
    }

    mountedInstances++;

    if (!injectedStyleElement) {
      const existing = document.head.querySelector<HTMLStyleElement>(
        `style[${STYLE_ELEMENT_ATTR}="true"]`,
      );
      if (existing) {
        injectedStyleElement = existing;
      } else {
        const styleEl = document.createElement("style");
        styleEl.setAttribute(STYLE_ELEMENT_ATTR, "true");
        styleEl.textContent = DEVTOOLS_CSS;
        document.head.appendChild(styleEl);
        injectedStyleElement = styleEl;
      }
    }

    return () => {
      mountedInstances = Math.max(0, mountedInstances - 1);
      if (mountedInstances === 0 && injectedStyleElement) {
        injectedStyleElement.remove();
        injectedStyleElement = null;
      }
    };
  }, []);
}
