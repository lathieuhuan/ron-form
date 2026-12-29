import { describe, expect, it, vi } from "vitest";
import { DEFAULT_META } from "../constants";
import { FieldArrayControl } from "../FieldArrayControl";
import { FieldIdentityRegistry } from "../FieldIdentityRegistry";
import { FormControl } from "../FormControl";
import { FormCore } from "../FormCore";
import { RonFormError } from "../RonFormError";
import type { FormDevEvent, FormDiagnostic } from "../types";

type TestValues = {
  name: string;
  profile: {
    age: number;
  };
  tags: string[];
  contacts: Array<{ name: string }>;
  notArray: string;
};

const defaultValues: TestValues = {
  name: "Jane",
  profile: { age: 30 },
  tags: ["a", "b"],
  contacts: [{ name: "Alice" }, { name: "Bob" }],
  notArray: "hello",
};

function collectDiagnostics<TFormValues>(form: FormCore<TFormValues>): FormDiagnostic[] {
  const diagnostics: FormDiagnostic[] = [];

  form._devBus.subscribe((event) => {
    if (event.type === "diagnostic") {
      diagnostics.push(event.diagnostic);
    }
  });

  return diagnostics;
}

describe("RonFormError", () => {
  it("sets name, code, message, context, and cause", () => {
    const cause = new Error("root cause");
    const err = new RonFormError("INTERNAL_INVARIANT", "Something broke", {
      context: {
        operation: "move",
        arrayId: "contacts",
        details: "unprepared array",
      },
      cause,
    });

    expect(err).toBeInstanceOf(Error);
    expect(err).toBeInstanceOf(RonFormError);
    expect(err.name).toBe("RonFormError");
    expect(err.code).toBe("INTERNAL_INVARIANT");
    expect(err.message).toBe("Something broke");
    expect(err.context).toEqual({
      operation: "move",
      arrayId: "contacts",
      details: "unprepared array",
    });
    expect(err.cause).toBe(cause);
  });
});

describe("hard invariant throws", () => {
  describe("UNSUPPORTED_FIELD_KEY", () => {
    it("throws consistently from FormCore.getFieldMeta when fieldMetaMap is empty or non-empty", () => {
      const form = new FormCore({
        defaultValues: {
          name: "Jane",
          ":secret": "x",
          nested: { ":role": "admin" },
        },
      });

      expect(form.fieldMetaMap.size).toBe(0);

      let emptyMapError: unknown;
      try {
        form.getFieldMeta(":secret");
      } catch (e) {
        emptyMapError = e;
      }

      expect(emptyMapError).toBeInstanceOf(RonFormError);
      expect(emptyMapError).toMatchObject({
        code: "UNSUPPORTED_FIELD_KEY",
        context: { path: ":secret", segment: ":secret" },
      });

      // Valid fresh field still does not populate fieldMetaMap
      expect(form.getFieldMeta("name")).toBe(DEFAULT_META);
      expect(form.fieldMetaMap.size).toBe(0);

      // Populate fieldMetaMap and re-test
      form.updateAndNotifyField("name", {
        meta: { ...DEFAULT_META, isTouched: true },
      });
      expect(form.fieldMetaMap.size).toBe(1);

      let nonEmptyMapError: unknown;
      try {
        form.getFieldMeta("nested.:role");
      } catch (e) {
        nonEmptyMapError = e;
      }

      expect(nonEmptyMapError).toBeInstanceOf(RonFormError);
      expect(nonEmptyMapError).toMatchObject({
        code: "UNSUPPORTED_FIELD_KEY",
        context: { path: "nested.:role", segment: ":role" },
      });
    });
  });

  describe("INTERNAL_INVARIANT", () => {
    it("throws on FieldIdentityRegistry unprepared array or out-of-bounds mutations", () => {
      const values = { items: ["a", "b"] };
      const registry = new FieldIdentityRegistry<typeof values>();

      const assertInvariant = (fn: () => unknown, operation: string) => {
        let caught: unknown;
        try {
          fn();
        } catch (e) {
          caught = e;
        }
        expect(caught).toBeInstanceOf(RonFormError);
        expect(caught).toMatchObject({
          code: "INTERNAL_INVARIANT",
          context: expect.objectContaining({
            operation,
            arrayId: "items",
          }),
        });
      };

      assertInvariant(() => registry.remove("items", 0), "remove");
      assertInvariant(() => registry.move("items", 0, 1), "move");
      assertInvariant(() => registry.swap("items", 0, 1), "swap");

      const arrayId = registry.prepareArray("items", values) as string;

      assertInvariant(() => registry.remove(arrayId, 5), "remove");
      assertInvariant(() => registry.move(arrayId, 0, 5), "move");
      assertInvariant(() => registry.swap(arrayId, -1, 1), "swap");
      assertInvariant(() => registry.remove(arrayId, 0.5), "remove");
    });

    it("throws on malformed FieldId in FieldIdentityRegistry.toFieldKey", () => {
      const values = { items: [{ name: "a" }] };
      const registry = new FieldIdentityRegistry<typeof values>();
      registry.prepareArray("items", values);

      let caught: unknown;
      try {
        registry.toFieldKey("items.:notanumber.name", values);
      } catch (e) {
        caught = e;
      }

      expect(caught).toBeInstanceOf(RonFormError);
      expect(caught).toMatchObject({
        code: "INTERNAL_INVARIANT",
        context: {
          operation: "toFieldKey",
          fieldId: "items.:notanumber.name",
          details: 'Invalid item segment ":notanumber"',
        },
      });
    });
  });
});

