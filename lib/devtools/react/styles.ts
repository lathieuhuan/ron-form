export const DEVTOOLS_CSS = `
.rfdt-root,
.rfdt-root *,
.rfdt-root *::before,
.rfdt-root *::after {
  box-sizing: border-box;
  transition: color, border-color 150ms ease-in-out, background-color 300ms ease-in-out;
}

.rfdt-root {
  --rfdt-bg: #010b14;
  --rfdt-bg-elevated: #011321;
  --rfdt-bg-subtle: #011627;
  --rfdt-bg-hover: #032845;
  --rfdt-border: #334155;
  --rfdt-border-subtle: #1e293b;
  --rfdt-text: #f1f5f9;
  --rfdt-text-muted: #b3c3d8;
  --rfdt-text-dim: #64748b;
  --rfdt-primary: #c084fc;
  --rfdt-primary-bg: color-mix(in oklab, #a855f7 20%, transparent);
  --rfdt-secondary: #fb749b;
  --rfdt-secondary-bg: color-mix(in oklab, #fb749b 20%, transparent);
  --rfdt-accent: #41ab9e;
  --rfdt-accent-bg: color-mix(in oklab, #41ab9e 15%, transparent);
  /* yellow: #ffbf00 */
  --rfdt-info: #498ddb;
  --rfdt-info-solid: #498ddb;
  --rfdt-info-bg: color-mix(in oklab, #498ddb 15%, transparent);
  --rfdt-error: #e4483a;
  --rfdt-error-solid: #b00f16;
  --rfdt-error-bg: color-mix(in oklab, #e4483a 15%, transparent);
  --rfdt-warn: #ff8000;
  --rfdt-warn-solid: #ff8000;
  --rfdt-warn-bg: color-mix(in oklab, #ff8000 15%, transparent);
  --rfdt-ok: #30d65c;
  --rfdt-ok-bg: color-mix(in oklab, #30d65c 15%, transparent);
  --rfdt-shadow: 0 12px 32px color-mix(in oklab, #020617 55%, transparent);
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
  --rfdt-bg-elevated: #ebebeb;
  --rfdt-bg-subtle: #f5f5f5;
  --rfdt-bg-hover: #e0e0e0;
  --rfdt-border: #cbd5e1;
  --rfdt-border-subtle: #e2e8f0;
  --rfdt-text: #0f172a;
  --rfdt-text-muted: #475569;
  --rfdt-text-dim: #64748b;
  --rfdt-primary: #7b1fcb;
  --rfdt-primary-bg: color-mix(in oklab, #7b1fcb 15%, transparent);
  --rfdt-secondary: #9d174d;
  --rfdt-secondary-bg: color-mix(in oklab, #9d174d 20%, transparent);
  --rfdt-accent: #008579;
  --rfdt-accent-bg: color-mix(in oklab, #008579 15%, transparent);
  --rfdt-info: #005aa2;
  --rfdt-info-solid: #005aa2;
  --rfdt-info-bg: color-mix(in oklab, #005aa2 15%, transparent);
  --rfdt-error: #b00f16;
  --rfdt-error-solid: #b00f16;
  --rfdt-error-bg: color-mix(in oklab, #b00f16 15%, transparent);
  --rfdt-warn: #c55100;
  --rfdt-warn-solid: #c55100;
  --rfdt-warn-bg: color-mix(in oklab, #c55100 18%, transparent);
  --rfdt-ok: #006800;
  --rfdt-ok-bg: color-mix(in oklab, #006800 15%, transparent);
  --rfdt-shadow: 0 12px 32px color-mix(in oklab, #0f172a 18%, transparent);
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
  outline: 2px solid var(--rfdt-primary);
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
  border-color: var(--rfdt-primary) !important;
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

.rfdt-badge--primary {
  background: var(--rfdt-primary-bg);
  color: var(--rfdt-primary);
}

.rfdt-badge--secondary {
  background: var(--rfdt-secondary-bg);
  color: var(--rfdt-secondary);
}

.rfdt-badge--accent {
  background: var(--rfdt-accent-bg);
  color: var(--rfdt-accent);
}
  
.rfdt-badge--neutral {
  background: var(--rfdt-bg-hover);
  color: var(--rfdt-text-muted);
}

.rfdt-badge--info {
  background: var(--rfdt-info-solid);
  color: #000000;
}

.rfdt-badge--error {
  background: var(--rfdt-error-solid);
  color: #ffffff;
}

.rfdt-badge--warn {
  background: var(--rfdt-warn-solid);
  color: #0f172a;
}

@keyframes rfdt-spin {
  to {
    transform: rotate(360deg);
  }
}

.rfdt-spinner {
  display: inline-block;
  width: 1em;
  height: 1em;
  border-radius: 50%;
  border: 2px solid var(--rfdt-border);
  border-top-color: var(--rfdt-primary);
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
  background: var(--rfdt-primary);
}

.rfdt-resize-handle--bottom {
  top: 0;
  left: 0;
  right: 0;
  height: 3px;
  cursor: ns-resize;
}

.rfdt-resize-handle--right {
  top: 0;
  left: 0;
  bottom: 0;
  width: 3px;
  cursor: ew-resize;
}

/* Header & Toolbar */
.rfdt-header {
  display: flex;
  align-items: start;
  justify-content: space-between;
  gap: 8px;
  padding: 6px 10px;
  background: var(--rfdt-bg-elevated);
  border-bottom: 1px solid var(--rfdt-border);
  flex-shrink: 0;
}

.rfdt-header-group {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.rfdt-header-quick-actions {
  display: flex;
  align-items: center;
  gap: 6px;
}

.rfdt-header-actions {
  margin-left: auto;
  flex-shrink: 0;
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
  background: var(--rfdt-primary-bg) !important;
  border-color: var(--rfdt-primary) !important;
  color: var(--rfdt-primary) !important;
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

/* Header Dropdown Menu */
.rfdt-menu {
  position: relative;
  display: inline-flex;
  align-items: center;
}

.rfdt-menu-trigger {
  position: relative;
}

.rfdt-menu-trigger:hover,
.rfdt-menu-trigger[aria-expanded="true"] {
  background: var(--rfdt-bg-hover) !important;
}

.rfdt-menu-trigger[data-active="true"] {
  color: var(--rfdt-primary) !important;
  border-color: currentColor !important;
}

.rfdt-menu-trigger[data-active="true"]:hover,
.rfdt-menu-trigger[data-active="true"][aria-expanded="true"] {
  background-color: color-mix(in oklab, currentColor 15%, transparent) !important;
}

.rfdt-menu-dropdown {
  position: absolute;
  top: calc(100% + 4px);
  right: 0;
  z-index: 20;
  min-width: 170px;
  padding: 4px;
  border-radius: 6px;
  border: 1px solid var(--rfdt-border);
  background: var(--rfdt-bg-elevated);
  box-shadow: var(--rfdt-shadow);
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.rfdt-menu-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  width: 100%;
  padding: 6px 8px;
  border-radius: 4px;
  font-size: 11px;
  font-weight: 500;
  color: var(--rfdt-text) !important;
  background: transparent !important;
  border: 1px solid transparent !important;
  text-align: left;
  white-space: nowrap;
  transition: background 100ms ease, color 100ms ease;
}

.rfdt-menu-item:hover {
  background: var(--rfdt-bg-hover) !important;
}

.rfdt-menu-item[aria-checked]::after {
  content: "OFF";
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 1px 5px;
  border-radius: 4px;
  font-family: var(--rfdt-font-mono);
  font-size: 10px;
  font-weight: 600;
  background: var(--rfdt-info-bg);
  color: var(--rfdt-info);
  flex-shrink: 0;
}

.rfdt-menu-item[aria-checked="true"] {
  color: var(--rfdt-primary) !important;
}

.rfdt-menu-item[aria-checked="true"]::after {
  content: "ON";
  background: var(--rfdt-primary-bg);
  color: var(--rfdt-primary);
}

.rfdt-menu-item-icon {
  display: inline-flex;
  align-items: center;
  color: var(--rfdt-text-muted);
  flex-shrink: 0;
}

.rfdt-menu-item:hover .rfdt-menu-item-icon {
  color: var(--rfdt-text);
}

.rfdt-menu-divider {
  height: 1px;
  margin: 2px 0;
  background: var(--rfdt-border-subtle);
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
  color: var(--rfdt-primary) !important;
  border-bottom-color: var(--rfdt-primary) !important;
  font-weight: 600;
}

.rfdt-tab--active:hover {
  color: color-mix(in oklab, var(--rfdt-primary) 90%, transparent) !important;
  border-bottom-color: currentColor !important;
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
  opacity: 0.9;
}

.rfdt-chip--active {
  background: var(--rfdt-primary-bg) !important;
  color: var(--rfdt-primary) !important;
}

rfdt-chip--active.rfdt-chip--info. {
  background: var(--rfdt-info-bg) !important;
  color: var(--rfdt-info) !important;
}

.rfdt-chip--active.rfdt-chip--error {
  background: var(--rfdt-error-bg) !important;
  color: var(--rfdt-error) !important;
}

.rfdt-chip--active.rfdt-chip--warn {
  background: var(--rfdt-warn-bg) !important;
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
  font-size: 11px;
  font-weight: 600;
  font-family: var(--rfdt-font-mono);
  background: var(--rfdt-info-bg);
  color: var(--rfdt-info);
}

.rfdt-pill--on {
  background: var(--rfdt-ok-bg);
  color: var(--rfdt-ok);
}

.rfdt-pill--primary {
  background: var(--rfdt-primary-bg);
  color: var(--rfdt-primary);
}

.rfdt-pill--secondary {
  background: var(--rfdt-secondary-bg);
  color: var(--rfdt-secondary);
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
  grid-template-rows: 40% 60%;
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
  background: var(--rfdt-primary-bg) !important;
  color: var(--rfdt-primary) !important;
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

.rfdt-dot--info {
  background: var(--rfdt-info-solid);
}

.rfdt-dot--error {
  background: var(--rfdt-error-solid);
}

.rfdt-dot--dirty {
  background: var(--rfdt-ok);
}

.rfdt-dot--validating {
  background: var(--rfdt-primary);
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
  color: var(--rfdt-primary) !important;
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
  background: var(--rfdt-primary);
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
  background: var(--rfdt-accent-bg);
  color: var(--rfdt-accent);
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
  color: var(--rfdt-primary);
}

.rfdt-json-key-btn {
  padding: 0;
  color: var(--rfdt-primary) !important;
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
  color: var(--rfdt-accent);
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
  background: var(--rfdt-primary-bg);
  border-bottom: 1px solid var(--rfdt-primary);
  color: var(--rfdt-primary);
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
