// @vitest-environment jsdom

import type { ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { act } from "react-dom/test-utils";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { type DeepNames, FormControl } from "../../../core";
import type { ReactFieldStrictApi } from "../../types";
import { useField } from "../useField";
import { useFieldValue } from "../useFieldValue";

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

describe("useField and useFieldValue", () => {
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

  it("reads initial state, updates via handleChange/handleBlur, and keeps handlers stable", () => {
    const form = new FormControl<TestValues>({
      defaultValues: { firstName: "Jane", lastName: "Doe" },
      changeValidators: {
        firstName: (v) => (v.length === 0 ? "Required" : null),
      },
    });

    const snapshots: Array<ReactFieldStrictApi<TestValues, "firstName">> = [];

    function Harness() {
      const field = useField({ name: "firstName", form });
      snapshots.push(field);
      return <div>{field.value}</div>;
    }

    render(<Harness />);

    expect(snapshots).toHaveLength(1);
    expect(snapshots[0].id).toBe("firstName");
    expect(snapshots[0].value).toBe("Jane");
    expect(snapshots[0].meta.errors.change).toEqual([]);

    act(() => {
      snapshots[0].handleChange("Janet");
    });

    expect(snapshots).toHaveLength(2);
    expect(snapshots[1].value).toBe("Janet");
    expect(snapshots[1].meta.isDirty).toBe(true);
    expect(snapshots[1].handleChange).toBe(snapshots[0].handleChange);
    expect(snapshots[1].handleBlur).toBe(snapshots[0].handleBlur);
    expect(snapshots[1].meta.errors).toBe(snapshots[0].meta.errors);

    act(() => {
      snapshots[1].handleChange("");
    });

    expect(snapshots).toHaveLength(3);
    expect(snapshots[2].meta.errors.change).toHaveLength(1);
    expect(snapshots[2].meta.errors.change[0].message).toBe("Required");

    act(() => {
      snapshots[2].handleBlur();
    });

    expect(snapshots).toHaveLength(4);
    expect(snapshots[3].meta.isBlurred).toBe(true);
    expect(snapshots[3].meta.errors).toBe(snapshots[2].meta.errors);
  });

  it("synchronously switches state and handlers with zero stale renders when name or form changes", () => {
    const formA = new FormControl<TestValues>({
      defaultValues: { firstName: "Alice", lastName: "Smith" },
    });
    const formB = new FormControl<TestValues>({
      defaultValues: { firstName: "Bob", lastName: "Jones" },
    });

    const observed: Array<{ name: string; value: string }> = [];
    let latestField!: ReactFieldStrictApi<TestValues, DeepNames<TestValues>>;

    function Harness({
      name,
      form,
    }: {
      name: DeepNames<TestValues>;
      form: FormControl<TestValues>;
    }) {
      const field = useField({ name, form });
      latestField = field;
      observed.push({ name: field.name, value: field.value });
      return <div>{field.value}</div>;
    }

    render(<Harness name="firstName" form={formA} />);
    render(<Harness name="lastName" form={formA} />);
    render(<Harness name="lastName" form={formB} />);

    // Exactly 1 render per prop change, never displaying a stale value for the new name/form
    expect(observed).toEqual([
      { name: "firstName", value: "Alice" },
      { name: "lastName", value: "Smith" },
      { name: "lastName", value: "Jones" },
    ]);

    // Handler targets the new form & field immediately
    act(() => {
      latestField.handleChange("Brown");
    });

    expect(formB.getFieldValue("lastName")).toBe("Brown");
    expect(formA.getFieldValue("lastName")).toBe("Smith");
  });

  it("updates on form.reset() and stays subscribed afterward", () => {
    const form = new FormControl<TestValues>({
      defaultValues: { firstName: "Initial", lastName: "User" },
    });

    let latestValue = "";

    function Harness() {
      const field = useField({ name: "firstName", form });
      latestValue = field.value;
      return <div>{field.value}</div>;
    }

    render(<Harness />);
    expect(latestValue).toBe("Initial");

    act(() => {
      form.setFieldValue("firstName", "Edited");
    });
    expect(latestValue).toBe("Edited");

    act(() => {
      form.reset();
    });
    expect(latestValue).toBe("Initial");

    act(() => {
      form.setFieldValue("firstName", "AfterReset");
    });
    expect(latestValue).toBe("AfterReset");
  });

  it("useFieldValue updates on value changes and name/form switches, and ignores meta-only updates", () => {
    const formA = new FormControl<TestValues>({
      defaultValues: { firstName: "Alice", lastName: "Smith" },
    });
    const formB = new FormControl<TestValues>({
      defaultValues: { firstName: "Bob", lastName: "Jones" },
    });

    const renderedValues: string[] = [];

    function Harness({
      name,
      form,
    }: {
      name: DeepNames<TestValues>;
      form: FormControl<TestValues>;
    }) {
      const value = useFieldValue({ name, form });
      renderedValues.push(value);
      return <div>{value}</div>;
    }

    render(<Harness name="firstName" form={formA} />);
    expect(renderedValues).toEqual(["Alice"]);

    // Blur does not change value -> should not re-render useFieldValue
    act(() => {
      formA.getField("firstName").handleBlur();
    });
    expect(renderedValues).toEqual(["Alice"]);

    // Switching name and form reads the new value immediately with zero stale renders
    render(<Harness name="lastName" form={formA} />);
    render(<Harness name="lastName" form={formB} />);
    expect(renderedValues).toEqual(["Alice", "Smith", "Jones"]);

    act(() => {
      formB.setFieldValue("lastName", "Updated");
    });
    expect(renderedValues).toEqual(["Alice", "Smith", "Jones", "Updated"]);
  });
});
