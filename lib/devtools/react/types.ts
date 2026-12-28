import type {
  AnyInspectableForm,
  ConsoleLoggerOptions,
  FormDevTools,
  FormDevToolsOptions,
  StrictModeOptions,
} from "../types";

export type DevToolsButtonPosition = "bottom-right" | "bottom-left";
export type DevToolsDockPosition = "bottom" | "right";
export type DevToolsTheme = "dark" | "light";
export type DevToolsTab = "state" | "diagnostics" | "timeline" | "validators";

export interface DevToolsFormEntry {
  readonly form: AnyInspectableForm;
  readonly id?: string;
  readonly name?: string;
}

export interface RonFormDevToolsProps {
  /** Single form to inspect (convenience alternative to `forms` or `devtools`) */
  readonly form?: AnyInspectableForm;
  /** Optional ID for the single `form` prop */
  readonly formId?: string;
  /** Optional display name for the single `form` prop */
  readonly formName?: string;
  /** Multiple forms to register into the DevTools panel */
  readonly forms?: readonly DevToolsFormEntry[];
  /** Existing headless FormDevTools instance to connect to */
  readonly devTools?: FormDevTools;
  /** Options used when creating an internal FormDevTools instance */
  readonly devToolsOptions?: FormDevToolsOptions;
  /** Floating toggle button corner (default: "bottom-right") */
  readonly buttonPosition?: DevToolsButtonPosition;
  /** Initial drawer dock position (default: "bottom") */
  readonly defaultDockPos?: DevToolsDockPosition;
  /** Whether the drawer starts open (default: false) */
  readonly defaultOpen?: boolean;
  /** Initial active tab (default: "state") */
  readonly defaultTab?: DevToolsTab;
  /** Color theme (default: "dark") */
  readonly theme?: DevToolsTheme;
  /** Initial drawer size in pixels (height when docked bottom, width when docked right) */
  readonly defaultSize?: number;
  /** Initial state of the live Console Logger toggle (default: false) */
  readonly defaultConsoleLogger?: boolean;
  /** Options forwarded to attachConsoleLogger when enabled */
  readonly consoleLoggerOptions?: Omit<ConsoleLoggerOptions, "formName">;
  /** Initial state of the live Strict Mode toggle (default: false) */
  readonly defaultStrictMode?: boolean;
  /** Options forwarded to attachStrictMode when enabled */
  readonly strictModeOptions?: StrictModeOptions;
}
