import { RonFormError } from "@lib/core";
import { fieldArray, useFieldArrayValue, useForm as useRawForm } from "@lib/react";
import { Button } from "@src/components/Button";
import { Divider } from "@src/components/Divider";
import { FormField } from "@src/components/form";
import { Input } from "@src/components/Input";
import { useRegisterDevToolsForm } from "@src/lib/devtools";
import { renderInputField } from "@src/utils/form.utils";
import { TrashIcon } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Field, Form, playgroundFormOptions, secondaryNotesFormOptions, useForm } from "./context";

type ActionStatus =
  | { kind: "info"; title: string; detail: string }
  | { kind: "error"; title: string; code: string; detail: string };

function SecondaryFormRegistration() {
  const secondaryForm = useRawForm(secondaryNotesFormOptions);
  useRegisterDevToolsForm(secondaryForm, {
    id: "playground-secondary",
    name: "Secondary Notes Form",
  });

  return (
    <div className="rounded-md border border-border/50 bg-black/20 p-3 space-y-2">
      <div className="flex items-center justify-between">
        <span className="font-medium text-xs uppercase tracking-wide text-muted">
          Secondary Form Registered
        </span>
        <Button
          size="sm"
          variant="outline"
          onClick={() =>
            secondaryForm.setFieldValue("note", `Updated at ${new Date().toLocaleTimeString()}`)
          }
        >
          Update Note
        </Button>
      </div>
      <p className="text-xs text-muted">
        Use the form dropdown in the DevTools header to switch between{" "}
        <code>DevTools Playground</code> and <code>Secondary Notes Form</code>.
      </p>
    </div>
  );
}

