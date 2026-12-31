// @vitest-environment jsdom

import type { ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { act } from "react-dom/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  type ChangeCause,
  type DeepNames,
  FieldArrayControl,
  type FieldMeta,
  FormControl,
} from "../../../core";
import type { ReactFieldStrictApi } from "../../types";
import { useField } from "../useField";
import { useFieldMeta } from "../useFieldMeta";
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

  it("reads initial state and updates via handleChange/handleBlur", () => {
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

  it("updates touched state via handleTouch and skips re-renders when already touched", () => {
    const form = new FormControl<TestValues>({
      defaultValues: { firstName: "Jane", lastName: "Doe" },
    });

    const snapshots: Array<ReactFieldStrictApi<TestValues, "firstName">> = [];

    function Harness() {
      const field = useField({ name: "firstName", form });
      snapshots.push(field);
      return <div>{field.value}</div>;
    }

    render(<Harness />);

    expect(snapshots).toHaveLength(1);
    expect(snapshots[0].meta.isTouched).toBe(false);

    act(() => {
      snapshots[0].handleTouch();
    });

    expect(snapshots).toHaveLength(2);
    expect(snapshots[1].meta.isTouched).toBe(true);
    expect(snapshots[1].meta.isBlurred).toBe(false);
    expect(snapshots[1].meta.isDirty).toBe(false);
    expect(snapshots[1].value).toBe("Jane");
    expect(form.meta.get().isTouched).toBe(true);

    // Calling handleTouch again does not re-render
    act(() => {
      snapshots[1].handleTouch();
    });

    expect(snapshots).toHaveLength(2);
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

  it("defaults handleChange cause to 'programmatic', respects defaultChangeCause, and allows per-call override", () => {
    const subscriber = vi.fn();
    const form = new FormControl<TestValues>({
      defaultValues: { firstName: "Jane", lastName: "Doe" },
      valueSubscribers: {
        firstName: subscriber,
      },
    });

    let latestField!: ReactFieldStrictApi<TestValues, "firstName">;

    function Harness({ defaultChangeCause }: { defaultChangeCause?: ChangeCause }) {
      latestField = useField({ name: "firstName", form, defaultChangeCause });
      return <div>{latestField.value}</div>;
    }

    render(<Harness />);

    act(() => {
      latestField.handleChange("Janet");
    });
    expect(subscriber).toHaveBeenLastCalledWith(
      expect.objectContaining({
        value: "Janet",
        cause: "programmatic",
      }),
    );

    act(() => {
      latestField.handleChange("Jane", { cause: "user" });
    });
    expect(subscriber).toHaveBeenLastCalledWith(
      expect.objectContaining({
        value: "Jane",
        cause: "user",
      }),
    );

    render(<Harness defaultChangeCause="user" />);

    act(() => {
      latestField.handleChange("Alicia");
    });
    expect(subscriber).toHaveBeenLastCalledWith(
      expect.objectContaining({
        value: "Alicia",
        cause: "user",
      }),
    );

    act(() => {
      latestField.handleChange("Alice", { cause: "programmatic" });
    });
    expect(subscriber).toHaveBeenLastCalledWith(
      expect.objectContaining({
        value: "Alice",
        cause: "programmatic",
      }),
    );
  });

  it("useFieldValue skips re-renders with custom isEqual and updates comparator without resubscribing", () => {
    type AddressValues = {
      address: { city: string; zip: string };
    };

    const form = new FormControl<AddressValues>({
      defaultValues: { address: { city: "Hanoi", zip: "10000" } },
    });

    const subscribeSpy = vi.spyOn(form, "subscribeFieldValue");
    const isEqualCalls: Array<[{ city: string; zip: string }, { city: string; zip: string }]> = [];
    const rendered: Array<{ city: string; zip: string }> = [];

    function Harness({ checkZip }: { checkZip: boolean }) {
      const address = useFieldValue({
        name: "address",
        form,
        isEqual: (next, prev) => {
          isEqualCalls.push([next, prev]);
          return checkZip
            ? next.city === prev.city && next.zip === prev.zip
            : next.city === prev.city;
        },
      });
      rendered.push(address);
      return <div>{address.city}</div>;
    }

    render(<Harness checkZip={false} />);
    expect(rendered).toHaveLength(1);
    expect(subscribeSpy).toHaveBeenCalledTimes(1);
    expect(isEqualCalls).toHaveLength(0);

    const initialSnapshot = rendered[0];

    // Same city, different zip -> isEqual returns true -> skips re-render
    act(() => {
      form.setFieldValue("address", { city: "Hanoi", zip: "20000" });
    });
    expect(rendered).toHaveLength(1);
    expect(isEqualCalls).toHaveLength(1);
    expect(isEqualCalls[0]).toEqual([{ city: "Hanoi", zip: "20000" }, initialSnapshot]);

    // Switching isEqual to check zip picks up the updated value without resubscribing
    render(<Harness checkZip={true} />);
    expect(subscribeSpy).toHaveBeenCalledTimes(1);
    expect(rendered).toHaveLength(2);
    expect(rendered[1]).toEqual({ city: "Hanoi", zip: "20000" });

    // Changing zip now triggers a re-render
    act(() => {
      form.setFieldValue("address", { city: "Hanoi", zip: "30000" });
    });
    expect(rendered).toHaveLength(3);
    expect(rendered[2]).toEqual({ city: "Hanoi", zip: "30000" });

    // Resetting when equal under isEqual skips re-render
    act(() => {
      form.setFieldValue("address", { city: "Hanoi", zip: "10000" });
    });
    expect(rendered).toHaveLength(4);

    act(() => {
      form.reset();
    });
    expect(rendered).toHaveLength(4);
  });

  it("useFieldValue isolates snapshots across consumers and resets cache on form/name switch", () => {
    type ItemValues = {
      primary: { id: string; label: string };
      secondary: { id: string; label: string };
    };

    const formA = new FormControl<ItemValues>({
      defaultValues: {
        primary: { id: "1", label: "A-primary" },
        secondary: { id: "1", label: "A-secondary" },
      },
    });
    const formB = new FormControl<ItemValues>({
      defaultValues: {
        primary: { id: "1", label: "B-primary" },
        secondary: { id: "1", label: "B-secondary" },
      },
    });

    const idOnlyRenders: Array<{ id: string; label: string }> = [];
    const fullRenders: Array<{ id: string; label: string }> = [];

    function IdOnlyConsumer() {
      const value = useFieldValue({
        name: "primary",
        form: formA,
        isEqual: (next, prev) => next.id === prev.id,
      });
      idOnlyRenders.push(value);
      return <div>{value.id}</div>;
    }

    function FullConsumer() {
      const value = useFieldValue({
        name: "primary",
        form: formA,
        isEqual: (next, prev) => next.id === prev.id && next.label === prev.label,
      });
      fullRenders.push(value);
      return <div>{value.label}</div>;
    }

    render(
      <>
        <IdOnlyConsumer />
        <FullConsumer />
      </>,
    );
    expect(idOnlyRenders).toHaveLength(1);
    expect(fullRenders).toHaveLength(1);

    act(() => {
      formA.setFieldValue("primary", { id: "1", label: "A-updated" });
    });
    expect(idOnlyRenders).toHaveLength(1);
    expect(fullRenders).toHaveLength(2);
    expect(fullRenders[1].label).toBe("A-updated");

    // Switching name or form must read the new field value even when isEqual would return true
    const switchedRenders: Array<{ id: string; label: string }> = [];

    function SwitchHarness({
      name,
      form,
    }: {
      name: "primary" | "secondary";
      form: FormControl<ItemValues>;
    }) {
      const value = useFieldValue({
        name,
        form,
        isEqual: (next, prev) => next.id === prev.id,
      });
      switchedRenders.push(value);
      return <div>{value.label}</div>;
    }

    render(<SwitchHarness name="primary" form={formA} />);
    render(<SwitchHarness name="secondary" form={formA} />);
    render(<SwitchHarness name="secondary" form={formB} />);

    expect(switchedRenders).toEqual([
      { id: "1", label: "A-updated" },
      { id: "1", label: "A-secondary" },
      { id: "1", label: "B-secondary" },
    ]);
  });

  it("useFieldMeta updates on meta changes and name/form switches, and ignores value-only changes", () => {
    const formA = new FormControl<TestValues>({
      defaultValues: { firstName: "Alice", lastName: "Smith" },
    });
    const formB = new FormControl<TestValues>({
      defaultValues: { firstName: "Bob", lastName: "Jones" },
    });

    const renderedMetas: Array<FieldMeta<TestValues>> = [];

    function Harness({
      name,
      form,
    }: {
      name: DeepNames<TestValues>;
      form: FormControl<TestValues>;
    }) {
      const meta = useFieldMeta({ name, form });
      renderedMetas.push(meta);
      return <div>{String(meta.isDirty)}</div>;
    }

    render(<Harness name="firstName" form={formA} />);
    expect(renderedMetas).toHaveLength(1);
    expect(renderedMetas[0].isDirty).toBe(false);

    // First value change flips isDirty & isTouched -> re-renders
    act(() => {
      formA.setFieldValue("firstName", "Alicia");
    });
    expect(renderedMetas).toHaveLength(2);
    expect(renderedMetas[1].isDirty).toBe(true);
    expect(renderedMetas[1].isTouched).toBe(true);

    // Subsequent value-only change keeps meta identical -> does not re-render
    act(() => {
      formA.setFieldValue("firstName", "Ali");
    });
    expect(renderedMetas).toHaveLength(2);

    // Blur flips isBlurred -> re-renders
    act(() => {
      formA.getField("firstName").handleBlur();
    });
    expect(renderedMetas).toHaveLength(3);
    expect(renderedMetas[2].isBlurred).toBe(true);

    // Switching name and form reads the new meta synchronously with zero stale renders
    formB.setFieldValue("lastName", "Updated");
    render(<Harness name="lastName" form={formA} />);
    render(<Harness name="lastName" form={formB} />);

    expect(renderedMetas).toHaveLength(5);
    expect(renderedMetas[3].isDirty).toBe(false);
    expect(renderedMetas[4].isDirty).toBe(true);
  });

  it("useField forwards isEqual to skip re-renders on equal value updates when meta is unchanged", () => {
    type AddressValues = {
      address: { city: string; zip: string };
    };

    const form = new FormControl<AddressValues>({
      defaultValues: { address: { city: "Hanoi", zip: "10000" } },
    });

    const rendered: Array<{ city: string; zip: string }> = [];

    function Harness() {
      const field = useField({
        name: "address",
        form,
        isEqual: (next, prev) => next.city === prev.city,
      });
      rendered.push(field.value);
      return <div>{field.value.city}</div>;
    }

    render(<Harness />);
    expect(rendered).toHaveLength(1);

    // First update flips meta (isDirty/isTouched) -> re-renders even though city matches
    act(() => {
      form.setFieldValue("address", { city: "Hanoi", zip: "20000" });
    });
    expect(rendered).toHaveLength(2);

    // Second update keeps meta unchanged and isEqual returns true -> skips re-render
    act(() => {
      form.setFieldValue("address", { city: "Hanoi", zip: "30000" });
    });
    expect(rendered).toHaveLength(2);

    // Different city -> re-renders
    act(() => {
      form.setFieldValue("address", { city: "Da Nang", zip: "30000" });
    });
    expect(rendered).toHaveLength(3);
    expect(rendered[2]).toEqual({ city: "Da Nang", zip: "30000" });
  });

  it("useFieldValue reacts to FieldArrayControl operations, setFieldValue, and reset on array fields", () => {
    type ArrayValues = {
      tags: string[];
    };

    const form = new FormControl<ArrayValues>({
      defaultValues: { tags: ["a", "b"] },
    });
    const tagsArray = new FieldArrayControl("tags", form);
    const rendered: string[][] = [];

    function Harness() {
      const tags = useFieldValue({ name: "tags", form });
      rendered.push(tags);
      return <div>{tags.join(",")}</div>;
    }

    render(<Harness />);
    expect(rendered).toEqual([["a", "b"]]);

    // Meta-only update (blur) must not trigger a re-render
    act(() => {
      form.getField("tags").handleBlur();
    });
    expect(rendered).toHaveLength(1);

    act(() => {
      tagsArray.insert("c");
    });
    expect(rendered.at(-1)).toEqual(["a", "b", "c"]);

    act(() => {
      tagsArray.swap(0, 2);
    });
    expect(rendered.at(-1)).toEqual(["c", "b", "a"]);

    act(() => {
      tagsArray.move(2, 0);
    });
    expect(rendered.at(-1)).toEqual(["a", "c", "b"]);

    act(() => {
      tagsArray.remove(1);
    });
    expect(rendered.at(-1)).toEqual(["a", "b"]);

    act(() => {
      form.setFieldValue("tags", ["x"]);
    });
    expect(rendered.at(-1)).toEqual(["x"]);

    act(() => {
      form.reset();
    });
    expect(rendered.at(-1)).toEqual(["a", "b"]);
  });
});
