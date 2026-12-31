# Ron Form

A TypeScript-first form state library with a framework-agnostic core and framework integration layers. Values, validation, and field metadata live in plain classes with a subscription model — hooks, utils, and components are adapters on top.

## Architecture

```
lib/
├── core/                      # Framework-agnostic form engine (TypeScript only, zero dependencies)
│   ├── FormCore               — values, field state, subscriptions, lazy _devBus channel
│   ├── FormControl            — validation, submit, reset, value subscriptions, _getDebugSnapshot; extends FormCore
│   ├── FieldControl           — per-field APIs (change/blur handlers...)
│   ├── FieldArrayControl      — per-field APIs for array fields (insert, remove, move, swap, getItemId, getItemIds)
│   ├── FieldIdentityRegistry  — tracks stable array item identities for metadata & async validation
│   ├── FormMetaControl        — form-level meta with subscriptions; acts as a support for FormCore
│   ├── RunningValidatorMap    — tracks running async validation; acts as a support for FormCore
│   ├── RonFormError           — typed library exception with code, context, and cause
│   └── types/                 — interfaces for APIs, states, deep/wildcard names, validation, errors, dev events
├── react/                     # React bindings
│   ├── createFormContext()       — optional context shortcut for isolated, strongly typed forms (Form, Field, FormMeta, useFormInstance)
│   └── hooks/                 — standalone form-accepting hooks: useForm, useField, useFieldArray, useFieldMeta, useFieldValue, useFormMeta
└── devtools/                  # Optional DevTools (separate entrypoints, tree-shaken from prod)
    ├── FormDevTools           — createFormDevTools() multi-form registry, ring buffer, filters, snapshots, actions
    ├── adapters/              — attachConsoleLogger(), attachStrictMode()
    └── react/                 — <RonFormDevTools /> dockable inspector UI (State, Diagnostics, Timeline, Validators)
```

## Package Entrypoints

The library ships with `"sideEffects": false` and separate entrypoints so DevTools can be excluded completely from production bundles:

| Entrypoint                | Target                         | Dependencies      |
| ------------------------- | ------------------------------ | ----------------- |
| `ron-form/core`           | `dist/core/index.js`           | None              |
| `ron-form/react`          | `dist/react/index.js`          | `react`           |
| `ron-form/devtools`       | `dist/devtools/index.js`       | `ron-form/core`   |
| `ron-form/devtools/react` | `dist/devtools/react/index.js` | `react`, devtools |

## Field Arrays & Subscriptions

- Access array operations via `form.getFieldArray(name, options?)` (uncached `FieldArrayControl`) or `useFieldArray({ form, name })` in React.
- `getItemId(index, defaultId?)` and `getItemIds()` expose stable `:<id>` item IDs backed by `FieldIdentityRegistry` for React `key`s and memoized list props (`getItemIds()` returns a stable frozen `readonly string[]` reference until the array structurally changes).
- **`useFieldValue({ form, name })` on an array field** re-renders only on structural array changes (`insert`, `remove`, `move`, `swap`, whole-array/ancestor `setFieldValue`, and `reset`) — **not** on individual item or nested item-field updates (e.g. `items.0` or `items.0.name`) and not on array meta-only updates. Pair `useFieldValue` with `form.getFieldArray(name)` when rendering list containers that shouldn't re-render on item edits or array meta changes.

## Validation

**Causes:** `change` and `blur`, each with sync and async variants. Array item validators use `[n]` wildcard paths (e.g., `items.[n].name`).

**Validator API:**

```ts
type RawError = string | { message: string };

type ValidationResult = RawError | RawError[] | null | undefined;

type Validator = (value, form) => ValidationResult;
```

**Error model:**

- Errors are stored in `FieldMeta.errors` per cause: `change`, `blur`, `changeAsync`, `blurAsync`.
- Normalized to `FieldError<TKey>[]` with `path`, `type`, `message`, `meta`.
- Thrown async errors are caught and parsed via `parseRawError`.

```ts
interface FieldError<TKey> {
  path: TKey;
  type: ErrorCauseType;
  message: string;
  meta: ErrorMeta;
}
```

**Async behavior:**

- Debounced (default **300 ms**, configurable via `asyncDebounceMs`).
- In-flight validators cancelled via `AbortController` on re-validation.
- `RunningValidatorMap` tracks concurrent async runs; drives `isValidating` at field and form level.
- Async validation skipped when sync validation already returned errors.

