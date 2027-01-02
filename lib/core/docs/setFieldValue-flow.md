# `FormControl.setFieldValue` Flow Documentation

This document traces the full lifecycle of [`FormControl.setFieldValue`](../FormControl.ts), which delegates to the internal [`FieldValueSetter`](../FieldValueSetter.ts) class.

---

## 1. Signature & Entry Points

```ts
setFieldValue<TField extends DeepNames<TFormValues>>(
  name: TField,
  value: DeepValue<TFormValues, TField>,
  options: SetFieldValueOptions = {},
): boolean
```

### Options (`SetFieldValueOptions`)

| Option         | Type                       | Default          | Behavior                                                                                                                |
| -------------- | -------------------------- | ---------------- | ----------------------------------------------------------------------------------------------------------------------- |
| `dontTouch`    | `boolean`                  | `false`          | Skips setting `isTouched: true` on updated fields.                                                                      |
| `dontDirty`    | `boolean`                  | `false`          | Skips setting `isDirty: true` on updated fields.                                                                        |
| `dontValidate` | `boolean`                  | `false`          | Skips sync/async `"change"` validation, preserves existing errors, and cancels pending/in-flight `"change"` validation. |
| `cause`        | `"user" \| "programmatic"` | `"programmatic"` | Forwarded to `valueSubjects` payloads and `"field:value"` dev events.                                                   |

### Callers

- **Direct**: `form.setFieldValue(name, value, options)` ([FormControl.ts](../FormControl.ts)) → [`FieldValueSetter.set`](../FieldValueSetter.ts)
- **Via `FieldControl.handleChange`**: delegates with `cause: options?.cause ?? this.defaultChangeCause` ([FieldControl.ts](../FieldControl.ts))
  - `FieldControl` / `useField` default `defaultChangeCause` to `"programmatic"` ([useField.ts](../../react/hooks/useField.ts))
  - `<Field>` from `createFormContext` defaults `defaultChangeCause` to `"user"` ([createFormContext.tsx](../../react/createFormContext.tsx))

> [!NOTE]
> Structural array operations (`insert`, `remove`, `move`, `swap`) use [`FieldArrayControl.update`](../FieldArrayControl.ts) to preserve item identities. Assigning an array via `setFieldValue` (at top-level or nested inside a plain object) performs full identity replacement.

---

## 2. Value Classification & Cloning

Values are classified into three kinds via `getValueKind`:

- **`leaf`**: primitives (`string`, `number`, `boolean`, `undefined`, `null`, `symbol`, `bigint`) and non-plain objects (`Date`, `File`, class instances, functions).
- **`object`**: plain objects (`Object.prototype` or `null` prototype via `isPlainObject`).
- **`array`**: arrays (`Array.isArray`).

[`clone`](../utils/clone.ts) recursively clones **only** arrays and plain objects (handling circular references and preserving `null`-prototype objects), keeping all `leaf` values by reference with zero allocation for leaf inputs.

---

## 3. End-to-End Flow

```mermaid
flowchart TD
    Start["setFieldValue(name, value, options)"] --> Classify["Read oldFieldValue & classify (oldKind, newKind)"]
    Classify --> IsLeaf{"oldKind == leaf && newKind == leaf?"}

    IsLeaf -- "Yes (Fast Path)" --> WriteLeaf["writeValue(name, value)"]
    WriteLeaf --> LeafOk{"ok?"}
    LeafOk -- "No" --> RetFalse1["Return false"]
    LeafOk -- "Yes" --> EmitLeaf["Emit dev event: field:value (replacedArray: false)"]
    EmitLeaf --> ApplyLeaf["applyFieldUpdate(name, oldFieldValue, options)"]
    ApplyLeaf --> SyncLeaf["syncMeta()"]
    SyncLeaf --> SchedLeaf["scheduleAsyncValidation(asyncSpec) if returned"]
    SchedLeaf --> RetTrue1["Return true"]

    IsLeaf -- "No (Branch Path)" --> Snap["clone(value) & clone(oldFieldValue)"]
    Snap --> WriteBranch["writeValue(name, clonedValue)"]
    WriteBranch --> BranchOk{"ok?"}
    BranchOk -- "No" --> RetFalse2["Return false"]
    BranchOk -- "Yes" --> Reconcile["reconcileBranch(name, oldSnapshot, clonedValue)"]
    Reconcile --> EmitBranch["Emit dev event: field:value (replacedArray)"]
    EmitBranch --> ClearTrees["For each removedItemId: clearFieldTreeState()"]
    ClearTrees --> UpdateLoop["For each subField in fieldsToUpdate: applyFieldUpdate()"]
    UpdateLoop --> RemovedLoop["For each removedField in removedArrayFields: notifyRemovedField()"]
    RemovedLoop --> SyncBranch["syncMeta()"]
    SyncBranch --> SchedBranch["For each spec: scheduleAsyncValidation(spec)"]
    SchedBranch --> RetTrue2["Return true"]
```

---

## 4. `FieldValueSetter` Chunk Responsibilities

