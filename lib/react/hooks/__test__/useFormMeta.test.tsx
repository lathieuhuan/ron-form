// @vitest-environment jsdom

import type { ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { act } from "react-dom/test-utils";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { FormControl, type FormMeta } from "../../../core";
import { useFormMeta } from "../useFormMeta";

type TestValues = {
  firstName: string;
};

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean | undefined;
}

let container: HTMLDivElement;
let root: Root;

function render(ui: ReactElement) {
  act(() => {
    root.render(ui);
  });
}

describe("useFormMeta", () => {
  beforeEach(() => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => {
      root.unmount();
    });
    container.remove();
    globalThis.IS_REACT_ACT_ENVIRONMENT = undefined;
  });

  it("reads initial form meta and updates on form changes, submit, and reset", () => {
    const form = new FormControl<TestValues>({
      defaultValues: { firstName: "Jane" },
    });

    const snapshots: FormMeta[] = [];

    function Harness() {
      const meta = useFormMeta(form);
      snapshots.push(meta);
      return <div>{String(meta.isDirty)}</div>;
    }

    render(<Harness />);
    expect(snapshots).toHaveLength(1);
    expect(snapshots[0]).toEqual({
      isBlurred: false,
      isTouched: false,
      isDirty: false,
      isValidating: false,
      submitCount: 0,
    });

    act(() => {
      form.setFieldValue("firstName", "Janet");
    });

    expect(snapshots).toHaveLength(2);
    expect(snapshots[1].isDirty).toBe(true);
    expect(snapshots[1].isTouched).toBe(true);

    act(() => {
      form.handleSubmit();
    });

    expect(snapshots).toHaveLength(3);
    expect(snapshots[2].submitCount).toBe(1);

    act(() => {
      form.reset();
    });

    expect(snapshots).toHaveLength(4);
    expect(snapshots[3]).toEqual({
      isBlurred: false,
      isTouched: false,
      isDirty: false,
      isValidating: false,
      submitCount: 0,
    });
  });

  it("switches subscriptions synchronously when form instance changes", () => {
    const formA = new FormControl<TestValues>({
      defaultValues: { firstName: "Alice" },
    });
    const formB = new FormControl<TestValues>({
      defaultValues: { firstName: "Bob" },
    });
    formB.setFieldValue("firstName", "Bobby");

    const observedDirty: boolean[] = [];

    function Harness({ form }: { form: FormControl<TestValues> }) {
      const meta = useFormMeta(form);
      observedDirty.push(meta.isDirty);
      return <div>{String(meta.isDirty)}</div>;
    }

    render(<Harness form={formA} />);
    render(<Harness form={formB} />);

    expect(observedDirty).toEqual([false, true]);

    act(() => {
      formA.setFieldValue("firstName", "Alicia");
    });
    expect(observedDirty).toEqual([false, true]);

    act(() => {
      formB.reset();
    });
    expect(observedDirty).toEqual([false, true, false]);
  });
});