describe("runtime diagnostics", () => {
  describe("SET_VALUE_FAILED", () => {
    it("emits NON_OBJECT_SEGMENT from FormControl.setFieldValue without console calls", () => {
      const form = new FormControl({ defaultValues });
      const diagnostics = collectDiagnostics(form);
      const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
      const consoleInfo = vi.spyOn(console, "info").mockImplementation(() => {});

      const ok = form.setFieldValue("profile.age.extra" as "name", "x" as never);

      expect(ok).toBe(false);
      expect(consoleError).not.toHaveBeenCalled();
      expect(consoleInfo).not.toHaveBeenCalled();
      expect(diagnostics).toHaveLength(1);
      expect(diagnostics[0]).toMatchObject({
        code: "SET_VALUE_FAILED",
        severity: "error",
        path: "profile.age.extra",
        context: {
          path: "profile.age.extra",
          reason: "NON_OBJECT_SEGMENT",
          segment: "age",
        },
      });
      expect(typeof diagnostics[0].timestamp).toBe("number");

      consoleError.mockRestore();
      consoleInfo.mockRestore();
    });

    it("emits NULL_ROOT when form._values is null", () => {
      const form = new FormControl({ defaultValues });
      const diagnostics = collectDiagnostics(form);
      form._values = null as unknown as TestValues;

      const ok = form.setFieldValue("name", "Updated");

      expect(ok).toBe(false);
      expect(diagnostics).toHaveLength(1);
      expect(diagnostics[0]).toMatchObject({
        code: "SET_VALUE_FAILED",
        severity: "error",
        path: "name",
        context: {
          path: "name",
          reason: "NULL_ROOT",
        },
      });
    });

    it("emits WRITE_ERROR with cause when writing to a frozen target", () => {
      const form = new FormControl({ defaultValues });
      const diagnostics = collectDiagnostics(form);
      Object.freeze(form._values.profile);

      const ok = form.setFieldValue("profile.age", 40);

      expect(ok).toBe(false);
      expect(diagnostics).toHaveLength(1);
      expect(diagnostics[0]).toMatchObject({
        code: "SET_VALUE_FAILED",
        severity: "error",
        path: "profile.age",
        context: {
          path: "profile.age",
          reason: "WRITE_ERROR",
          segment: "age",
          cause: expect.any(TypeError),
        },
      });
    });

    it("emits SET_VALUE_FAILED from FieldArrayControl.update when write fails", () => {
      const form = new FormControl({ defaultValues });
      const fieldArray = new FieldArrayControl("tags", form);
      const diagnostics = collectDiagnostics(form);
      Object.freeze(form._values);

      const result = fieldArray.insert("c", undefined, { dontValidate: true });

      expect(result).toBeNull();
      expect(diagnostics).toHaveLength(1);
      expect(diagnostics[0]).toMatchObject({
        code: "SET_VALUE_FAILED",
        severity: "error",
        path: "tags",
        context: {
          path: "tags",
          reason: "WRITE_ERROR",
          segment: "tags",
          cause: expect.any(TypeError),
        },
      });
    });
  });

  describe("ARRAY_TARGET_NOT_ARRAY", () => {
    it("emits diagnostic with operation and actualType across array methods and resolvedValue", () => {
      const form = new FormControl({ defaultValues });
      const fieldArray = new FieldArrayControl("notArray", form);
      const diagnostics = collectDiagnostics(form);

      expect(fieldArray.insert("x" as never)).toBeNull();
      expect(fieldArray.remove(0)).toBeNull();
      expect(fieldArray.move(0, 1)).toBeNull();
      expect(fieldArray.swap(0, 1)).toBeNull();
      expect(fieldArray.resolvedValue).toBeNull();

      expect(diagnostics.map((d) => d.code)).toEqual([
        "ARRAY_TARGET_NOT_ARRAY",
        "ARRAY_TARGET_NOT_ARRAY",
        "ARRAY_TARGET_NOT_ARRAY",
        "ARRAY_TARGET_NOT_ARRAY",
        "ARRAY_TARGET_NOT_ARRAY",
      ]);
      expect(diagnostics.map((d) => d.severity)).toEqual([
        "error",
        "error",
        "error",
        "error",
        "error",
      ]);
      expect(diagnostics.map((d) => d.context)).toEqual([
        { path: "notArray", operation: "insert", actualType: "string" },
        { path: "notArray", operation: "remove", actualType: "string" },
        { path: "notArray", operation: "move", actualType: "string" },
        { path: "notArray", operation: "swap", actualType: "string" },
        { path: "notArray", operation: "read", actualType: "string" },
      ]);
    });
  });

  describe("ARRAY_INDEX_OUT_OF_BOUNDS", () => {
    it("emits warn diagnostics for insert, remove, move, and swap", () => {
      const form = new FormControl({ defaultValues });
      const fieldArray = new FieldArrayControl("tags", form);
      const diagnostics = collectDiagnostics(form);

      expect(fieldArray.insert("c", 5)).toBeNull();
      expect(fieldArray.remove(-1)).toBeNull();
      expect(fieldArray.move(0, 5)).toBeNull();
      expect(fieldArray.swap(-1, 1)).toBeNull();

      expect(diagnostics).toEqual([
        expect.objectContaining({
          code: "ARRAY_INDEX_OUT_OF_BOUNDS",
          severity: "warn",
          path: "tags",
          context: { path: "tags", operation: "insert", index: 5, length: 2 },
        }),
        expect.objectContaining({
          code: "ARRAY_INDEX_OUT_OF_BOUNDS",
          severity: "warn",
          path: "tags",
          context: { path: "tags", operation: "remove", index: -1, length: 2 },
        }),
        expect.objectContaining({
          code: "ARRAY_INDEX_OUT_OF_BOUNDS",
          severity: "warn",
          path: "tags",
          context: { path: "tags", operation: "move", index: 0, secondIndex: 5, length: 2 },
        }),
        expect.objectContaining({
          code: "ARRAY_INDEX_OUT_OF_BOUNDS",
          severity: "warn",
          path: "tags",
          context: { path: "tags", operation: "swap", index: -1, secondIndex: 1, length: 2 },
        }),
      ]);
    });
  });

  describe("META_FIELD_UNRESOLVABLE", () => {
    it("emits warn diagnostic when persisting non-default meta for an unresolvable path", () => {
      const form = new FormControl({ defaultValues });
      const diagnostics = collectDiagnostics(form);

      form.setFieldMeta("contacts.9.name", {
        ...DEFAULT_META,
        isDirty: true,
      });

      expect(diagnostics).toHaveLength(1);
      expect(diagnostics[0]).toMatchObject({
        code: "META_FIELD_UNRESOLVABLE",
        severity: "warn",
        path: "contacts.9.name",
        context: { path: "contacts.9.name" },
      });
    });

    it("does not emit false warnings when shrinking an array via setFieldValue", () => {
      const form = new FormControl({ defaultValues });
      const diagnostics = collectDiagnostics(form);
      const removedSubscriber = vi.fn();

      form.subscribeField("contacts.1.name", removedSubscriber);

      // Shrink with validation enabled
      form.setFieldValue("contacts", [{ name: "Only one" }]);
      expect(diagnostics).toHaveLength(0);
      expect(removedSubscriber).toHaveBeenCalledWith({
        value: undefined,
        meta: DEFAULT_META,
      });

      // Reset to 2 items and shrink with dontValidate: true
      form.setFieldValue("contacts", [{ name: "A" }, { name: "B" }], { dontValidate: true });
      removedSubscriber.mockClear();

      form.setFieldValue("contacts", [{ name: "A" }], { dontValidate: true });
      expect(diagnostics).toHaveLength(0);
      expect(removedSubscriber).toHaveBeenCalledWith({
        value: undefined,
        meta: DEFAULT_META,
      });
    });
  });

  describe("ASYNC_VALIDATOR_THREW", () => {
    it("emits warn diagnostic while still parsing thrown error into FieldError", async () => {
      const thrown = new Error("Network timeout");
      const form = new FormControl({
        defaultValues,
        changeAsyncValidators: {
          name: async () => {
            throw thrown;
          },
        },
        blurAsyncValidators: {
          "profile.age": async () => {
            throw "Plain string throw";
          },
        },
      });
      const diagnostics = collectDiagnostics(form);

      const changeErrors = await form.validateAsync("name", "change");
      const blurErrors = await form.validateAsync("profile.age", "blur");

      expect(changeErrors).toHaveLength(1);
      expect(changeErrors[0].message).toBe("Network timeout");
      expect(blurErrors).toHaveLength(1);
      expect(blurErrors[0].message).toBe("Plain string throw");

      expect(diagnostics).toEqual([
        expect.objectContaining({
          code: "ASYNC_VALIDATOR_THREW",
          severity: "warn",
          path: "name",
          context: {
            path: "name",
            cause: "change",
            error: thrown,
          },
        }),
        expect.objectContaining({
          code: "ASYNC_VALIDATOR_THREW",
          severity: "warn",
          path: "profile.age",
          context: {
            path: "profile.age",
            cause: "blur",
            error: "Plain string throw",
          },
        }),
      ]);
    });
  });
});