export function DevToolsPlayground() {
  const form = useForm(playgroundFormOptions);
  useRegisterDevToolsForm(form, {
    id: "devtools-playground",
    name: "DevTools Playground",
  });

  const [showSecondaryForm, setShowSecondaryForm] = useState(false);
  const [status, setStatus] = useState<ActionStatus | null>(null);
  const nextIdRef = useRef(3);
  const timersRef = useRef<ReturnType<typeof setTimeout>[]>([]);

  useEffect(() => {
    return () => {
      for (const timer of timersRef.current) {
        clearTimeout(timer);
      }
      timersRef.current = [];
    };
  }, []);

  const schedule = (fn: () => void, ms: number) => {
    const timer = setTimeout(() => {
      timersRef.current = timersRef.current.filter((t) => t !== timer);
      fn();
    }, ms);
    timersRef.current.push(timer);
  };

  const items = useFieldArrayValue({ form, name: "items" });
  const itemsApi = useMemo(() => fieldArray({ form, name: "items" }), [form]);

  const runAction = (title: string, detail: string, fn: () => void) => {
    try {
      fn();
      setStatus({ kind: "info", title, detail });
    } catch (err) {
      if (err instanceof RonFormError) {
        setStatus({
          kind: "error",
          title: `${title} threw RonFormError`,
          code: err.code,
          detail: `${err.message}${err.context ? ` — ${JSON.stringify(err.context)}` : ""}`,
        });
      } else {
        setStatus({
          kind: "error",
          title: `${title} threw`,
          code: "UNKNOWN",
          detail: err instanceof Error ? err.message : String(err),
        });
      }
    }
  };

  const handleInvalidPathWrite = () => {
    runAction(
      "SET_VALUE_FAILED",
      'Attempted to write "username.nested" through primitive string segment "username". Check Diagnostics tab (or enable Strict Mode to throw).',
      () => {
        (form.setFieldValue as (path: string, value: unknown) => void)(
          "username.nested",
          "invalid-nested-write",
        );
      },
    );
  };

  const handleArrayTargetNotArray = () => {
    runAction(
      "ARRAY_TARGET_NOT_ARRAY",
      'Called fieldArray("username").insert(...) where "username" is a string, not an array.',
      () => {
        const wrongArrayApi = fieldArray({
          form: form as never,
          name: "username" as never,
        });
        wrongArrayApi.insert("oops" as never);
      },
    );
  };

  const handleOutOfBoundsRemove = () => {
    runAction(
      "ARRAY_INDEX_OUT_OF_BOUNDS",
      "Called items.remove(99) on an out-of-bounds index. Check Diagnostics tab.",
      () => {
        itemsApi.remove(99);
      },
    );
  };

  const handleMetaFieldUnresolvable = () => {
    runAction(
      "META_FIELD_UNRESOLVABLE",
      'Called setFieldMeta("items.99.title", ...) for a non-existent array index.',
      () => {
        form.setFieldMeta("items.99.title", (meta) => ({ ...meta, isTouched: true }));
      },
    );
  };

  const handleAsyncValidatorThrow = () => {
    runAction(
      "ASYNC_VALIDATOR_THREW",
      'Triggered blur async validation on "unstableField" which throws after 250ms.',
      () => {
        void form.validateAsync("unstableField", "blur");
      },
    );
  };

  const handleConcurrentAsyncAbort = () => {
    runAction(
      "Concurrent Async Validation Abort",
      'Started blur async validation on "username", then re-triggered 120ms later to abort the first run. Inspect Timeline tab.',
      () => {
        void form.validateAsync("username", "blur");
        schedule(() => {
          void form.validateAsync("username", "blur");
        }, 120);
      },
    );
  };

  const handleRemoveDuringAsync = () => {
    runAction(
      "Array Item Removed Mid-Validation",
      'Ensured item 0 exists, started async validation on "items.0.title", then removed index 0 after 120ms to emit discardedReason="field-removed".',
      () => {
        if (form.getFieldValue("items").length === 0) {
          itemsApi.insert({ id: `item-${nextIdRef.current++}`, title: "Temporary item" });
        }
        void form.validateAsync("items.0.title", "blur");
        schedule(() => {
          itemsApi.remove(0);
        }, 120);
      },
    );
  };

  const handleUnchangedMetaShortCircuit = () => {
    runAction(
      "Unchanged Meta Short-Circuit",
      'Called setFieldMeta("username", (m) => m) returning the same reference to emit field:notify:skipped.',
      () => {
        form.setFieldMeta("username", (meta) => meta);
      },
    );
  };

  const handleUnsupportedFieldKey = () => {
    runAction(
      "UNSUPPORTED_FIELD_KEY (Hard Throw)",
      'Called getFieldMeta(":reserved") which always throws RonFormError.',
      () => {
        (form.getFieldMeta as (path: string) => unknown)(":reserved");
      },
    );
  };

  return (
    <Form form={form}>
      <div className="h-screen p-4 overflow-y-auto">
        <div className="w-116 space-y-4 pb-8">
          <div>
            <h1 className="text-2xl font-bold">DevTools Playground</h1>
            <p className="text-xs text-muted mt-1">
              Trigger real diagnostics, async cancellations, and invariant errors to test{" "}
              <code>&lt;RonFormDevTools /&gt;</code>, Console Logger, and Strict Mode.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <Field name="username">
              {renderInputField(({ fieldProps, inputProps }) => (
                <FormField label="Username (async 700ms)" {...fieldProps}>
                  <Input {...inputProps} />
                </FormField>
              ))}
            </Field>

            <Field name="unstableField">
              {renderInputField(({ fieldProps, inputProps }) => (
                <FormField label="Unstable Field (throws async)" {...fieldProps}>
                  <Input {...inputProps} />
                </FormField>
              ))}
            </Field>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-semibold">Items ({items.length})</span>
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    itemsApi.insert({
                      id: `item-${nextIdRef.current++}`,
                      title: `Item ${nextIdRef.current - 1}`,
                    })
                  }
                >
                  Add Item
                </Button>
                <Button size="sm" variant="outline" onClick={() => form.reset()}>
                  Reset
                </Button>
                <Button size="sm" onClick={() => form.handleSubmit()}>
                  Submit
                </Button>
              </div>
            </div>

            <div className="space-y-2">
              {items.map((item, index) => (
                <div key={item.id} className="flex items-end gap-2 rounded-md bg-black/15 p-2.5">
                  <div className="grow">
                    <Field name={`items.${index}.title`}>
                      {renderInputField(({ fieldProps, inputProps }) => (
                        <FormField label={`Item #${index} Title`} {...fieldProps}>
                          <Input {...inputProps} />
                        </FormField>
                      ))}
                    </Field>
                  </div>
                  <Button variant="destructive" size="icon" onClick={() => itemsApi.remove(index)}>
                    <TrashIcon />
                  </Button>
                </div>
              ))}
            </div>
          </div>

          <Divider />

          <div className="space-y-2">
            <p className="font-bold">Diagnostic Triggers</p>
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <span className="text-destructive font-mono text-xs">[error]</span> Invalid path
                  write (<code>SET_VALUE_FAILED</code>)
                </div>
                <Button size="sm" variant="outline" onClick={handleInvalidPathWrite}>
                  Trigger
                </Button>
              </div>

              <div className="flex items-center justify-between gap-2">
                <div>
                  <span className="text-destructive font-mono text-xs">[error]</span> Non-array
                  target (<code>ARRAY_TARGET_NOT_ARRAY</code>)
                </div>
                <Button size="sm" variant="outline" onClick={handleArrayTargetNotArray}>
                  Trigger
                </Button>
              </div>

              <div className="flex items-center justify-between gap-2">
                <div>
                  <span className="text-amber-400 font-mono text-xs">[warn]</span> Out-of-bounds
                  remove (<code>ARRAY_INDEX_OUT_OF_BOUNDS</code>)
                </div>
                <Button size="sm" variant="outline" onClick={handleOutOfBoundsRemove}>
                  Trigger
                </Button>
              </div>

              <div className="flex items-center justify-between gap-2">
                <div>
                  <span className="text-amber-400 font-mono text-xs">[warn]</span> Unresolvable meta
                  path (<code>META_FIELD_UNRESOLVABLE</code>)
                </div>
                <Button size="sm" variant="outline" onClick={handleMetaFieldUnresolvable}>
                  Trigger
                </Button>
              </div>

              <div className="flex items-center justify-between gap-2">
                <div>
                  <span className="text-amber-400 font-mono text-xs">[warn]</span> Async validator
                  throws (<code>ASYNC_VALIDATOR_THREW</code>)
                </div>
                <Button size="sm" variant="outline" onClick={handleAsyncValidatorThrow}>
                  Trigger
                </Button>
              </div>
            </div>
          </div>

          <Divider />

          <div className="space-y-2">
            <p className="font-bold">Lifecycle &amp; Invariant Triggers</p>
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span>Concurrent async validation abort</span>
                <Button size="sm" variant="outline" onClick={handleConcurrentAsyncAbort}>
                  Run
                </Button>
              </div>

              <div className="flex items-center justify-between gap-2">
                <span>Remove array item during async validation</span>
                <Button size="sm" variant="outline" onClick={handleRemoveDuringAsync}>
                  Run
                </Button>
              </div>

              <div className="flex items-center justify-between gap-2">
                <span>Unchanged meta short-circuit</span>
                <Button size="sm" variant="outline" onClick={handleUnchangedMetaShortCircuit}>
                  Run
                </Button>
              </div>

              <div className="flex items-center justify-between gap-2">
                <div>
                  <span className="text-destructive font-mono text-xs">[throw]</span> Colon-prefixed
                  key (<code>UNSUPPORTED_FIELD_KEY</code>)
                </div>
                <Button size="sm" variant="destructive" onClick={handleUnsupportedFieldKey}>
                  Throw
                </Button>
              </div>

              <div className="flex items-center justify-between gap-2">
                <span>Mount secondary form (multi-form switcher)</span>
                <Button
                  size="sm"
                  variant={showSecondaryForm ? "secondary" : "outline"}
                  onClick={() => setShowSecondaryForm((prev) => !prev)}
                >
                  {showSecondaryForm ? "Unmount" : "Mount"}
                </Button>
              </div>
            </div>
          </div>

          {showSecondaryForm && <SecondaryFormRegistration />}

          {status && (
            <div
              className={`rounded-md border p-3 text-xs space-y-1 ${
                status.kind === "error"
                  ? "border-destructive/60 bg-destructive/10"
                  : "border-border/50 bg-black/25"
              }`}
            >
              <div className="font-semibold flex items-center gap-2">
                <span>{status.title}</span>
                {status.kind === "error" && <code className="text-destructive">{status.code}</code>}
              </div>
              <p className="text-muted break-words">{status.detail}</p>
            </div>
          )}
        </div>
      </div>
    </Form>
  );
}