| Method               | Role                                                                                                                                                                                                                                                                                                              |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `set`                | Classifies `(oldKind, newKind)`, resolves option defaults, and dispatches to `setLeaf` or `setBranch`.                                                                                                                                                                                                            |
| `writeValue`         | Runs [`set`](../utils/object.ts) on `form._values`. On failure, emits `SET_VALUE_FAILED` diagnostic and returns `false`.                                                                                                                                                                                          |
| `setLeaf`            | Fast path when both old and new values are `leaf`: skips cloning, snapshots, path collection, identity work, and subscriber scans.                                                                                                                                                                                |
| `setBranch`          | Orchestrates cloning (scoped only to `oldFieldValue` + `value`, not the entire form), reconciliation, `field:value` emission, subtree cleanup, field updates, removed-item notifications, `syncMeta()`, and async scheduling.                                                                                     |
| `reconcileBranch`    | Recursively diffs `(oldVal, newVal)` via `reconcileNode` / `reconcileArrayNode` to build `{ fieldsToUpdate, removedArrayFields, removedItemIds, replacedArray }`.                                                                                                                                                 |
| `reconcileNode`      | Handles `(object, object)`, `(leaf, object)`, `(object, leaf)`, `(leaf, leaf)`, and delegates array transitions to `reconcileArrayNode`.                                                                                                                                                                          |
| `reconcileArrayNode` | Replaces array identity via `fieldIdRegistry.replace(arrayId, nextLength)`, populates `fieldsToUpdate`, adds removed old paths directly into `removedArrayFields`, and queries `form.subscribedPaths.collectSubtree(...)` ([PathTrie](../utils/PathTrie.ts)) for active subscribed descendants in `O(depth + K)`. |
| `applyFieldUpdate`   | Unified per-field update for both `dontValidate: true` and `dontValidate: false` (cancel/validate, patch meta, `updateAndNotifyFieldMeta`, `valueSubjects.next`, return optional `AsyncValidationSpec`).                                                                                                          |
| `notifyRemovedField` | Notifies subscribers of removed array descendants with `DEFAULT_META` and `{ value: undefined, oldValue, form, cause }`.                                                                                                                                                                                          |

---

## 5. Recursive Semantics by Transition

| Transition                | Metadata & Identity                                                                                                                                                                            | Validation & Notifications                                                                                                                                                                        |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `leaf → leaf`             | Keeps existing `FieldMeta` on `name`.                                                                                                                                                          | Single-field fast path (`applyFieldUpdate` → `syncMeta` → async).                                                                                                                                 |
| `object → object`         | Surviving keys keep existing metadata. Dropped keys also keep existing metadata (optional fields). Nested arrays inside either side recursively follow array rules.                            | Both surviving and dropped keys are added to `fieldsToUpdate`; dropped keys are treated as setting their value to `undefined`.                                                                    |
| `object → leaf`           | All keys (recursively) keep existing metadata; any nested arrays inside `old` are replaced with length `0` and their items cleared.                                                            | `name` updates to the new leaf; dropped keys (recursively) are treated as set to `undefined`; removed nested array items get `DEFAULT_META`.                                                      |
| `leaf → object`           | New keys start from existing/default meta; any nested arrays in `new` initialize fresh item IDs.                                                                                               | `name` and all new nested paths are added to `fieldsToUpdate`.                                                                                                                                    |
| `array → *` / `* → array` | `fieldIdRegistry.replace(arrayId, nextLength)` replaces all old item IDs; `clearFieldTreeState` deletes old item `fieldMetaMap` entries and cancels `"change"` and `"blur"` async validations. | New paths are in `fieldsToUpdate`; old array item paths and subscribed `${arrayPath}.*` paths not in `fieldsToUpdate` are notified with `DEFAULT_META` and `value: undefined` without validation. |

---

## 6. Event & Notification Ordering

For a successful `setFieldValue` call (validation enabled):

1. `_devBus`: `field:value` (with `replacedArray: true` if top-level or any nested array was replaced)
2. `_devBus`: `validation:async:cancelled` (for any removed array items with pending/in-flight `change` or `blur` async validation)
3. Per field in `fieldsToUpdate`:
   - `_devBus`: `validation:sync` (if sync validator exists)
   - `_devBus`: `field:meta` or `field:notify:skipped`
   - `metaSubjects`: updated `FieldMeta` (if changed)
   - `valueSubjects`: `{ value, oldValue, form, cause }`
   - `_devBus`: `validation:async:cancelled` (if sync validation failed and `change` async was pending/in-flight)
4. Per field in `removedArrayFields`:
   - `metaSubjects`: `DEFAULT_META`
   - `valueSubjects`: `{ value, oldValue, form, cause }`
5. `form.meta`: `syncMeta()` recomputes form-level flags
6. `_devBus`: `validation:async:cancelled` → `validation:async:scheduled` for each collected `AsyncValidationSpec`
7. _(After `asyncDebounceMs`)_: `validation:async:start` → `field:meta` → `validation:async:end` (and `form.meta` `isValidating` toggle)
