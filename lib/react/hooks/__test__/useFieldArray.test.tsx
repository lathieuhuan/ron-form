// @vitest-environment jsdom

import { type ReactElement, useEffect, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { act } from "react-dom/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { type ChangeCause, FormControl } from "../../../core";
import type { ReactFieldArrayApi } from "../../types";
import { useFieldArray } from "../useFieldArray";

type TagItem = {
  id: string;
  label: string;
};

type ArrayValues = {
  tags: string[];
  backupTags: string[];
  items: TagItem[];
  optionalTags?: string[];
  groups: {
    tags: string[];
  }[];
};

const defaultArrayValues: ArrayValues = {
  tags: ["a", "b"],
  backupTags: ["x", "y"],
  items: [
    { id: "1", label: "First" },
    { id: "2", label: "Second" },
  ],
  groups: [{ tags: ["g0"] }, { tags: ["g1"] }],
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

describe("useFieldArray", () => {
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

  it("reads initial state and updates reactively via insert, swap, move, and remove", () => {
    const fieldName = "tags";
    const requiredError = "At least one tag is required";
    const form = new FormControl<ArrayValues>({
      defaultValues: defaultArrayValues,
      changeValidators: {
        [fieldName]: (v) => (v.length === 0 ? requiredError : null),
      },
    });

    const snapshots: Array<ReactFieldArrayApi<ArrayValues, typeof fieldName>> = [];

    function Harness() {
      const fieldArray = useFieldArray({ name: fieldName, form });
      snapshots.push(fieldArray);
      return <div>{fieldArray.value.join(",")}</div>;
    }

    render(<Harness />);

    expect(snapshots).toHaveLength(1);
    expect(snapshots[0].id).toBe(fieldName);
    expect(snapshots[0].name).toBe(fieldName);
    expect(snapshots[0].form).toBe(form);
    expect(snapshots[0].value).toEqual(["a", "b"]);
    expect(snapshots[0].meta.isDirty).toBe(false);
    expect(snapshots[0].meta.errors.change).toEqual([]);

    let result: string[] | null = null;
    act(() => {
      result = snapshots[0].insert("c");
    });

    expect(result).toEqual(["a", "b", "c"]);
    expect(snapshots).toHaveLength(2);
    expect(snapshots[1].value).toEqual(["a", "b", "c"]);
    expect(snapshots[1].meta.isDirty).toBe(true);
    expect(snapshots[1].meta.isTouched).toBe(true);

    act(() => {
      snapshots[1].insert("z", 1);
    });
    expect(snapshots).toHaveLength(3);
    expect(snapshots[2].value).toEqual(["a", "z", "b", "c"]);

    act(() => {
      snapshots[2].swap(0, 3);
    });
    expect(snapshots).toHaveLength(4);
    expect(snapshots[3].value).toEqual(["c", "z", "b", "a"]);

    act(() => {
      snapshots[3].move(3, 0);
    });
    expect(snapshots).toHaveLength(5);
    expect(snapshots[4].value).toEqual(["a", "c", "z", "b"]);

    act(() => {
      snapshots[4].remove(1);
    });
    expect(snapshots).toHaveLength(6);
    expect(snapshots[5].value).toEqual(["a", "z", "b"]);

    // Removing all remaining items triggers array-level change validation error
    act(() => {
      snapshots[5].remove(0);
      snapshots[5].remove(0);
      snapshots[5].remove(0);
    });
    const latest = snapshots.at(-1);
    expect(latest?.value).toEqual([]);
    expect(latest?.meta.errors.change).toHaveLength(1);
    expect(latest?.meta.errors.change[0].message).toBe(requiredError);
  });

  it("supports handleChange, handleBlur, and handleTouch like useField", () => {
    const fieldName = "tags";
    const blurError = "Need at least 2 tags";
    const form = new FormControl<ArrayValues>({
      defaultValues: defaultArrayValues,
      blurValidators: {
        [fieldName]: (v) => (v.length < 2 ? blurError : null),
      },
    });

    const snapshots: Array<ReactFieldArrayApi<ArrayValues, typeof fieldName>> = [];

    function Harness() {
      const fieldArray = useFieldArray({ name: fieldName, form });
      snapshots.push(fieldArray);
      return <div>{fieldArray.value.join(",")}</div>;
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

    // Calling handleTouch again does not re-render
    act(() => {
      snapshots[1].handleTouch();
    });
    expect(snapshots).toHaveLength(2);

    act(() => {
      snapshots[1].handleChange(["only"]);
    });

    expect(snapshots).toHaveLength(3);
    expect(snapshots[2].value).toEqual(["only"]);
    expect(snapshots[2].meta.isDirty).toBe(true);

    act(() => {
      snapshots[2].handleBlur();
    });

    expect(snapshots).toHaveLength(4);
    expect(snapshots[3].meta.isBlurred).toBe(true);
    expect(snapshots[3].meta.errors.blur).toHaveLength(1);
    expect(snapshots[3].meta.errors.blur[0].message).toBe(blurError);
  });

  it("supports dontValidate on array mutations without mutating meta", () => {
    const fieldName = "tags";
    const validator = vi.fn(() => "Error");
    const form = new FormControl<ArrayValues>({
      defaultValues: defaultArrayValues,
      changeValidators: {
        [fieldName]: validator,
      },
    });

    const snapshots: Array<ReactFieldArrayApi<ArrayValues, typeof fieldName>> = [];

    function Harness() {
      const fieldArray = useFieldArray({ name: fieldName, form });
      snapshots.push(fieldArray);
      return <div>{fieldArray.value.join(",")}</div>;
    }

    render(<Harness />);
    expect(snapshots).toHaveLength(1);

    act(() => {
      snapshots[0].insert("c", undefined, { dontValidate: true });
    });

    expect(snapshots).toHaveLength(2);
    expect(snapshots[1].value).toEqual(["a", "b", "c"]);
    expect(snapshots[1].meta.isDirty).toBe(false);
    expect(snapshots[1].meta.isTouched).toBe(false);
    expect(validator).not.toHaveBeenCalled();
  });

  it("does not re-render on out-of-bounds or no-op move/swap calls", () => {
    const fieldName = "tags";
    const form = new FormControl<ArrayValues>({
      defaultValues: defaultArrayValues,
    });

    const snapshots: Array<ReactFieldArrayApi<ArrayValues, typeof fieldName>> = [];

    function Harness() {
      const fieldArray = useFieldArray({ name: fieldName, form });
      snapshots.push(fieldArray);
      return <div>{fieldArray.value.join(",")}</div>;
    }

    render(<Harness />);
    expect(snapshots).toHaveLength(1);

    act(() => {
      expect(snapshots[0].insert("x", 99)).toBeNull();
      expect(snapshots[0].remove(-1)).toBeNull();
      expect(snapshots[0].move(0, 99)).toBeNull();
      expect(snapshots[0].swap(-1, 0)).toBeNull();
      expect(snapshots[0].move(1, 1)).toEqual(["a", "b"]);
      expect(snapshots[0].swap(0, 0)).toEqual(["a", "b"]);
    });

    expect(snapshots).toHaveLength(1);
  });

  it("synchronously switches state and handlers with zero stale renders when name or form changes", () => {
    const formA = new FormControl<ArrayValues>({
      defaultValues: defaultArrayValues,
    });
    const formB = new FormControl<ArrayValues>({
      defaultValues: {
        ...defaultArrayValues,
        tags: ["b1"],
        backupTags: ["b2"],
      },
    });

    const observed: Array<{ name: string; value: string[] }> = [];
    let latest!: ReactFieldArrayApi<ArrayValues, "tags" | "backupTags">;

    function Harness({
      name,
      form,
    }: {
      name: "tags" | "backupTags";
      form: FormControl<ArrayValues>;
    }) {
      const fieldArray = useFieldArray({ name, form });
      latest = fieldArray;
      observed.push({ name: fieldArray.name, value: fieldArray.value });
      return <div>{fieldArray.value.join(",")}</div>;
    }

    render(<Harness name="tags" form={formA} />);
    render(<Harness name="backupTags" form={formA} />);
    render(<Harness name="backupTags" form={formB} />);

    expect(observed).toEqual([
      { name: "tags", value: ["a", "b"] },
      { name: "backupTags", value: ["x", "y"] },
      { name: "backupTags", value: ["b2"] },
    ]);

    act(() => {
      latest.insert("b3");
    });

    expect(formB.getFieldValue("backupTags")).toEqual(["b2", "b3"]);
    expect(formA.getFieldValue("backupTags")).toEqual(["x", "y"]);
  });

  it("updates on form.reset() and stays subscribed afterward", () => {
    const fieldName = "tags";
    const form = new FormControl<ArrayValues>({
      defaultValues: defaultArrayValues,
    });

    let latest!: ReactFieldArrayApi<ArrayValues, typeof fieldName>;

    function Harness() {
      latest = useFieldArray({ name: fieldName, form });
      return <div>{latest.value.join(",")}</div>;
    }

    render(<Harness />);
    expect(latest.value).toEqual(["a", "b"]);

    act(() => {
      latest.insert("c");
    });
    expect(latest.value).toEqual(["a", "b", "c"]);

    act(() => {
      form.reset();
    });
    expect(latest.value).toEqual(["a", "b"]);

    act(() => {
      latest.remove(0);
    });
    expect(latest.value).toEqual(["b"]);
  });

  it("defaults cause to 'programmatic', respects defaultChangeCause, and allows per-call override", () => {
    const fieldName = "tags";
    const subscriber = vi.fn();
    const form = new FormControl<ArrayValues>({
      defaultValues: defaultArrayValues,
      valueSubscribers: {
        [fieldName]: subscriber,
      },
    });

    let latest!: ReactFieldArrayApi<ArrayValues, typeof fieldName>;

    function Harness({ defaultChangeCause }: { defaultChangeCause?: ChangeCause }) {
      latest = useFieldArray({ name: fieldName, form, defaultChangeCause });
      return <div>{latest.value.join(",")}</div>;
    }

    render(<Harness />);

    act(() => {
      latest.insert("c");
    });
    expect(subscriber).toHaveBeenLastCalledWith(
      expect.objectContaining({
        value: ["a", "b", "c"],
        cause: "programmatic",
      }),
    );

    act(() => {
      latest.remove(2, { cause: "user" });
    });
    expect(subscriber).toHaveBeenLastCalledWith(
      expect.objectContaining({
        value: ["a", "b"],
        cause: "user",
      }),
    );

    render(<Harness defaultChangeCause="user" />);

    act(() => {
      latest.insert("d");
    });
    expect(subscriber).toHaveBeenLastCalledWith(
      expect.objectContaining({
        value: ["a", "b", "d"],
        cause: "user",
      }),
    );

    act(() => {
      latest.swap(0, 2);
    });
    expect(subscriber).toHaveBeenLastCalledWith(
      expect.objectContaining({
        value: ["d", "b", "a"],
        cause: "user",
      }),
    );

    act(() => {
      latest.move(2, 0);
    });
    expect(subscriber).toHaveBeenLastCalledWith(
      expect.objectContaining({
        value: ["a", "d", "b"],
        cause: "user",
      }),
    );

    act(() => {
      latest.handleChange(["replaced"]);
    });
    expect(subscriber).toHaveBeenLastCalledWith(
      expect.objectContaining({
        value: ["replaced"],
        cause: "user",
      }),
    );

    act(() => {
      latest.insert("extra", undefined, { cause: "programmatic" });
    });
    expect(subscriber).toHaveBeenLastCalledWith(
      expect.objectContaining({
        value: ["replaced", "extra"],
        cause: "programmatic",
      }),
    );
  });

  it("forwards isEqual to skip re-renders on equal array updates when meta is unchanged", () => {
    const fieldName = "items";
    const form = new FormControl<ArrayValues>({
      defaultValues: defaultArrayValues,
    });

    const rendered: TagItem[][] = [];

    function Harness() {
      const fieldArray = useFieldArray({
        name: fieldName,
        form,
        isEqual: (next, prev) =>
          next.length === prev.length && next.every((item, index) => item.id === prev[index].id),
      });
      rendered.push(fieldArray.value);
      return <div>{fieldArray.value.map((item) => item.id).join(",")}</div>;
    }

    render(<Harness />);
    expect(rendered).toHaveLength(1);

    // First update flips meta (isDirty/isTouched) -> re-renders even though item IDs match
    act(() => {
      form.setFieldValue(fieldName, [
        { id: "1", label: "First updated" },
        { id: "2", label: "Second" },
      ]);
    });
    expect(rendered).toHaveLength(2);

    // Second update keeps meta unchanged and item IDs match -> skips re-render
    act(() => {
      form.setFieldValue(fieldName, [
        { id: "1", label: "First updated again" },
        { id: "2", label: "Second updated" },
      ]);
    });
    expect(rendered).toHaveLength(2);

    // Changing IDs triggers re-render
    act(() => {
      form.setFieldValue(fieldName, [
        { id: "1", label: "First" },
        { id: "3", label: "Third" },
      ]);
    });
    expect(rendered).toHaveLength(3);
    expect(rendered[2].map((item) => item.id)).toEqual(["1", "3"]);
  });

  it("supports optional array fields and nested array paths", () => {
    const form = new FormControl<ArrayValues>({
      defaultValues: defaultArrayValues,
    });

    let optionalArray!: ReactFieldArrayApi<ArrayValues, "optionalTags">;
    let nestedArray!: ReactFieldArrayApi<ArrayValues, "groups.0.tags">;

    function Harness() {
      optionalArray = useFieldArray({ name: "optionalTags", form });
      nestedArray = useFieldArray({ name: "groups.0.tags", form });
      return (
        <div>
          {optionalArray.value?.join(",") ?? ""}|{nestedArray.value.join(",")}
        </div>
      );
    }

    render(<Harness />);
    expect(optionalArray.value).toBeUndefined();
    expect(nestedArray.value).toEqual(["g0"]);

    act(() => {
      optionalArray.insert("opt1");
      nestedArray.insert("g0-b");
    });

    expect(optionalArray.value).toEqual(["opt1"]);
    expect(nestedArray.value).toEqual(["g0", "g0-b"]);
  });

  it("exposes getItemId and getItemIds for stable React keys across reorder, replacement, and reset", () => {
    const form = new FormControl<ArrayValues>({
      defaultValues: {
        ...defaultArrayValues,
        tags: ["a", "b", "c"],
      },
    });

    let latest!: ReactFieldArrayApi<ArrayValues, "tags">;
    let optionalLatest!: ReactFieldArrayApi<ArrayValues, "optionalTags">;

    function TagRow({ label }: { label: string }) {
      const [mountedWith] = useState(label);
      return <span data-row={`${label}:${mountedWith}`} />;
    }

    function Harness() {
      latest = useFieldArray({ name: "tags", form });
      optionalLatest = useFieldArray({ name: "optionalTags", form });
      const ids = latest.getItemIds();

      return (
        <div>
          {latest.value.map((tag, index) => {
            const key: string = latest.getItemId(index, `fallback-${index}`);
            expect(key).toBe(ids[index]);
            return <TagRow key={key} label={tag} />;
          })}
        </div>
      );
    }

    const readRows = () =>
      Array.from(container.querySelectorAll("[data-row]")).map((el) => el.getAttribute("data-row"));

    render(<Harness />);

    expect(readRows()).toEqual(["a:a", "b:b", "c:c"]);
    expect(optionalLatest.getItemIds()).toEqual([]);
    expect(optionalLatest.getItemId(0)).toBeNull();
    expect(optionalLatest.getItemId(0, "opt-fallback")).toBe("opt-fallback");

    const initialIds = latest.getItemIds();

    // Swap and move keep component instances mounted with their items
    act(() => {
      latest.swap(0, 2);
    });
    expect(readRows()).toEqual(["c:c", "b:b", "a:a"]);
    expect(latest.getItemIds()).toEqual([initialIds[2], initialIds[1], initialIds[0]]);

    act(() => {
      latest.move(2, 0);
    });
    expect(readRows()).toEqual(["a:a", "c:c", "b:b"]);

    // Insert mounts only the new item; existing items retain state
    act(() => {
      latest.insert("d", 1);
    });
    expect(readRows()).toEqual(["a:a", "d:d", "c:c", "b:b"]);

    // Remove unmounts only the removed item
    act(() => {
      latest.remove(2);
    });
    expect(readRows()).toEqual(["a:a", "d:d", "b:b"]);

    // Full array replacement allocates fresh ids and remounts rows
    act(() => {
      form.setFieldValue("tags", ["x", "y"]);
    });
    expect(readRows()).toEqual(["x:x", "y:y"]);
    expect(latest.getItemIds()[0]).not.toBe(initialIds[0]);

    // Reset allocates fresh ids and remounts rows
    act(() => {
      form.reset();
    });
    expect(readRows()).toEqual(["a:a", "b:b", "c:c"]);
  });

  it("keeps getItemIds() referentially stable for useEffect across meta-only re-renders and updates on structural changes", () => {
    const form = new FormControl<ArrayValues>({
      defaultValues: defaultArrayValues,
    });
    const effectRuns = vi.fn();
    let latest!: ReactFieldArrayApi<ArrayValues, "tags">;

    function Harness() {
      latest = useFieldArray({ name: "tags", form });
      const ids = latest.getItemIds();

      useEffect(() => {
        effectRuns(ids);
      }, [ids]);

      return <div>{latest.value.join(",")}</div>;
    }

    render(<Harness />);
    expect(effectRuns).toHaveBeenCalledTimes(1);
    const initialIds = latest.getItemIds();

    // Meta-only change re-renders useFieldArray but keeps ids stable
    act(() => {
      latest.handleTouch();
    });
    expect(latest.getItemIds()).toBe(initialIds);
    expect(effectRuns).toHaveBeenCalledTimes(1);

    // Structural change produces a new ids reference and triggers useEffect
    act(() => {
      latest.insert("c");
    });
    expect(latest.getItemIds()).not.toBe(initialIds);
    expect(effectRuns).toHaveBeenCalledTimes(2);
  });
});
