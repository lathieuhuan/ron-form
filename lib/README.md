# Ron Form

A TypeScript-first form state library with a framework-agnostic core and framework integration layers. Values, validation, and field metadata live in plain classes with a subscription model — hooks, utils, and components are adapters on top.

## Architecture

```
lib/
├── core/                      # Framework-agnostic form engine (TypeScript only)
│   ├── FormCore               — values, field state, subscriptions
│   ├── FormControl            — validation, submit, reset, value change subscriptions; extends FormCore
│   ├── FieldControl           — per-field APIs (change/blur handlers...)
│   ├── FieldArrayControl      — per-field APIs for array fields (insert, remove, move, swap)
│   ├── FieldIdentityRegistry  — tracks stable array item identities for metadata & async validation
│   ├── FormMetaControl        — form-level meta with subscriptions; acts as a support for FormCore
│   ├── RunningValidatorMap    — tracks running async validation; acts as a support for FormCore
│   └── types/                 — interfaces for APIs, states, deep/wildcard names, validation...
└── react/                     # React bindings
    ├── createContexts()       — typed Form, Field, FormMeta, hooks
    ├── fieldArray()           — creates a FieldArrayControl adapter for an array field
    └── hooks/                 — useForm, useField, useFieldValue, useFieldArrayValue
```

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

## API Visibility Conventions

Because TypeScript has no package-private (`internal`) modifier, visibility across `lib/` follows three tiers:

| Tier             | Convention                      | Audience                                               |
| ---------------- | ------------------------------- | ------------------------------------------------------ |
| Public           | No prefix, typed via `*Api`     | External consumers (`FormApi`, `FieldArrayApi`, hooks) |
| Library-internal | `_` prefix + `/** @internal */` | Sibling controls & adapters inside `lib/`              |
| Class-private    | `private` keyword               | Only the declaring class                               |

**Guidelines:**

- **Public surface**: Expose public interfaces (e.g., `FormApi<TFormValues>`) at adapter boundaries rather than concrete control classes where possible, and keep control classes aligned with their interfaces (`implements FormApi<TFormValues>`).
- **Library-internal (`_` + `@internal`)**: Use `_`-prefixed members for methods/properties shared across sibling classes (`FormCore`, `FormControl`, `FieldControl`, `FieldArrayControl`). Annotate them with `/** @internal */` so TypeScript strips them from emitted `dist/**/*.d.ts` declarations when `stripInternal: true` is enabled in `tsconfig.lib.json`.
- **Encapsulate invariants**: Prefer calling a control's internal `_` helper methods rather than directly mutating another control's raw internal maps or state.
- **Class-private (`private`)**: Use `private` for state and helpers that no other class in `lib/` needs to access.
