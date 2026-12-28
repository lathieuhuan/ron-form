import { useEffect, useMemo, useRef } from "react";
import type { Noop } from "../../../core/types";
import type { AnyInspectableForm, FormDevTools } from "../../types";
import type { DevToolsFormEntry } from "../types";

export interface UseRegisterPropFormsParams {
  devTools: FormDevTools;
  form?: AnyInspectableForm;
  formId?: string;
  formName?: string;
  forms?: readonly DevToolsFormEntry[];
}

export function useRegisterPropForms({
  devTools,
  form,
  formId,
  formName,
  forms,
}: UseRegisterPropFormsParams): void {
  // Register prop-supplied forms stably without resetting timelines on inline array re-renders
  const managedRegsRef = useRef<
    Map<AnyInspectableForm, { id?: string; name?: string; unsub: Noop }>
  >(new Map());
  const managedDevToolsRef = useRef<FormDevTools>(devTools);

  const desiredEntries = useMemo<DevToolsFormEntry[]>(() => {
    const list: DevToolsFormEntry[] = [];
    if (form) {
      list.push({ form, id: formId, name: formName });
    }
    if (forms) {
      for (const entry of forms) {
        list.push(entry);
      }
    }
    return list;
  }, [form, formId, formName, forms]);

  useEffect(() => {
    const managed = managedRegsRef.current;

    // If the devTools controller instance changed, tear down old registrations first
    if (managedDevToolsRef.current !== devTools) {
      for (const reg of managed.values()) {
        reg.unsub();
      }
      managed.clear();
      managedDevToolsRef.current = devTools;
    }

    const desiredMap = new Map<AnyInspectableForm, DevToolsFormEntry>();
    for (const entry of desiredEntries) {
      desiredMap.set(entry.form, entry);
    }

    // Unsubscribe removed forms or forms whose explicit id changed
    for (const [registeredForm, reg] of Array.from(managed.entries())) {
      const next = desiredMap.get(registeredForm);
      if (!next || next.id !== reg.id) {
        reg.unsub();
        managed.delete(registeredForm);
      }
    }

    // Register newly added forms
    for (const entry of desiredEntries) {
      const existing = managed.get(entry.form);
      if (!existing) {
        const unsub = devTools.register(entry.form, {
          id: entry.id,
          name: entry.name,
        });
        managed.set(entry.form, { id: entry.id, name: entry.name, unsub });
      } else if (existing.name !== entry.name && entry.name !== undefined) {
        // Update display name via idempotent re-register + release extra ref
        const tempUnsub = devTools.register(entry.form, {
          id: entry.id,
          name: entry.name,
        });
        tempUnsub();
        existing.name = entry.name;
      }
    }
  }, [devTools, desiredEntries]);

  // Clean up all prop-managed registrations on unmount
  useEffect(() => {
    return () => {
      for (const reg of managedRegsRef.current.values()) {
        reg.unsub();
      }
      managedRegsRef.current.clear();
    };
  }, []);
}
