import { describe, expect, it } from "vitest";
import { DEFAULT_META, FieldArrayControl, FormControl, RonFormError } from "../../core";
import { attachStrictMode } from "../index";

type TestValues = {
  name: string;
  profile: { age: number };
  tags: string[];
  contacts: Array<{ name: string }>;
  notArray: string;
};

const defaultValues: TestValues = {
  name: "Jane",
  profile: { age: 30 },
  tags: ["a", "b"],
  contacts: [{ name: "Alice" }],
  notArray: "hello",
};

describe("attachStrictMode", () => {
  it("throws RonFormError on error-severity diagnostics and ignores warnings by default", () => {
    const form = new FormControl({ defaultValues });
    const tagsArray = new FieldArrayControl("tags", form);
    const nonArray = new FieldArrayControl("notArray", form);

    const detach = attachStrictMode(form);

    // Warning diagnostics do not throw by default
    expect(() => tagsArray.remove(99)).not.toThrow();
    expect(() =>
      form.setFieldMeta("contacts.9.name", { ...DEFAULT_META, isDirty: true }),
    ).not.toThrow();

    // Error diagnostics throw RonFormError with context
    let setErr: unknown;
    try {
      form.setFieldValue("profile.age.bad" as "name", "x" as never);
    } catch (e) {
      setErr = e;
    }

    expect(setErr).toBeInstanceOf(RonFormError);
    expect(setErr).toMatchObject({
      code: "SET_VALUE_FAILED",
      context: {
        path: "profile.age.bad",
        reason: "NON_OBJECT_SEGMENT",
        segment: "age",
      },
    });

    let arrayErr: unknown;
    try {
      nonArray.insert("x" as never);
    } catch (e) {
      arrayErr = e;
    }

    expect(arrayErr).toBeInstanceOf(RonFormError);
    expect(arrayErr).toMatchObject({
      code: "ARRAY_TARGET_NOT_ARRAY",
      context: {
        path: "notArray",
        operation: "insert",
        actualType: "string",
      },
    });

    // Preserves cause for WRITE_ERROR
    Object.freeze(form._values.profile);
    let writeErr: unknown;
    try {
      form.setFieldValue("profile.age", 40);
    } catch (e) {
      writeErr = e;
    }

    expect(writeErr).toBeInstanceOf(RonFormError);
    expect(writeErr).toMatchObject({
      code: "SET_VALUE_FAILED",
      cause: expect.any(TypeError),
    });

    // Detaching restores non-throwing behavior
    detach();
    expect(form._hasDevObservers()).toBe(false);
    expect(() => form.setFieldValue("profile.age.bad" as "name", "x" as never)).not.toThrow();
  });

  it("throws on warning diagnostics when throwOnWarn is true, preserving async error cause", async () => {
    const thrown = new Error("Upstream failure");
    const form = new FormControl({
      defaultValues,
      changeAsyncValidators: {
        name: async () => {
          throw thrown;
        },
      },
    });
    const tagsArray = new FieldArrayControl("tags", form);

    const detach = attachStrictMode(form, { throwOnWarn: true });

    expect(() => tagsArray.remove(99)).toThrow(RonFormError);
    expect(() => form.setFieldMeta("contacts.9.name", { ...DEFAULT_META, isDirty: true })).toThrow(
      RonFormError,
    );

    let asyncErr: unknown;
    try {
      await form.validateAsync("name", "change");
    } catch (e) {
      asyncErr = e;
    }

    expect(asyncErr).toBeInstanceOf(RonFormError);
    expect(asyncErr).toMatchObject({
      code: "ASYNC_VALIDATOR_THREW",
      cause: thrown,
      context: {
        path: "name",
        cause: "change",
        error: thrown,
      },
    });

    detach();
  });

  it("supports ignoreCodes and custom filter predicate", () => {
    const form = new FormControl({ defaultValues });
    const nonArray = new FieldArrayControl("notArray", form);

    const detach = attachStrictMode(form, {
      ignoreCodes: ["SET_VALUE_FAILED"],
      filter: (diagnostic) => diagnostic.path === "notArray",
    });

    // Ignored by code
    expect(() => form.setFieldValue("profile.age.bad" as "name", "x" as never)).not.toThrow();

    // Matches filter and not ignored -> throws
    expect(() => nonArray.insert("x" as never)).toThrow(RonFormError);

    detach();

    const detachFilteredOut = attachStrictMode(form, {
      filter: () => false,
    });
    expect(() => nonArray.insert("x" as never)).not.toThrow();
    detachFilteredOut();
  });
});