**Manual validation:**

- `validateSync(field, cause, options?)` — options: `shouldBlur`, `shouldTouch`, `shouldDirty`.
- `validateAsync(field, cause)` — immediate async run (cancels pending debounce).

## Error & Diagnostic System

Core runtime issues are split into three tiers:

| Category                                  | Mechanism                                                                          | Codes / Examples                                                                                                                         |
| ----------------------------------------- | ---------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| **Hard invariant / unsupported contract** | Throws `RonFormError` immediately                                                  | `INTERNAL_INVARIANT` (identity registry desync / malformed `FieldId`), `UNSUPPORTED_FIELD_KEY` (`:`-prefixed field segment)              |
| **Recoverable usage / runtime error**     | Emits `FormDiagnostic` (`"error" \| "warn"`) on `_devBus` and safely early-returns | `SET_VALUE_FAILED`, `ARRAY_TARGET_NOT_ARRAY`, `ARRAY_INDEX_OUT_OF_BOUNDS`, `META_FIELD_UNRESOLVABLE`, `ASYNC_VALIDATOR_THREW`            |
| **Lifecycle / concurrency trace**         | Emits `FormDevEvent` lazily on `_devBus`                                           | `field:value`, `field:meta`, `field:array`, `validation:sync`, `validation:async:*`, `form:submit`, `form:reset`, `field:notify:skipped` |

Dev events use lazy factories (`_devBus.next(() => ...)`) and guard timing calls behind `_hasDevObservers()`, incurring zero allocations when no DevTools or adapters are attached.

## DevTools

**React Inspector Panel (`ron-form/devtools/react`):**

`<RonFormDevTools />` is self-contained (prefixed `.rfdt-*` injected styles, dark/light themes, dockable bottom/right drawer) and leaves production gating to consumers so bundlers tree-shake it cleanly:

```tsx
import { RonFormDevTools } from "ron-form/devtools/react";

export function App() {
  return (
    <>
      <ProfileForm form={form} />
      {import.meta.env.DEV && <RonFormDevTools form={form} formName="Profile Form" />}
    </>
  );
}
```

For multi-form apps, create a shared controller with `createFormDevTools()` from `ron-form/devtools`, register forms via `devtools.register(form, { id, name })`, and pass `<RonFormDevTools devtools={devtools} />`. Add `data-rf-field={fieldName}` (or native `name`) on field containers/inputs to enable the click-to-select field picker.

**Headless Engine & Adapters (`ron-form/devtools`):**

- `createFormDevTools(options?)` — multi-form registry, bounded ring buffer (`maxEvents`, default `500`), diagnostic stack capture (`captureStack`, default `true`), `useSyncExternalStore`-compatible store, event filters, JSON snapshot export, and form actions (`reset`, `submit`, `validateField`).
- `attachConsoleLogger(form, options?)` — formatted console output for diagnostics and optional lifecycle traces.
- `attachStrictMode(form, options?)` — throws `RonFormError` on `error`-severity diagnostics (configurable to also throw on `"warn"` or ignore specific codes).

## API Visibility Conventions

Because TypeScript has no package-private (`internal`) modifier, visibility across `lib/` follows three tiers:

| Tier             | Convention                  | Audience                                               |
| ---------------- | --------------------------- | ------------------------------------------------------ |
| Public           | No prefix, typed via `*Api` | External consumers (`FormApi`, `FieldArrayApi`, hooks) |
| Library-internal | `_` prefix                  | Sibling controls & adapters inside `lib/`              |
| Class-private    | `private` keyword           | Only the declaring class                               |

**Guidelines:**

- **Public surface**: Expose public interfaces (e.g., `FormApi<TFormValues>`) at adapter boundaries rather than concrete control classes where possible, and keep control classes aligned with their interfaces (`implements FormApi<TFormValues>`).
- **Library-internal (`_`)**: Use `_`-prefixed members for methods/properties shared across sibling classes (`FormCore`, `FormControl`, `FieldControl`, `FieldArrayControl`).
- **Encapsulate invariants**: Prefer calling a control's internal `_` helper methods rather than directly mutating another control's raw internal maps or state.
- **Class-private (`private`)**: Use `private` for state and helpers that no other class in `lib/` needs to access.
