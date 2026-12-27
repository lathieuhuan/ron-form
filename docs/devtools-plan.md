# Ron Form DevTools & Error System Plan

## Goals

1. **Neatly defined error & diagnostic system** — Replace ad-hoc `console.*` calls and ambiguous silent early returns with typed error codes, structured context, and a clear split between hard invariant throws and recoverable runtime diagnostics.
2. **Zero-cost production footprint** — Keep `lib/core` dependency-free with `sideEffects: false`. Emit dev events lazily so there are zero allocations when DevTools are not attached, and ship DevTools via separate package entrypoints so production bundles tree-shake them completely.
3. **Full-blown, framework-agnostic DevTools + React panel** — Provide a headless DevTools engine (`lib/devtools`) with pluggable adapters (console logger, strict mode, snapshot/timeline collector) plus a self-contained React inspector UI (`lib/devtools/react`) that evolves the demo's `form-supervisor`.

---

## Architecture Overview

```
lib/
├── core/                         # Framework-agnostic engine (no devtools UI/console dependency)
│   ├── errors.ts                 # RonFormError, FormErrorCode, FormDiagnostic types
│   ├── devEvents.ts              # FormDevEvent union & debug snapshot types
│   └── ...                       # Lazy emission via _devBus (createSubject)
├── react/                        # Existing React bindings
└── devtools/                     # Separate entrypoints (tree-shaken from prod)
    ├── index.ts                  # Headless FormDevTools controller, ring buffer, adapters
    ├── FormDevTools.ts           # Multi-form registry, event store, filters, actions
    ├── adapters/
    │   ├── consoleLogger.ts      # Formatted console output for diagnostics & traces
    │   └── strictMode.ts         # Throws RonFormError on error-severity diagnostics
    └── react/
        ├── index.ts              # <RonFormDevTools /> entrypoint
        ├── RonFormDevTools.tsx   # Floating dockable drawer + toggle badge
        └── panels/               # Inspector, Diagnostics, Timeline, Validators & Subs
```

### Package Entrypoints (`package.json` & `vite.lib.config.ts`)

| Entrypoint                 | Target                                  | Dependencies       |
| -------------------------- | --------------------------------------- | ------------------ |
| `ron-form/core`            | `dist/core/index.js`                    | None               |
| `ron-form/react`           | `dist/react/index.js`                   | `react`            |
| `ron-form/devtools`        | `dist/devtools/index.js`                | `ron-form/core`    |
| `ron-form/devtools/react`  | `dist/devtools/react/index.js`          | `react`, devtools  |

### Error vs. Diagnostic Policy

| Category | Mechanism | When to use |
| --- | --- | --- |
| **Internal invariant / unsupported contract** | Throw `RonFormError` immediately | Continuing would silently corrupt state or violate a hard contract (e.g., `FieldIdentityRegistry` desync, malformed `FieldId`, or `:`-prefixed field keys). |
| **Recoverable usage / runtime error** | Emit `FormDiagnostic` (`severity: "error" \| "warn"`) & early-return | Caller passed an unwritable path, non-array field, out-of-bounds index, or unresolvable meta path. Safe no-op in prod; visible in DevTools/console; throwable via `attachStrictMode`. |
| **Expected lifecycle / concurrency event** | Emit `FormDevEvent` trace & early-return | Unchanged meta short-circuit, aborted async validation, removed array item during in-flight validation, fresh field meta lookup. |

---

## Initial Error & Diagnostic Code Catalog

| Code | Severity / Behavior | Emitted / Thrown From | Context Payload |
| --- | --- | --- | --- |
| `INTERNAL_INVARIANT` | **Throw** (`RonFormError`) | `FieldIdentityRegistry` (`move`, `swap`, `remove`, malformed `FieldId` in `toFieldKey`) | `{ operation, fieldId?, arrayId?, details }` |
| `UNSUPPORTED_FIELD_KEY` | **Throw** (`RonFormError`) | `FieldIdentityRegistry.toFieldId` | `{ path, segment }` |
| `SET_VALUE_FAILED` | `error` diagnostic | `FormControl.setFieldValue`, `FieldArrayControl.update` | `{ path, reason: "NULL_ROOT" \| "NON_OBJECT_SEGMENT" \| "WRITE_ERROR", segment?, cause? }` |
| `ARRAY_TARGET_NOT_ARRAY` | `error` diagnostic | `FieldArrayControl.resolvedValue` | `{ path, operation, actualType }` |
| `ARRAY_INDEX_OUT_OF_BOUNDS` | `warn` diagnostic | `FieldArrayControl` (`insert`, `remove`, `move`, `swap`) | `{ path, operation, index, secondIndex?, length }` |
| `META_FIELD_UNRESOLVABLE` | `warn` diagnostic | `FormCore.updateAndNotifyField` (when persisting non-default meta for `fieldId == null`) | `{ path }` |
| `ASYNC_VALIDATOR_THREW` | `warn` diagnostic (already parsed into `FieldError`) | `FormControl._runAsyncValidator` | `{ path, cause, error }` |