describe("lazy _devBus emission (zero overhead without observers)", () => {
  it("does not invoke factories when no observer is attached", () => {
    const form = new FormCore({ defaultValues });
    const eventFactory = vi.fn(
      (): FormDevEvent => ({
        type: "diagnostic",
        timestamp: 1,
        diagnostic: {
          code: "META_FIELD_UNRESOLVABLE",
          severity: "warn",
          message: "test",
          path: "contacts.9.name",
          context: { path: "contacts.9.name" },
          timestamp: 1,
        },
      }),
    );
    const diagFactory = vi.fn(() => ({
      code: "META_FIELD_UNRESOLVABLE" as const,
      severity: "warn" as const,
      message: "test",
      path: "contacts.9.name",
      context: { path: "contacts.9.name" },
    }));

    expect(form._hasDevObservers()).toBe(false);

    form._emitDevEvent(eventFactory);
    form._emitDiagnostic(diagFactory);

    expect(eventFactory).not.toHaveBeenCalled();
    expect(diagFactory).not.toHaveBeenCalled();

    const receivedA: FormDevEvent[] = [];
    const receivedB: FormDevEvent[] = [];
    const unsubA = form._devBus.subscribe((e) => receivedA.push(e));
    const unsubB = form._devBus.subscribe((e) => receivedB.push(e));

    expect(form._hasDevObservers()).toBe(true);

    form._emitDiagnostic(diagFactory);

    // Factory invoked once even with multiple observers
    expect(diagFactory).toHaveBeenCalledOnce();
    expect(receivedA).toHaveLength(1);
    expect(receivedB).toHaveLength(1);
    expect(receivedA[0]).toBe(receivedB[0]);

    unsubA();
    unsubB();

    expect(form._hasDevObservers()).toBe(false);

    diagFactory.mockClear();
    form._emitDiagnostic(diagFactory);
    expect(diagFactory).not.toHaveBeenCalled();
  });

  it("skips diagnostic construction and timestamping on failure paths when no observer is attached", async () => {
    const dateNowSpy = vi.spyOn(Date, "now");
    const form = new FormControl({
      defaultValues,
      changeAsyncValidators: {
        name: async () => {
          throw new Error("boom");
        },
      },
    });
    const tagsArray = new FieldArrayControl("tags", form);
    const nonArray = new FieldArrayControl("notArray", form);

    dateNowSpy.mockClear();

    // Trigger all 5 diagnostic paths with 0 observers attached
    form.setFieldValue("profile.age.bad" as "name", "x" as never);
    nonArray.insert("x" as never);
    tagsArray.remove(99);
    form.setFieldMeta("contacts.99.name", { ...DEFAULT_META, isDirty: true });
    await form.validateAsync("name", "change");

    expect(dateNowSpy).not.toHaveBeenCalled();

    dateNowSpy.mockRestore();
  });
});
