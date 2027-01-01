import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_META } from "../constants";
import { FieldArrayControl } from "../FieldArrayControl";
import { FieldControl } from "../FieldControl";
import { FormControl } from "../FormControl";
import { FormCore } from "../FormCore";
import type { FormDevEvent } from "../types";

type TestValues = {
  name: string;
  email: string;
  profile: {
    age: number;
  };
  tags: string[];
  contacts: Array<{ name: string }>;
};

const defaultValues: TestValues = {
  name: "Jane",
  email: "jane@example.com",
  profile: { age: 30 },
  tags: ["a", "b"],
  contacts: [{ name: "Alice" }, { name: "Bob" }],
};

function collectEvents<TFormValues>(form: FormCore<TFormValues>): FormDevEvent[] {
  const events: FormDevEvent[] = [];
  form._devBus.subscribe((event) => events.push(event));
  return events;
}

describe("FormDevEvent lifecycle instrumentation", () => {
  describe("field:value, field:meta, validation:sync, and field:notify:skipped", () => {
    it("emits events in order for setFieldValue with sync validation", () => {
      const form = new FormControl({
        defaultValues,
        changeValidators: {
          name: (value) => (value.length < 3 ? "Too short" : null),
        },
      });
      const events = collectEvents(form);

      form.setFieldValue("name", "Jo", { cause: "user" });

      expect(events.map((e) => e.type)).toEqual(["field:value", "validation:sync", "field:meta"]);

      expect(events[0]).toMatchObject({
        type: "field:value",
        path: "name",
        oldValue: "Jane",
        value: "Jo",
        cause: "user",
        replacedArray: false,
      });

      expect(events[1]).toMatchObject({
        type: "validation:sync",
        path: "name",
        cause: "change",
        errorCount: 1,
      });
      if (events[1].type === "validation:sync") {
        expect(events[1].durationMs).toBeGreaterThanOrEqual(0);
      }

      expect(events[2]).toMatchObject({
        type: "field:meta",
        path: "name",
        fieldId: "name",
        prevMeta: DEFAULT_META,
        nextMeta: expect.objectContaining({
          isTouched: true,
          isDirty: true,
        }),
      });
    });

    it("marks replacedArray true when assigning an array field", () => {
      const form = new FormControl({ defaultValues });
      const events = collectEvents(form);

      form.setFieldValue("tags", ["x"], { dontValidate: true });

      const valueEvent = events.find((e) => e.type === "field:value");
      expect(valueEvent).toMatchObject({
        type: "field:value",
        path: "tags",
        oldValue: ["a", "b"],
        value: ["x"],
        cause: "programmatic",
        replacedArray: true,
      });
    });

    it("emits field:notify:skipped when updateAndNotifyFieldMeta short-circuits on unchanged meta", () => {
      const form = new FormCore({ defaultValues });
      const events = collectEvents(form);

      const updated = form.updateAndNotifyFieldMeta("name", form.getFieldMeta("name"));

      expect(updated).toBe(false);
      expect(events).toEqual([
        expect.objectContaining({
          type: "field:notify:skipped",
          path: "name",
          reason: "unchanged",
        }),
      ]);
    });

    it("emits blur validation lifecycle via FieldControl without spurious cancellation", () => {
      const form = new FormControl({
        defaultValues,
        blurValidators: {
          email: (v) => (v.includes("@") ? null : "Invalid email"),
        },
        blurAsyncValidators: {
          email: async () => null,
        },
        asyncDebounceMs: 100,
      });
      const field = new FieldControl(form, "email");
      const events = collectEvents(form);

      field.handleBlur();

      expect(events.map((e) => e.type)).toEqual([
        "validation:sync",
        "field:meta",
        "validation:async:scheduled",
      ]);
      expect(events[0]).toMatchObject({
        type: "validation:sync",
        path: "email",
        cause: "blur",
        errorCount: 0,
      });
      expect(events[2]).toMatchObject({
        type: "validation:async:scheduled",
        path: "email",
        fieldId: "email",
        cause: "blur",
        debounceMs: 100,
      });

      // Clean up timer
      form.reset();
    });
  });

  describe("field:array events", () => {
    it("emits field:array for insert, remove, move, and swap with accurate args and lengths", () => {
      const form = new FormControl({ defaultValues });
      const fieldArray = new FieldArrayControl("tags", form);
      const events = collectEvents(form);

      fieldArray.insert("c", 1, { dontValidate: true });
      fieldArray.swap(0, 2, { dontValidate: true });
      fieldArray.move(2, 0, { dontValidate: true });
      fieldArray.remove(1, { dontValidate: true });
      // No-ops should not emit
      fieldArray.move(0, 0, { dontValidate: true });
      fieldArray.swap(0, 0, { dontValidate: true });

      const arrayEvents = events.filter((e) => e.type === "field:array");

      expect(arrayEvents).toEqual([
        expect.objectContaining({
          type: "field:array",
          path: "tags",
          operation: "insert",
          args: { index: 1, value: "c" },
          lengthBefore: 2,
          lengthAfter: 3,
        }),
        expect.objectContaining({
          type: "field:array",
          path: "tags",
          operation: "swap",
          args: { indexA: 0, indexB: 2 },
          lengthBefore: 3,
          lengthAfter: 3,
        }),
        expect.objectContaining({
          type: "field:array",
          path: "tags",
          operation: "move",
          args: { fromIndex: 2, toIndex: 0 },
          lengthBefore: 3,
          lengthAfter: 3,
        }),
        expect.objectContaining({
          type: "field:array",
          path: "tags",
          operation: "remove",
          args: { index: 1 },
          lengthBefore: 3,
          lengthAfter: 2,
        }),
      ]);
    });
  });

  describe("async validation lifecycle", () => {
    beforeEach(() => {
      vi.useFakeTimers();
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    it("emits scheduled -> start -> end in order for debounced async validation", async () => {
      const form = new FormControl({
        defaultValues,
        changeAsyncValidators: {
          name: async () => "Taken",
        },
        asyncDebounceMs: 50,
      });
      const events = collectEvents(form);

      form.setFieldValue("name", "Alex");

      expect(events.map((e) => e.type)).toEqual([
        "field:value",
        "field:meta",
        "validation:async:scheduled",
      ]);

      await vi.advanceTimersByTimeAsync(50);

      const asyncEvents = events.filter((e) => e.type.startsWith("validation:async:"));

      expect(asyncEvents.map((e) => e.type)).toEqual([
        "validation:async:scheduled",
        "validation:async:start",
        "validation:async:end",
      ]);
      expect(asyncEvents[0]).toMatchObject({
        type: "validation:async:scheduled",
        path: "name",
        fieldId: "name",
        cause: "change",
        debounceMs: 50,
      });
      expect(asyncEvents[1]).toMatchObject({
        type: "validation:async:start",
        path: "name",
        fieldId: "name",
        cause: "change",
      });
      expect(asyncEvents[2]).toMatchObject({
        type: "validation:async:end",
        path: "name",
        fieldId: "name",
        cause: "change",
        errorCount: 1,
      });
      if (asyncEvents[2].type === "validation:async:end") {
        expect(asyncEvents[2].discardedReason).toBeUndefined();
        expect(asyncEvents[2].durationMs).toBeGreaterThanOrEqual(0);
      }
    });

    it("emits validation:async:cancelled when re-validating during debounce", async () => {
      const form = new FormControl({
        defaultValues,
        changeAsyncValidators: {
          name: async () => null,
        },
        asyncDebounceMs: 100,
      });
      const events = collectEvents(form);

      form.setFieldValue("name", "Al");
      form.setFieldValue("name", "Alex");

      const asyncEvents = events.filter((e) => e.type.startsWith("validation:async:"));
      expect(asyncEvents.map((e) => e.type)).toEqual([
        "validation:async:scheduled",
        "validation:async:cancelled",
        "validation:async:scheduled",
      ]);
      expect(asyncEvents[1]).toMatchObject({
        type: "validation:async:cancelled",
        path: "name",
        fieldId: "name",
        cause: "change",
      });

      await vi.advanceTimersByTimeAsync(100);
    });

    it("emits validation:async:cancelled and aborted validation:async:end when cancelled in flight", async () => {
      let resolveFirst: (value: string | null) => void = () => {};
      let callCount = 0;

      const form = new FormControl({
        defaultValues,
        changeAsyncValidators: {
          name: () => {
            callCount++;
            if (callCount === 1) {
              return new Promise<string | null>((resolve) => {
                resolveFirst = resolve;
              });
            }
            return Promise.resolve(null);
          },
        },
        asyncDebounceMs: 20,
      });
      const events = collectEvents(form);

      form.setFieldValue("name", "First");
      await vi.advanceTimersByTimeAsync(20);

      // Trigger second validation while first is in flight
      form.setFieldValue("name", "Second");
      resolveFirst("Stale error");
      await vi.advanceTimersByTimeAsync(20);

      const asyncEvents = events.filter((e) => e.type.startsWith("validation:async:"));

      expect(asyncEvents.map((e) => e.type)).toEqual([
        "validation:async:scheduled",
        "validation:async:start",
        "validation:async:cancelled",
        "validation:async:scheduled",
        "validation:async:end",
        "validation:async:start",
        "validation:async:end",
      ]);
      expect(asyncEvents[4]).toMatchObject({
        type: "validation:async:end",
        path: "name",
        fieldId: "name",
        cause: "change",
        errorCount: 0,
        discardedReason: "aborted",
      });
      expect(asyncEvents[6]).toMatchObject({
        type: "validation:async:end",
        path: "name",
        fieldId: "name",
        cause: "change",
        errorCount: 0,
      });
      if (asyncEvents[6].type === "validation:async:end") {
        expect(asyncEvents[6].discardedReason).toBeUndefined();
      }
    });

    it("emits field:array before validation:async:cancelled when removing an item with in-flight validation", async () => {
      let resolveValidator: (value: string | null) => void = () => {};
      const form = new FormControl({
        defaultValues,
        changeAsyncValidators: {
          "contacts.[n].name": () =>
            new Promise<string | null>((resolve) => {
              resolveValidator = resolve;
            }),
        },
        asyncDebounceMs: 10,
      });
      const fieldArray = new FieldArrayControl("contacts", form);
      const events = collectEvents(form);

      form.setFieldValue("contacts.0.name", "Alice 2");
      await vi.advanceTimersByTimeAsync(10);
      events.length = 0;

      fieldArray.remove(0, { dontValidate: true });
      resolveValidator("Removed error");
      await vi.runAllTimersAsync();

      expect(events.map((e) => e.type)).toEqual([
        "field:array",
        "validation:async:cancelled",
        "validation:async:end",
      ]);
      expect(events[1]).toMatchObject({
        type: "validation:async:cancelled",
        fieldId: "contacts.:1.name",
        cause: "change",
      });
      expect(events[2]).toMatchObject({
        type: "validation:async:end",
        fieldId: "contacts.:1.name",
        cause: "change",
        discardedReason: "aborted",
      });
    });

    it("emits field-removed discard reason when a field disappears without aborting", async () => {
      let resolveValidator: (value: string | null) => void = () => {};
      const form = new FormControl({
        defaultValues,
        changeAsyncValidators: {
          "contacts.[n].name": () =>
            new Promise<string | null>((resolve) => {
              resolveValidator = resolve;
            }),
        },
      });
      const events = collectEvents(form);

      const spec = form.asyncValidationSpec("change", "contacts.0.name");
      const promise = form._validateAsync(spec, new AbortController());

      // Simulate item disappearing from values without aborting the controller
      form._values.contacts = [];
      resolveValidator("Late error");
      await promise;

      const endEvent = events.find((e) => e.type === "validation:async:end");
      expect(endEvent).toMatchObject({
        type: "validation:async:end",
        path: "contacts.0.name",
        fieldId: "contacts.:1.name",
        cause: "change",
        errorCount: 0,
        discardedReason: "field-removed",
      });
    });
  });

  describe("form:submit and form:reset", () => {
    it("emits form:submit with valid: false and errorFields even without onSubmitFailed", () => {
      const form = new FormControl({
        defaultValues: { ...defaultValues, name: "", email: "bad" },
        changeValidators: {
          name: (v) => (v ? null : "Required"),
        },
        blurValidators: {
          email: (v) => (v.includes("@") ? null : "Invalid"),
        },
      });
      const events = collectEvents(form);

      form.handleSubmit();

      const submitEvent = events.find((e) => e.type === "form:submit");
      expect(submitEvent).toMatchObject({
        type: "form:submit",
        valid: false,
        submitCount: 1,
        errorFields: ["name", "email"],
      });
    });

    it("emits form:submit before form:reset when onSubmit resets the form", () => {
      const form = new FormControl({
        defaultValues,
        onSubmit: ({ form: f }) => {
          f.reset();
        },
      });
      const events = collectEvents(form);

      form.handleSubmit();

      expect(events.map((e) => e.type)).toEqual(["form:submit", "form:reset"]);
      expect(events[0]).toMatchObject({
        type: "form:submit",
        valid: true,
        submitCount: 1,
        errorFields: [],
      });
    });

    it("emits validation:async:cancelled before form:reset when resetting with pending async validations", async () => {
      vi.useFakeTimers();

      const form = new FormControl({
        defaultValues,
        changeAsyncValidators: {
          "contacts.[n].name": () => new Promise(() => {}),
        },
        asyncDebounceMs: 50,
      });
      const events = collectEvents(form);

      form.setFieldValue("contacts.0.name", "Changed");
      events.length = 0;

      form.reset();

      expect(events.map((e) => e.type)).toEqual(["validation:async:cancelled", "form:reset"]);
      expect(events[0]).toMatchObject({
        type: "validation:async:cancelled",
        path: "contacts.0.name",
        fieldId: "contacts.:1.name",
        cause: "change",
      });

      vi.useRealTimers();
    });
  });
});

describe("_getDebugSnapshot", () => {
  it("returns cloned values, formMeta, fields with subscriber counts, validators, and pendingAsync", async () => {
    vi.useFakeTimers();

    let resolveName: (value: string | null) => void = () => {};
    const form = new FormControl({
      defaultValues,
      changeValidators: {
        name: (v) => (v ? null : "Required"),
        email: undefined,
      },
      blurValidators: {
        "contacts.[n].name": (v) => (v ? null : "Required"),
      },
      changeAsyncValidators: {
        name: () =>
          new Promise<string | null>((resolve) => {
            resolveName = resolve;
          }),
        email: async () => null,
      },
      blurAsyncValidators: {
        "profile.age": async () => null,
      },
      asyncDebounceMs: 100,
    });

    const unsubMetaA = form.subscribeFieldMeta("name", () => {});
    const unsubMetaB = form.subscribeFieldMeta("name", () => {});
    const unsubValue = form.subscribeFieldValue("email", () => {});
    const unsubPhantom = form.subscribeFieldMeta("contacts.9.name", () => {});
    unsubPhantom(); // Unsubscribed non-existent field should not pollute snapshot

    // Start one running async validation ("name") and one debouncing ("email")
    form.setFieldValue("name", "Updated");
    await vi.advanceTimersByTimeAsync(100);
    form.setFieldValue("email", "updated@example.com");

    const snapshot = form._getDebugSnapshot();

    // Cloned values & defaultValues
    expect(snapshot.values.name).toBe("Updated");
    expect(snapshot.defaultValues.name).toBe("Jane");
    expect(snapshot.values).not.toBe(form._values);
    expect(snapshot.defaultValues).not.toBe(form._defaultValues);

    // Form meta
    expect(snapshot.formMeta).toEqual({
      isBlurred: false,
      isTouched: true,
      isDirty: true,
      isValidating: true,
      submitCount: 0,
    });

    // Fields
    const byPath = new Map(snapshot.fields.map((f) => [f.path, f]));
    expect(byPath.has("contacts.9.name")).toBe(false);
    expect(byPath.get("name")).toMatchObject({
      path: "name",
      fieldId: "name",
      value: "Updated",
      metaSubscriberCount: 2,
      valueSubscriberCount: 0,
      meta: expect.objectContaining({
        isTouched: true,
        isDirty: true,
        isValidating: true,
      }),
    });
    expect(byPath.get("email")).toMatchObject({
      path: "email",
      fieldId: "email",
      value: "updated@example.com",
      metaSubscriberCount: 0,
      valueSubscriberCount: 1,
    });
    expect(byPath.get("contacts.0.name")).toMatchObject({
      path: "contacts.0.name",
      fieldId: form.fieldIdOf("contacts.0.name"),
      value: "Alice",
      metaSubscriberCount: 0,
      valueSubscriberCount: 0,
    });
    expect(byPath.get("contacts.0.name")?.fieldId).toMatch(/^contacts\.:\d+\.name$/);

    // Validators (undefined keys excluded)
    expect(snapshot.validators).toEqual({
      sync: {
        change: ["name"],
        blur: ["contacts.[n].name"],
      },
      async: {
        change: ["name", "email"],
        blur: ["profile.age"],
      },
    });

    // Pending async (debouncing + running)
    expect(snapshot.pendingAsync).toEqual([
      {
        path: "email",
        fieldId: "email",
        cause: "change",
        status: "debouncing",
      },
      {
        path: "name",
        fieldId: "name",
        cause: "change",
        status: "running",
      },
    ]);

    // Finish pending async validations and verify snapshot clears pendingAsync
    resolveName(null);
    await vi.advanceTimersByTimeAsync(100);

    const afterSnapshot = form._getDebugSnapshot();
    expect(afterSnapshot.pendingAsync).toEqual([]);
    expect(afterSnapshot.formMeta.isValidating).toBe(false);

    unsubMetaA();
    unsubMetaB();
    unsubValue();
    vi.useRealTimers();
  });

  it("works directly on FormCore base instances", () => {
    const core = new FormCore({ defaultValues });
    const unsubMeta = core.subscribeFieldMeta("name", () => {});
    const unsubValue = core.subscribeFieldValue("email", () => {});

    const snapshot = core._getDebugSnapshot();

    expect(snapshot.values).toEqual(defaultValues);
    expect(snapshot.fields.find((f) => f.path === "name")).toMatchObject({
      path: "name",
      fieldId: "name",
      value: "Jane",
      metaSubscriberCount: 1,
      valueSubscriberCount: 0,
    });
    expect(snapshot.fields.find((f) => f.path === "email")).toMatchObject({
      path: "email",
      fieldId: "email",
      value: "jane@example.com",
      metaSubscriberCount: 0,
      valueSubscriberCount: 1,
    });

    unsubMeta();
    unsubValue();
  });
});

describe("zero-overhead guards without dev observers", () => {
  it("never calls performance.now or Date.now across full lifecycle when no observer is attached", async () => {
    vi.useFakeTimers();

    const perfNowSpy = vi.spyOn(performance, "now");
    const dateNowSpy = vi.spyOn(Date, "now");

    const form = new FormControl({
      defaultValues,
      changeValidators: {
        name: () => null,
      },
      changeAsyncValidators: {
        name: async () => null,
      },
      asyncDebounceMs: 50,
    });
    const fieldArray = new FieldArrayControl("tags", form);

    perfNowSpy.mockClear();
    dateNowSpy.mockClear();

    form.setFieldValue("name", "First");
    form.setFieldValue("name", "Second");
    await vi.advanceTimersByTimeAsync(50);
    fieldArray.insert("c");
    fieldArray.swap(0, 1);
    fieldArray.move(1, 0);
    fieldArray.remove(0);
    form.updateAndNotifyFieldMeta("name", form.getFieldMeta("name"));
    form.handleSubmit();
    form.reset();

    expect(perfNowSpy).not.toHaveBeenCalled();
    expect(dateNowSpy).not.toHaveBeenCalled();

    perfNowSpy.mockRestore();
    dateNowSpy.mockRestore();
    vi.useRealTimers();
  });
});