---

## Phased Implementation Plan

### Phase 1: Core Error System & Diagnostic Foundation (`lib/core`)

**Goal:** Establish the typed error model, harden true internal invariants, remove raw `console.*` calls from core/utils, and emit structured diagnostics from recoverable failure paths.

**Tasks:**
1. Create `lib/core/errors.ts`:
   - `RonFormError extends Error` with `code`, `context`, and standard `cause`.
   - `FormErrorCode` union and `FormDiagnostic` discriminated union (`code`, `severity`, `message`, `path?`, `context`, `timestamp`).
2. Add a lazy internal event channel (`_devBus = createSubject<FormDevEvent>()`) and helper `_emitDevEvent(factory)` on `FormCore`:
   - Uses `createSubject`'s lazy callback support (`_devBus.next(() => ...)`) so zero objects are constructed when `_devBus.observers.length === 0`.
   - Follow `lib/README.md` visibility rules (`_` prefix for library-internal access).
3. Refactor `set()` in `lib/core/utils/object.ts`:
   - Add an internal `setWithResult()` (or update `set()` with structured result) returning `{ ok: true } | { ok: false; reason: "NULL_ROOT" | "NON_OBJECT_SEGMENT" | "WRITE_ERROR"; segment?: string; cause?: unknown }`.
   - Remove `console.info` / `console.error` from `lib/core/utils/object.ts` and `lib/core/FormControl.ts`.
4. Harden `FieldIdentityRegistry` & `FormCore.getFieldMeta`:
   - Throw `RonFormError("INTERNAL_INVARIANT")` when `move`/`swap`/`remove` is called on an unprepared `arrayId` or out-of-bounds internal indices, or when `toFieldKey` encounters a malformed `:` item segment.
   - Throw `RonFormError("UNSUPPORTED_FIELD_KEY")` in `FieldIdentityRegistry.toFieldId` when any path segment starts with `:`.
   - Ensure `FormCore.getFieldMeta` validates the field path even when `fieldMetaMap.size === 0` so `:`-prefixed keys throw consistently regardless of map state.
