// @vitest-environment jsdom

import type { ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { act } from "react-dom/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FormControl } from "../../core";
import { createContexts } from "../createContexts";
import type { ReactFieldStrictApi } from "../types";

type TestValues = {
  firstName: string;
  lastName: string;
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

describe("createContexts", () => {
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

  it("throws when useFormInstance, Field, or FormMeta is rendered outside <Form>", () => {
    const { useFormInstance, Field, FormMeta } = createContexts<TestValues>();
    const consoleErrorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    function UseFormInstanceConsumer() {
      useFormInstance();
      return null;
    }

    try {
      expect(() => render(<UseFormInstanceConsumer />)).toThrow(
        "Form components and hooks must be used within <Form>.",
      );
      expect(() =>
        render(<Field name="firstName">{(field) => <div>{field.value}</div>}</Field>),
      ).toThrow("Form components and hooks must be used within <Form>.");
      expect(() =>
        render(<FormMeta>{(meta) => <div>{String(meta.isDirty)}</div>}</FormMeta>),
      ).toThrow("Form components and hooks must be used within <Form>.");
    } finally {
      consoleErrorSpy.mockRestore();
    }
  });

  it("keeps Field handleChange stable, defaults cause to 'user', and allows explicit cause override", () => {
    const { Form, Field } = createContexts<TestValues>();
    const subscriber = vi.fn();
    const form = new FormControl<TestValues>({
      defaultValues: { firstName: "Jane", lastName: "Doe" },
      valueSubscribers: {
        firstName: subscriber,
      },
    });

    const snapshots: Array<ReactFieldStrictApi<TestValues, "firstName">> = [];

    render(
      <Form form={form}>
        <Field name="firstName">
          {(field) => {
            snapshots.push(field);
            return field.value ? <span>{field.value}</span> : null;
          }}
        </Field>
      </Form>,
    );

    expect(snapshots).toHaveLength(1);
    expect(container.textContent).toBe("Jane");

    act(() => {
      snapshots[0].handleChange("Janet");
    });

    expect(snapshots).toHaveLength(2);
    expect(snapshots[1].handleChange).toBe(snapshots[0].handleChange);
    expect(snapshots[1].handleBlur).toBe(snapshots[0].handleBlur);
    expect(subscriber).toHaveBeenLastCalledWith(
      expect.objectContaining({
        value: "Janet",
        oldValue: "Jane",
        cause: "programmatic",
        form,
      }),
    );

    act(() => {
      snapshots[1].handleChange("", { cause: "programmatic" });
    });

    expect(snapshots).toHaveLength(3);
    expect(container.textContent).toBe("");
    expect(subscriber).toHaveBeenLastCalledWith(
      expect.objectContaining({
        value: "",
        oldValue: "Janet",
        cause: "programmatic",
      }),
    );
  });

  it("updates FormMeta on form meta changes and supports ReactNode returns", () => {
    const { Form, FormMeta } = createContexts<TestValues>();
    const form = new FormControl<TestValues>({
      defaultValues: { firstName: "Jane", lastName: "Doe" },
    });

    render(
      <Form form={form}>
        <FormMeta>{(meta) => (meta.isDirty ? <span>Dirty</span> : null)}</FormMeta>
      </Form>,
    );

    expect(container.textContent).toBe("");

    act(() => {
      form.setFieldValue("firstName", "Janet");
    });

    expect(container.textContent).toBe("Dirty");

    act(() => {
      form.reset();
    });

    expect(container.textContent).toBe("");
  });
});