5. Wire diagnostics into `FormCore`, `FormControl`, and `FieldArrayControl`:
   - `SET_VALUE_FAILED` in `FormControl.setFieldValue` and `FieldArrayControl.update`.
   - `ARRAY_TARGET_NOT_ARRAY` and `ARRAY_INDEX_OUT_OF_BOUNDS` in `FieldArrayControl`.
   - `META_FIELD_UNRESOLVABLE` in `FormCore.updateAndNotifyField` (separate removed-item `DEFAULT_META` notifications in `setFieldValue` so valid array-shrink notifications don't emit false warnings).
   - `ASYNC_VALIDATOR_THREW` in `FormControl._runAsyncValidator`.
6. Write unit tests in `lib/core/__test__/` covering every error code, invariant throw, and verifying zero emissions/allocations when no observer is attached.

**Deliverable:** Clean, tested error & diagnostic system in `lib/core` with zero `console.*` side effects.

---

### Phase 2: Core Lifecycle Instrumentation & Inspection API (`lib/core`)

**Goal:** Give DevTools full visibility into form state, array identities, subscriptions, and sync/async validation lifecycles without breaking encapsulation.

**Tasks:**
1. Create `lib/core/devEvents.ts` defining the unified `FormDevEvent` discriminated union:
   - `diagnostic` — wraps `FormDiagnostic` from Phase 1.
   - `field:value` — `{ path, oldValue, value, cause, replacedArray }`.
   - `field:meta` — `{ path, fieldId, prevMeta, nextMeta }`.
   - `field:array` — `{ path, operation, args, lengthBefore, lengthAfter }`.
   - `validation:sync` — `{ path, cause, durationMs, errorCount }`.
   - `validation:async:scheduled` — `{ path, fieldId, cause, debounceMs }`.
   - `validation:async:start` — `{ path, fieldId, cause }`.
   - `validation:async:end` — `{ path, fieldId, cause, durationMs, errorCount, discardedReason?: "aborted" | "field-removed" }`.
   - `validation:async:cancelled` — `{ path, fieldId, cause }`.
   - `form:submit` — `{ valid, submitCount, errorFields }`.
   - `form:reset` — `{}`.
   - `field:notify:skipped` — `{ path, reason: "unchanged" }`.
2. Emit these events lazily at the relevant points in `FormCore`, `FormControl`, `FieldControl`, and `FieldArrayControl`.
   - Guard `performance.now()` / timing calls behind `_hasDevObservers()` so timing overhead is also skipped when DevTools are not attached.
3. Add `_getDebugSnapshot()` on `FormControl` (and base helper on `FormCore`):
   - Returns a read-only snapshot of:
     - `values` and `defaultValues`
     - `formMeta`
     - `fields`: array of `{ path, fieldId, value, meta, fieldSubscriberCount, valueSubscriberCount }`
     - `validators`: registered sync & async validator keys (change/blur)
     - `pendingAsync`: active debounced timeouts & running async validations (`path`, `fieldId`, `cause`)
4. Write unit tests verifying event ordering, async cancellation/discard events, accurate snapshot data, and zero regressions in existing tests.

**Deliverable:** Complete, zero-overhead observability API in `lib/core`.

---

### Phase 3: Headless DevTools Engine & Dev Adapters (`lib/devtools`)

**Goal:** Build the framework-agnostic DevTools core, multi-form registry, bounded event store, and standalone dev adapters.

**Tasks:**
1. Create `lib/devtools/FormDevTools.ts` (`createFormDevTools(options?)`):
   - **Multi-form registry:** `register(form, { id?, name? }) => unsubscribe` so an app with multiple forms can inspect all of them from one controller.
   - **Ring buffer:** Stores up to `maxEvents` (default `500`) events per form with monotonic sequence IDs and timestamps; tracks unread `errorCount` and `warnCount` separately.
   - **Diagnostic stack capture:** Synchronously captures `stack?: string` inside the `_devBus` subscriber when a `diagnostic` event arrives (controlled via `captureStack?: boolean`, defaulting to `true`), keeping `lib/core` completely free of stack-capture overhead.
   - **Reactive store:** `getSnapshot()` + `subscribe(listener)` compatible with React's `useSyncExternalStore` (and usable in Vue/Svelte/vanilla JS).
   - **Query & filter helpers:** Filter timeline by event category, severity, field path prefix, or text query.
   - **Controls:** `pause()`, `resume()`, `clear(formId?)`, `exportSnapshot(formId)` (serializable JSON), plus form actions (`reset`, `submit`, `validateField`).
2. Build standalone adapters in `lib/devtools/adapters/`:
   - `attachConsoleLogger(form, options?)`: Pretty-prints diagnostics (`console.error` / `console.warn`) and optional traces (`console.groupCollapsed`) with severity/event filters.
   - `attachStrictMode(form, options?)`: Subscribes to diagnostics and throws `RonFormError` on `severity === "error"` (configurable to also throw on `"warn"` or ignore specific codes).
3. Configure package build & exports:
   - Add `"devtools/index": "lib/devtools/index.ts"` to [vite.lib.config.ts](file:///p:/ron-form/vite.lib.config.ts).
   - Add `"./devtools"` export to [package.json](file:///p:/ron-form/package.json).
4. Write unit tests in `lib/devtools/__test__/` for ring-buffer eviction, multi-form registration/cleanup, filtering, console logger, and strict mode.

**Deliverable:** Usable headless `ron-form/devtools` package (works immediately in tests, Node, and any browser app).

---

### Phase 4: React DevTools Panel UI (`lib/devtools/react`)

**Goal:** Ship a polished, self-contained `<RonFormDevTools />` overlay that works out of the box in any React 18+ app with zero external CSS requirements.

**Tasks:**
1. Create `lib/devtools/react/` and configure `"./devtools/react"` export in `package.json` & `vite.lib.config.ts`.
2. **Styling isolation:** Use a prefixed injected `<style>` tag (`.rfdt-*` classes + defensive `.rfdt-root` reset + CSS custom properties for dark/light theme) — zero dependency on consumer Tailwind/Radix styles, simple DOM/focus ergonomics, and straightforward Vitest/jsdom testing.
3. **Production gating:** Leave gating to consumers (e.g., `import.meta.env.DEV && <RonFormDevTools form={form} />`) so the package stays explicit and tree-shakeable with no auto-noop wrapper.
4. **Shell & Floating Toggle (`RonFormDevTools.tsx`):**
   - Floating toggle button (`bottom-right` / `bottom-left`) showing live **error count badge** (red), **warning count badge** (amber), and **validating spinner**.
   - Resizable/dockable bottom or right drawer with form switcher dropdown, pause/resume, clear, export JSON, and live toggles for **Console Logger** & **Strict Mode**.
5. **Core Inspector Tabs:**
   - **State & Fields:** Interactive collapsible JSON tree for `values` + form meta pills (`dirty`, `touched`, `blurred`, `validating`, `submitCount`) + per-field inspector showing `FieldId`, current value, meta flags, errors grouped by cause, and subscriber counts. Includes click-to-select field picker (replacing demo `FieldSelector`).
   - **Diagnostics:** Dedicated errors & warnings log with severity/code filter chips, field path link (jumps to field in State tab), structured context JSON viewer, and collapsible call-site stack trace (captured by `FormDevTools`).
   - **Timeline:** Chronological stream of all `FormDevEvent`s with category filters (`value`, `array`, `validation`, `submit/reset`, `diagnostic`), inline `oldValue → value` diff, async validation duration bars, and `aborted` / `discarded` badges.
   - **Validators & Subs:** Live table of registered sync/async validators (highlighting `[n]` wildcards), active debounced/in-flight async validations, and subscribed field/value paths with observer counts.
6. Add component tests in `lib/devtools/react/__test__/` covering toggle/badge updates, tab switching, diagnostic filtering, and form switching.

**Deliverable:** Drop-in `<RonFormDevTools form={form} />` React component.

---

### Phase 5: Demo Integration, Docs & Verification

**Goal:** Dogfood the DevTools in the demo app, verify bundle/tree-shaking guarantees, and update project documentation.

**Tasks:**
1. Integrate `<RonFormDevTools />` into the demo app (`src/`) and migrate/retire `src/lib/form-supervisor`.
2. Add a small DevTools playground section (or debug buttons in demo) that can trigger real diagnostics (invalid path write, out-of-bounds array remove, concurrent async validation abort) for manual QA.
3. Run full verification:
   - `pnpm run test`
   - `pnpm run typecheck`
   - `pnpm run check`
   - `pnpm run build` (confirm `dist/core/index.js` contains zero devtools code and `dist/devtools/` builds cleanly with `.d.ts` files).
4. Update [lib/README.md](file:///p:/ron-form/lib/README.md), [lib/PLAN.md](file:///p:/ron-form/lib/PLAN.md), and [.agents/rules/project.md](file:///p:/ron-form/.agents/rules/project.md).

---

## Finalized Design Decisions

1. **Error class name**: `RonFormError` (distinguishes library exceptions from validation error types like `FieldError`).
2. **`:`-prefixed field keys (`UNSUPPORTED_FIELD_KEY`)**: Always throw `RonFormError` in `FieldIdentityRegistry.toFieldId` (with consistent validation in `FormCore.getFieldMeta` even when `fieldMetaMap` is empty).
3. **Stack traces on diagnostics**: Captured synchronously inside `FormDevTools` when receiving a `diagnostic` event (configurable via `captureStack`, default `true`), keeping `lib/core` clean.
4. **React DevTools CSS isolation**: Prefixed injected `<style>` tag (`.rfdt-*` + defensive `.rfdt-root` reset + CSS variables).
5. **Production gating**: Left to consumers (e.g., `import.meta.env.DEV && <RonFormDevTools form={form} />`).
