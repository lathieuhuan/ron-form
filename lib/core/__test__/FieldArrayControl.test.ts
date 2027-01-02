import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_CHANGE_CAUSE, DEFAULT_META } from "../constants";
import { FieldArrayControl } from "../FieldArrayControl";
import { FormControl } from "../FormControl";
import { RonFormError } from "../RonFormError";
import * as objectUtils from "../utils/object";

type FormValues = {
  tags: string[];
  contacts: { name: string; email: string }[];
  notArray: string;
};

const defaultValues: FormValues = {
  tags: [],
  contacts: [],
  notArray: "",
};

describe("FieldArrayControl", () => {
  describe("constructor", () => {
    it("stores the form and field name", () => {
      const form = new FormControl({ defaultValues });
      const fieldArray = new FieldArrayControl("tags", form);

      expect(fieldArray.form).toBe(form);
      expect(fieldArray.name).toBe("tags");
    });
  });

  describe("value", () => {
    it("returns the current array value from the form", () => {
      const form = new FormControl({ defaultValues });
      const fieldArray = new FieldArrayControl("tags", form);

      form.setFieldValue("tags", ["a", "b"], { dontValidate: true });

      expect(fieldArray.getValue()).toEqual(["a", "b"]);
    });
  });

  describe("insert", () => {
    it("appends to the end when index is omitted", () => {
      const form = new FormControl({ defaultValues });
      const fieldArray = new FieldArrayControl("tags", form);

      form.setFieldValue("tags", ["a"], { dontValidate: true });

      const result = fieldArray.insert("b", undefined, { dontValidate: true });

      expect(result).toEqual(["a", "b"]);
      expect(form.getFieldValue("tags")).toEqual(["a", "b"]);
    });

    it("inserts at the specified index", () => {
      const form = new FormControl({ defaultValues });
      const fieldArray = new FieldArrayControl("tags", form);

      form.setFieldValue("tags", ["a", "c"], { dontValidate: true });

      const result = fieldArray.insert("b", 1, { dontValidate: true });

      expect(result).toEqual(["a", "b", "c"]);
      expect(form.getFieldValue("tags")).toEqual(["a", "b", "c"]);
    });

    it("initializes an empty array when the field value is null or undefined", () => {
      const form = new FormControl({ defaultValues });
      const fieldArray = new FieldArrayControl("tags", form);

      (form._values as { tags: string[] | null }).tags = null;

      const nullResult = fieldArray.insert("first", undefined, {
        dontValidate: true,
      });

      expect(nullResult).toEqual(["first"]);
      expect(form.getFieldValue("tags")).toEqual(["first"]);

      (form._values as { tags: string[] | undefined }).tags = undefined;

      const undefinedResult = fieldArray.insert("second", undefined, {
        dontValidate: true,
      });

      expect(undefinedResult).toEqual(["second"]);
      expect(form.getFieldValue("tags")).toEqual(["second"]);
    });

    it("returns null when the current value is not an array", () => {
      const form = new FormControl({ defaultValues });
      const fieldArray = new FieldArrayControl("notArray", form);

      const result = fieldArray.insert("value" as never, undefined, {
        dontValidate: true,
      });

      expect(result).toBeNull();
      expect(form.getFieldValue("notArray")).toBe("");
    });

    it("returns null when the index is out of bounds", () => {
      const form = new FormControl({ defaultValues });
      const fieldArray = new FieldArrayControl("tags", form);

      form.setFieldValue("tags", ["a"], { dontValidate: true });

      expect(fieldArray.insert("b", -1, { dontValidate: true })).toBeNull();
      expect(fieldArray.insert("b", 2, { dontValidate: true })).toBeNull();
      expect(form.getFieldValue("tags")).toEqual(["a"]);
    });

    it("returns null when the field path cannot be set", () => {
      const form = new FormControl({ defaultValues });
      const fieldArray = new FieldArrayControl("tags", form);
      const setSpy = vi.spyOn(objectUtils, "set").mockReturnValue({
        ok: false,
        reason: "WRITE_ERROR",
        segment: "tags",
      });

      const result = fieldArray.insert("a", undefined, { dontValidate: true });

      expect(result).toBeNull();
      setSpy.mockRestore();
    });

    it("notifies the array field value subscriber when dontValidate is enabled", () => {
      const subscriber = vi.fn();
      const form = new FormControl({
        defaultValues,
        valueSubscribers: {
          tags: subscriber,
        },
      });
      const fieldArray = new FieldArrayControl("tags", form);

      fieldArray.insert("a", undefined, { dontValidate: true });

      expect(subscriber).toHaveBeenCalledOnce();
      expect(subscriber).toHaveBeenCalledWith({
        value: ["a"],
        oldValue: [],
        form,
        cause: DEFAULT_CHANGE_CAUSE,
      });
    });

    it("notifies nested field subscribers when inserting an object item with dontValidate", () => {
      const nameSubscriber = vi.fn();
      const emailSubscriber = vi.fn();
      const form = new FormControl({
        defaultValues,
        valueSubscribers: {
          "contacts.0.name": nameSubscriber,
          "contacts.0.email": emailSubscriber,
        },
      });
      const fieldArray = new FieldArrayControl("contacts", form);

      fieldArray.insert({ name: "Jane", email: "jane@example.com" }, undefined, {
        dontValidate: true,
      });

      expect(nameSubscriber).toHaveBeenCalledOnce();
      expect(emailSubscriber).toHaveBeenCalledOnce();
    });

    it("marks the array field as touched and dirty by default", () => {
      const form = new FormControl({ defaultValues });
      const fieldArray = new FieldArrayControl("tags", form);

      fieldArray.insert("a");

      expect(form.getFieldMeta("tags")).toEqual({
        ...DEFAULT_META,
        isBlurred: false,
        isTouched: true,
        isDirty: true,
        isValidating: false,
      });
    });

    it("runs change validators on the array field", () => {
      const validator = vi.fn(() => "At least one tag is required");
      const form = new FormControl({
        defaultValues,
        changeValidators: {
          tags: validator,
        },
      });
      const fieldArray = new FieldArrayControl("tags", form);

      fieldArray.insert("a");

      expect(validator).toHaveBeenCalledWith(["a"], form);
      expect(form.getFieldErrorMap("tags").change).toEqual([
        {
          path: "tags",
          type: "change",
          message: "At least one tag is required",
          meta: {},
        },
      ]);
    });

    it("notifies the array field value subscriber after validation", () => {
      const subscriber = vi.fn();
      const form = new FormControl({
        defaultValues,
        valueSubscribers: {
          tags: subscriber,
        },
      });
      const fieldArray = new FieldArrayControl("tags", form);

      fieldArray.insert("a");

      expect(subscriber).toHaveBeenCalledOnce();
      expect(subscriber).toHaveBeenCalledWith({
        value: ["a"],
        oldValue: [],
        form,
        cause: DEFAULT_CHANGE_CAUSE,
      });
    });

    it("respects a custom cause option", () => {
      const subscriber = vi.fn();
      const form = new FormControl({
        defaultValues,
        valueSubscribers: {
          tags: subscriber,
        },
      });
      const fieldArray = new FieldArrayControl("tags", form);

      fieldArray.insert("a", undefined, { dontValidate: true, cause: "user" });

      expect(subscriber).toHaveBeenCalledWith(
        expect.objectContaining({
          cause: "user",
        }),
      );
    });

    describe("async validation", () => {
      beforeEach(() => {
        vi.useFakeTimers();
      });

      afterEach(() => {
        vi.useRealTimers();
      });

      it("schedules async validation when sync validation passes", async () => {
        const asyncValidator = vi.fn(async () => "Async error");
        const form = new FormControl({
          defaultValues,
          changeAsyncValidators: {
            tags: asyncValidator,
          },
          asyncDebounceMs: 100,
        });
        const fieldArray = new FieldArrayControl("tags", form);

        fieldArray.insert("a");

        expect(asyncValidator).not.toHaveBeenCalled();

        await vi.advanceTimersByTimeAsync(100);

        expect(asyncValidator).toHaveBeenCalledWith(["a"], form);
      });

      it("does not schedule async validation when sync validation fails", async () => {
        const asyncValidator = vi.fn(async () => "Async error");
        const form = new FormControl({
          defaultValues,
          changeValidators: {
            tags: () => "Sync error",
          },
          changeAsyncValidators: {
            tags: asyncValidator,
          },
          asyncDebounceMs: 100,
        });
        const fieldArray = new FieldArrayControl("tags", form);

        fieldArray.insert("a");
        await vi.advanceTimersByTimeAsync(100);

        expect(asyncValidator).not.toHaveBeenCalled();
      });

      it("cancels pending debounced async validation when sync validation fails", async () => {
        const debounceMs = 100;
        const asyncValidator = vi.fn(async () => "Async error");
        const form = new FormControl({
          defaultValues,
          changeValidators: {
            tags: (value) => (value.length > 1 ? "Too many tags" : null),
          },
          changeAsyncValidators: {
            tags: asyncValidator,
          },
          asyncDebounceMs: debounceMs,
        });
        const fieldArray = new FieldArrayControl("tags", form);

        fieldArray.insert("a");
        await vi.advanceTimersByTimeAsync(debounceMs / 2);

        fieldArray.insert("b");
        await vi.advanceTimersByTimeAsync(debounceMs);

        expect(asyncValidator).not.toHaveBeenCalled();
        expect(form.getFieldErrorMap("tags").changeAsync).toEqual([]);
      });

      it("aborts in-flight async validation when sync validation fails", async () => {
        const debounceMs = 100;
        let resolveValidator: (value: string | null) => void = () => {};
        const asyncValidator = vi.fn(
          () =>
            new Promise<string | null>((resolve) => {
              resolveValidator = resolve;
            }),
        );
        const form = new FormControl({
          defaultValues,
          changeValidators: {
            tags: (value) => (value.length > 1 ? "Too many tags" : null),
          },
          changeAsyncValidators: {
            tags: asyncValidator,
          },
          asyncDebounceMs: debounceMs,
        });
        const fieldArray = new FieldArrayControl("tags", form);

        fieldArray.insert("a");
        await vi.advanceTimersByTimeAsync(debounceMs);

        expect(form.getFieldMeta("tags").isValidating).toBe(true);
        expect(form.meta.get().isValidating).toBe(true);

        fieldArray.insert("b");

        expect(form.getFieldMeta("tags").isValidating).toBe(false);
        expect(form.meta.get().isValidating).toBe(false);

        resolveValidator("Stale async error");
        await vi.runAllTimersAsync();

        expect(form.getFieldErrorMap("tags").changeAsync).toEqual([]);
        expect(form.getFieldMeta("tags").isValidating).toBe(false);
        expect(form.meta.get().isValidating).toBe(false);
      });

      it("cancels pending debounced and aborts in-flight async validation when dontValidate is enabled", async () => {
        const debounceMs = 100;
        let resolveValidator: (value: string | null) => void = () => {};
        const asyncValidator = vi.fn(
          () =>
            new Promise<string | null>((resolve) => {
              resolveValidator = resolve;
            }),
        );
        const form = new FormControl({
          defaultValues,
          changeAsyncValidators: {
            tags: asyncValidator,
          },
          asyncDebounceMs: debounceMs,
        });
        const fieldArray = new FieldArrayControl("tags", form);

        // Cancel during debounce
        fieldArray.insert("a");
        await vi.advanceTimersByTimeAsync(debounceMs / 2);
        fieldArray.insert("b", undefined, { dontValidate: true });
        await vi.advanceTimersByTimeAsync(debounceMs);

        expect(asyncValidator).not.toHaveBeenCalled();

        // Abort in-flight
        fieldArray.insert("c");
        await vi.advanceTimersByTimeAsync(debounceMs);

        expect(asyncValidator).toHaveBeenCalledOnce();
        expect(form.getFieldMeta("tags").isValidating).toBe(true);
        expect(form.meta.get().isValidating).toBe(true);

        fieldArray.insert("d", undefined, { dontValidate: true });

        expect(form.getFieldMeta("tags").isValidating).toBe(false);
        expect(form.meta.get().isValidating).toBe(false);

        resolveValidator("Stale async error");
        await vi.runAllTimersAsync();

        expect(form.getFieldErrorMap("tags").changeAsync).toEqual([]);
        expect(form.getFieldMeta("tags").isValidating).toBe(false);
        expect(form.meta.get().isValidating).toBe(false);
      });
    });
  });

  describe("remove", () => {
    it("removes the item at the specified index", () => {
      const form = new FormControl({ defaultValues });
      const fieldArray = new FieldArrayControl("tags", form);

      form.setFieldValue("tags", ["a", "b", "c"], { dontValidate: true });

      const result = fieldArray.remove(1, { dontValidate: true });

      expect(result).toEqual(["a", "c"]);
      expect(form.getFieldValue("tags")).toEqual(["a", "c"]);
    });

    it("removes the first item", () => {
      const form = new FormControl({ defaultValues });
      const fieldArray = new FieldArrayControl("tags", form);

      form.setFieldValue("tags", ["a", "b"], { dontValidate: true });

      const result = fieldArray.remove(0, { dontValidate: true });

      expect(result).toEqual(["b"]);
      expect(form.getFieldValue("tags")).toEqual(["b"]);
    });

    it("removes the last item", () => {
      const form = new FormControl({ defaultValues });
      const fieldArray = new FieldArrayControl("tags", form);

      form.setFieldValue("tags", ["a", "b"], { dontValidate: true });

      const result = fieldArray.remove(1, { dontValidate: true });

      expect(result).toEqual(["a"]);
      expect(form.getFieldValue("tags")).toEqual(["a"]);
    });

    it("returns null when the current value is not an array", () => {
      const form = new FormControl({ defaultValues });
      const fieldArray = new FieldArrayControl("notArray", form);

      const result = fieldArray.remove(0, { dontValidate: true });

      expect(result).toBeNull();
      expect(form.getFieldValue("notArray")).toBe("");
    });

    it("returns null when the index is out of bounds", () => {
      const form = new FormControl({ defaultValues });
      const fieldArray = new FieldArrayControl("tags", form);

      form.setFieldValue("tags", ["a"], { dontValidate: true });

      expect(fieldArray.remove(-1, { dontValidate: true })).toBeNull();
      expect(fieldArray.remove(1, { dontValidate: true })).toBeNull();
      expect(form.getFieldValue("tags")).toEqual(["a"]);
    });

    it("returns null when the field path cannot be set", () => {
      const form = new FormControl({ defaultValues });
      const fieldArray = new FieldArrayControl("tags", form);

      form.setFieldValue("tags", ["a"], { dontValidate: true });

      const setSpy = vi.spyOn(objectUtils, "set").mockReturnValue({
        ok: false,
        reason: "WRITE_ERROR",
        segment: "tags",
      });

      const result = fieldArray.remove(0, { dontValidate: true });

      expect(result).toBeNull();
      setSpy.mockRestore();
    });

    it("notifies the array field value subscriber when dontValidate is enabled", () => {
      const subscriber = vi.fn();
      const form = new FormControl({
        defaultValues,
        valueSubscribers: {
          tags: subscriber,
        },
      });
      const fieldArray = new FieldArrayControl("tags", form);

      form.setFieldValue("tags", ["a", "b"], { dontValidate: true });
      subscriber.mockClear();

      fieldArray.remove(1, { dontValidate: true });

      expect(subscriber).toHaveBeenCalledOnce();
      expect(subscriber).toHaveBeenCalledWith({
        value: ["a"],
        oldValue: ["a", "b"],
        form,
        cause: DEFAULT_CHANGE_CAUSE,
      });
    });

    it("notifies nested field subscribers when removing an object item with dontValidate", () => {
      const nameSubscriber = vi.fn();
      const emailSubscriber = vi.fn();
      const form = new FormControl({
        defaultValues,
        valueSubscribers: {
          "contacts.0.name": nameSubscriber,
          "contacts.0.email": emailSubscriber,
        },
      });
      const fieldArray = new FieldArrayControl("contacts", form);

      form.setFieldValue("contacts", [{ name: "Jane", email: "jane@example.com" }], {
        dontValidate: true,
      });
      nameSubscriber.mockClear();
      emailSubscriber.mockClear();

      fieldArray.remove(0, { dontValidate: true });

      expect(nameSubscriber).toHaveBeenCalledOnce();
      expect(emailSubscriber).toHaveBeenCalledOnce();
    });

    it("marks the array field as touched and dirty by default", () => {
      const form = new FormControl({ defaultValues });
      const fieldArray = new FieldArrayControl("tags", form);

      form.setFieldValue("tags", ["a", "b"], { dontValidate: true });

      fieldArray.remove(0);

      expect(form.getFieldMeta("tags")).toEqual({
        ...DEFAULT_META,
        isBlurred: false,
        isTouched: true,
        isDirty: true,
        isValidating: false,
      });
    });

    it("runs change validators on the array field", () => {
      const validator = vi.fn(() => "At least one tag is required");
      const form = new FormControl({
        defaultValues,
        changeValidators: {
          tags: validator,
        },
      });
      const fieldArray = new FieldArrayControl("tags", form);

      form.setFieldValue("tags", ["a"], { dontValidate: true });

      fieldArray.remove(0);

      expect(validator).toHaveBeenCalledWith([], form);
      expect(form.getFieldErrorMap("tags").change).toEqual([
        {
          path: "tags",
          type: "change",
          message: "At least one tag is required",
          meta: {},
        },
      ]);
    });

    it("notifies the array field value subscriber after validation", () => {
      const subscriber = vi.fn();
      const form = new FormControl({
        defaultValues,
        valueSubscribers: {
          tags: subscriber,
        },
      });
      const fieldArray = new FieldArrayControl("tags", form);

      form.setFieldValue("tags", ["a", "b"], { dontValidate: true });
      subscriber.mockClear();

      fieldArray.remove(1);

      expect(subscriber).toHaveBeenCalledOnce();
      expect(subscriber).toHaveBeenCalledWith({
        value: ["a"],
        oldValue: ["a", "b"],
        form,
        cause: DEFAULT_CHANGE_CAUSE,
      });
    });

    it("respects a custom cause option", () => {
      const subscriber = vi.fn();
      const form = new FormControl({
        defaultValues,
        valueSubscribers: {
          tags: subscriber,
        },
      });
      const fieldArray = new FieldArrayControl("tags", form);

      form.setFieldValue("tags", ["a", "b"], { dontValidate: true });
      subscriber.mockClear();

      fieldArray.remove(1, { dontValidate: true, cause: "user" });

      expect(subscriber).toHaveBeenCalledWith(
        expect.objectContaining({
          cause: "user",
        }),
      );
    });

    describe("async validation", () => {
      beforeEach(() => {
        vi.useFakeTimers();
      });

      afterEach(() => {
        vi.useRealTimers();
      });

      it("schedules async validation when sync validation passes", async () => {
        const asyncValidator = vi.fn(async () => "Async error");
        const form = new FormControl({
          defaultValues,
          changeAsyncValidators: {
            tags: asyncValidator,
          },
          asyncDebounceMs: 100,
        });
        const fieldArray = new FieldArrayControl("tags", form);

        form.setFieldValue("tags", ["a"], { dontValidate: true });

        fieldArray.remove(0);

        expect(asyncValidator).not.toHaveBeenCalled();

        await vi.advanceTimersByTimeAsync(100);

        expect(asyncValidator).toHaveBeenCalledWith([], form);
      });

      it("does not schedule async validation when sync validation fails", async () => {
        const asyncValidator = vi.fn(async () => "Async error");
        const form = new FormControl({
          defaultValues,
          changeValidators: {
            tags: () => "Sync error",
          },
          changeAsyncValidators: {
            tags: asyncValidator,
          },
          asyncDebounceMs: 100,
        });
        const fieldArray = new FieldArrayControl("tags", form);

        form.setFieldValue("tags", ["a"], { dontValidate: true });

        fieldArray.remove(0);
        await vi.advanceTimersByTimeAsync(100);

        expect(asyncValidator).not.toHaveBeenCalled();
      });
    });
  });

  describe("swap", () => {
    it("swaps two items at the specified indices", () => {
      const form = new FormControl({ defaultValues });
      const fieldArray = new FieldArrayControl("tags", form);

      form.setFieldValue("tags", ["a", "b", "c"], { dontValidate: true });

      const result = fieldArray.swap(0, 2, { dontValidate: true });

      expect(result).toEqual(["c", "b", "a"]);
      expect(form.getFieldValue("tags")).toEqual(["c", "b", "a"]);
    });

    it("returns the current value when both indices are equal", () => {
      const form = new FormControl({ defaultValues });
      const fieldArray = new FieldArrayControl("tags", form);

      form.setFieldValue("tags", ["a", "b"], { dontValidate: true });

      const result = fieldArray.swap(1, 1, { dontValidate: true });

      expect(result).toEqual(["a", "b"]);
      expect(form.getFieldValue("tags")).toEqual(["a", "b"]);
    });

    it("returns null when the current value is not an array", () => {
      const form = new FormControl({ defaultValues });
      const fieldArray = new FieldArrayControl("notArray", form);

      const result = fieldArray.swap(0, 1, { dontValidate: true });

      expect(result).toBeNull();
      expect(form.getFieldValue("notArray")).toBe("");
    });

    it("returns null when either index is out of bounds", () => {
      const form = new FormControl({ defaultValues });
      const fieldArray = new FieldArrayControl("tags", form);

      form.setFieldValue("tags", ["a", "b"], { dontValidate: true });

      expect(fieldArray.swap(-1, 0, { dontValidate: true })).toBeNull();
      expect(fieldArray.swap(0, 2, { dontValidate: true })).toBeNull();
      expect(form.getFieldValue("tags")).toEqual(["a", "b"]);
    });

    it("returns null when the field path cannot be set", () => {
      const form = new FormControl({ defaultValues });
      const fieldArray = new FieldArrayControl("tags", form);

      form.setFieldValue("tags", ["a", "b"], { dontValidate: true });

      const setSpy = vi.spyOn(objectUtils, "set").mockReturnValue({
        ok: false,
        reason: "WRITE_ERROR",
        segment: "tags",
      });

      const result = fieldArray.swap(0, 1, { dontValidate: true });

      expect(result).toBeNull();
      setSpy.mockRestore();
    });

    it("notifies the array field value subscriber when dontValidate is enabled", () => {
      const subscriber = vi.fn();
      const form = new FormControl({
        defaultValues,
        valueSubscribers: {
          tags: subscriber,
        },
      });
      const fieldArray = new FieldArrayControl("tags", form);

      form.setFieldValue("tags", ["a", "b", "c"], { dontValidate: true });
      subscriber.mockClear();

      fieldArray.swap(0, 2, { dontValidate: true });

      expect(subscriber).toHaveBeenCalledOnce();
      expect(subscriber).toHaveBeenCalledWith({
        value: ["c", "b", "a"],
        oldValue: ["a", "b", "c"],
        form,
        cause: DEFAULT_CHANGE_CAUSE,
      });
    });

    it("notifies nested field subscribers for both swapped object items with dontValidate", () => {
      const name0Subscriber = vi.fn();
      const name1Subscriber = vi.fn();
      const form = new FormControl({
        defaultValues,
        valueSubscribers: {
          "contacts.0.name": name0Subscriber,
          "contacts.1.name": name1Subscriber,
        },
      });
      const fieldArray = new FieldArrayControl("contacts", form);

      form.setFieldValue(
        "contacts",
        [
          { name: "Jane", email: "jane@example.com" },
          { name: "John", email: "john@example.com" },
        ],
        { dontValidate: true },
      );
      name0Subscriber.mockClear();
      name1Subscriber.mockClear();

      fieldArray.swap(0, 1, { dontValidate: true });

      expect(name0Subscriber).toHaveBeenCalledOnce();
      expect(name1Subscriber).toHaveBeenCalledOnce();
    });

    it("marks the array field as touched and dirty by default", () => {
      const form = new FormControl({ defaultValues });
      const fieldArray = new FieldArrayControl("tags", form);

      form.setFieldValue("tags", ["a", "b"], { dontValidate: true });

      fieldArray.swap(0, 1);

      expect(form.getFieldMeta("tags")).toEqual({
        ...DEFAULT_META,
        isBlurred: false,
        isTouched: true,
        isDirty: true,
        isValidating: false,
      });
    });

    it("runs change validators on the array field", () => {
      const validator = vi.fn(() => "Invalid order");
      const form = new FormControl({
        defaultValues,
        changeValidators: {
          tags: validator,
        },
      });
      const fieldArray = new FieldArrayControl("tags", form);

      form.setFieldValue("tags", ["a", "b"], { dontValidate: true });

      fieldArray.swap(0, 1);

      expect(validator).toHaveBeenCalledWith(["b", "a"], form);
      expect(form.getFieldErrorMap("tags").change).toEqual([
        {
          path: "tags",
          type: "change",
          message: "Invalid order",
          meta: {},
        },
      ]);
    });

    it("notifies the array field value subscriber after validation", () => {
      const subscriber = vi.fn();
      const form = new FormControl({
        defaultValues,
        valueSubscribers: {
          tags: subscriber,
        },
      });
      const fieldArray = new FieldArrayControl("tags", form);

      form.setFieldValue("tags", ["a", "b"], { dontValidate: true });
      subscriber.mockClear();

      fieldArray.swap(0, 1);

      expect(subscriber).toHaveBeenCalledOnce();
      expect(subscriber).toHaveBeenCalledWith({
        value: ["b", "a"],
        oldValue: ["a", "b"],
        form,
        cause: DEFAULT_CHANGE_CAUSE,
      });
    });

    it("respects a custom cause option", () => {
      const subscriber = vi.fn();
      const form = new FormControl({
        defaultValues,
        valueSubscribers: {
          tags: subscriber,
        },
      });
      const fieldArray = new FieldArrayControl("tags", form);

      form.setFieldValue("tags", ["a", "b"], { dontValidate: true });
      subscriber.mockClear();

      fieldArray.swap(0, 1, { dontValidate: true, cause: "user" });

      expect(subscriber).toHaveBeenCalledWith(
        expect.objectContaining({
          cause: "user",
        }),
      );
    });

    describe("async validation", () => {
      beforeEach(() => {
        vi.useFakeTimers();
      });

      afterEach(() => {
        vi.useRealTimers();
      });

      it("schedules async validation when sync validation passes", async () => {
        const asyncValidator = vi.fn(async () => "Async error");
        const form = new FormControl({
          defaultValues,
          changeAsyncValidators: {
            tags: asyncValidator,
          },
          asyncDebounceMs: 100,
        });
        const fieldArray = new FieldArrayControl("tags", form);

        form.setFieldValue("tags", ["a", "b"], { dontValidate: true });

        fieldArray.swap(0, 1);

        expect(asyncValidator).not.toHaveBeenCalled();

        await vi.advanceTimersByTimeAsync(100);

        expect(asyncValidator).toHaveBeenCalledWith(["b", "a"], form);
      });

      it("does not schedule async validation when sync validation fails", async () => {
        const asyncValidator = vi.fn(async () => "Async error");
        const form = new FormControl({
          defaultValues,
          changeValidators: {
            tags: () => "Sync error",
          },
          changeAsyncValidators: {
            tags: asyncValidator,
          },
          asyncDebounceMs: 100,
        });
        const fieldArray = new FieldArrayControl("tags", form);

        form.setFieldValue("tags", ["a", "b"], { dontValidate: true });

        fieldArray.swap(0, 1);
        await vi.advanceTimersByTimeAsync(100);

        expect(asyncValidator).not.toHaveBeenCalled();
      });
    });
  });

  describe("move", () => {
    it("moves an item forward in the array", () => {
      const form = new FormControl({ defaultValues });
      const fieldArray = new FieldArrayControl("tags", form);

      form.setFieldValue("tags", ["a", "b", "c"], { dontValidate: true });

      const result = fieldArray.move(0, 2, { dontValidate: true });

      expect(result).toEqual(["b", "c", "a"]);
      expect(form.getFieldValue("tags")).toEqual(["b", "c", "a"]);
    });

    it("moves an item backward in the array", () => {
      const form = new FormControl({ defaultValues });
      const fieldArray = new FieldArrayControl("tags", form);

      form.setFieldValue("tags", ["a", "b", "c"], { dontValidate: true });

      const result = fieldArray.move(2, 0, { dontValidate: true });

      expect(result).toEqual(["c", "a", "b"]);
      expect(form.getFieldValue("tags")).toEqual(["c", "a", "b"]);
    });

    it("returns the current value when both indices are equal", () => {
      const form = new FormControl({ defaultValues });
      const fieldArray = new FieldArrayControl("tags", form);

      form.setFieldValue("tags", ["a", "b"], { dontValidate: true });

      const result = fieldArray.move(1, 1, { dontValidate: true });

      expect(result).toEqual(["a", "b"]);
      expect(form.getFieldValue("tags")).toEqual(["a", "b"]);
    });

    it("returns null when the current value is not an array", () => {
      const form = new FormControl({ defaultValues });
      const fieldArray = new FieldArrayControl("notArray", form);

      const result = fieldArray.move(0, 1, { dontValidate: true });

      expect(result).toBeNull();
      expect(form.getFieldValue("notArray")).toBe("");
    });

    it("returns null when either index is out of bounds", () => {
      const form = new FormControl({ defaultValues });
      const fieldArray = new FieldArrayControl("tags", form);

      form.setFieldValue("tags", ["a", "b"], { dontValidate: true });

      expect(fieldArray.move(-1, 0, { dontValidate: true })).toBeNull();
      expect(fieldArray.move(0, 2, { dontValidate: true })).toBeNull();
      expect(form.getFieldValue("tags")).toEqual(["a", "b"]);
    });

    it("returns null when the field path cannot be set", () => {
      const form = new FormControl({ defaultValues });
      const fieldArray = new FieldArrayControl("tags", form);

      form.setFieldValue("tags", ["a", "b", "c"], { dontValidate: true });

      const setSpy = vi.spyOn(objectUtils, "set").mockReturnValue({
        ok: false,
        reason: "WRITE_ERROR",
        segment: "tags",
      });

      const result = fieldArray.move(0, 2, { dontValidate: true });

      expect(result).toBeNull();
      setSpy.mockRestore();
    });

    it("notifies the array field value subscriber when dontValidate is enabled", () => {
      const subscriber = vi.fn();
      const form = new FormControl({
        defaultValues,
        valueSubscribers: {
          tags: subscriber,
        },
      });
      const fieldArray = new FieldArrayControl("tags", form);

      form.setFieldValue("tags", ["a", "b", "c"], { dontValidate: true });
      subscriber.mockClear();

      fieldArray.move(0, 2, { dontValidate: true });

      expect(subscriber).toHaveBeenCalledOnce();
      expect(subscriber).toHaveBeenCalledWith({
        value: ["b", "c", "a"],
        oldValue: ["a", "b", "c"],
        form,
        cause: DEFAULT_CHANGE_CAUSE,
      });
    });

    it("notifies nested field subscribers for all affected object items with dontValidate", () => {
      const name0Subscriber = vi.fn();
      const name1Subscriber = vi.fn();
      const name2Subscriber = vi.fn();
      const form = new FormControl({
        defaultValues,
        valueSubscribers: {
          "contacts.0.name": name0Subscriber,
          "contacts.1.name": name1Subscriber,
          "contacts.2.name": name2Subscriber,
        },
      });
      const fieldArray = new FieldArrayControl("contacts", form);

      form.setFieldValue(
        "contacts",
        [
          { name: "A", email: "a@example.com" },
          { name: "B", email: "b@example.com" },
          { name: "C", email: "c@example.com" },
        ],
        { dontValidate: true },
      );
      name0Subscriber.mockClear();
      name1Subscriber.mockClear();
      name2Subscriber.mockClear();

      fieldArray.move(0, 2, { dontValidate: true });

      expect(name0Subscriber).toHaveBeenCalledOnce();
      expect(name1Subscriber).toHaveBeenCalledOnce();
      expect(name2Subscriber).toHaveBeenCalledOnce();
    });

    it("marks the array field as touched and dirty by default", () => {
      const form = new FormControl({ defaultValues });
      const fieldArray = new FieldArrayControl("tags", form);

      form.setFieldValue("tags", ["a", "b", "c"], { dontValidate: true });

      fieldArray.move(0, 2);

      expect(form.getFieldMeta("tags")).toEqual({
        ...DEFAULT_META,
        isBlurred: false,
        isTouched: true,
        isDirty: true,
        isValidating: false,
      });
    });

    it("runs change validators on the array field", () => {
      const validator = vi.fn(() => "Invalid order");
      const form = new FormControl({
        defaultValues,
        changeValidators: {
          tags: validator,
        },
      });
      const fieldArray = new FieldArrayControl("tags", form);

      form.setFieldValue("tags", ["a", "b", "c"], { dontValidate: true });

      fieldArray.move(0, 2);

      expect(validator).toHaveBeenCalledWith(["b", "c", "a"], form);
      expect(form.getFieldErrorMap("tags").change).toEqual([
        {
          path: "tags",
          type: "change",
          message: "Invalid order",
          meta: {},
        },
      ]);
    });

    it("notifies the array field value subscriber after validation", () => {
      const subscriber = vi.fn();
      const form = new FormControl({
        defaultValues,
        valueSubscribers: {
          tags: subscriber,
        },
      });
      const fieldArray = new FieldArrayControl("tags", form);

      form.setFieldValue("tags", ["a", "b", "c"], { dontValidate: true });
      subscriber.mockClear();

      fieldArray.move(0, 2);

      expect(subscriber).toHaveBeenCalledOnce();
      expect(subscriber).toHaveBeenCalledWith({
        value: ["b", "c", "a"],
        oldValue: ["a", "b", "c"],
        form,
        cause: DEFAULT_CHANGE_CAUSE,
      });
    });

    it("respects a custom cause option", () => {
      const subscriber = vi.fn();
      const form = new FormControl({
        defaultValues,
        valueSubscribers: {
          tags: subscriber,
        },
      });
      const fieldArray = new FieldArrayControl("tags", form);

      form.setFieldValue("tags", ["a", "b", "c"], { dontValidate: true });
      subscriber.mockClear();

      fieldArray.move(0, 2, { dontValidate: true, cause: "user" });

      expect(subscriber).toHaveBeenCalledWith(
        expect.objectContaining({
          cause: "user",
        }),
      );
    });

    describe("async validation", () => {
      beforeEach(() => {
        vi.useFakeTimers();
      });

      afterEach(() => {
        vi.useRealTimers();
      });

      it("schedules async validation when sync validation passes", async () => {
        const asyncValidator = vi.fn(async () => "Async error");
        const form = new FormControl({
          defaultValues,
          changeAsyncValidators: {
            tags: asyncValidator,
          },
          asyncDebounceMs: 100,
        });
        const fieldArray = new FieldArrayControl("tags", form);

        form.setFieldValue("tags", ["a", "b", "c"], { dontValidate: true });

        fieldArray.move(0, 2);

        expect(asyncValidator).not.toHaveBeenCalled();

        await vi.advanceTimersByTimeAsync(100);

        expect(asyncValidator).toHaveBeenCalledWith(["b", "c", "a"], form);
      });

      it("does not schedule async validation when sync validation fails", async () => {
        const asyncValidator = vi.fn(async () => "Async error");
        const form = new FormControl({
          defaultValues,
          changeValidators: {
            tags: () => "Sync error",
          },
          changeAsyncValidators: {
            tags: asyncValidator,
          },
          asyncDebounceMs: 100,
        });
        const fieldArray = new FieldArrayControl("tags", form);

        form.setFieldValue("tags", ["a", "b", "c"], { dontValidate: true });

        fieldArray.move(0, 2);
        await vi.advanceTimersByTimeAsync(100);

        expect(asyncValidator).not.toHaveBeenCalled();
      });
    });
  });

  describe("defaultChangeCause", () => {
    it("defaults to DEFAULT_CHANGE_CAUSE, respects constructor option, and allows per-call override", () => {
      const subscriber = vi.fn();
      const form = new FormControl({
        defaultValues: { ...defaultValues, tags: ["a", "b"] },
        valueSubscribers: {
          tags: subscriber,
        },
      });
      const userFieldArray = new FieldArrayControl("tags", form, {
        defaultChangeCause: "user",
      });

      userFieldArray.insert("c");
      expect(subscriber).toHaveBeenLastCalledWith(expect.objectContaining({ cause: "user" }));

      userFieldArray.swap(0, 2);
      expect(subscriber).toHaveBeenLastCalledWith(expect.objectContaining({ cause: "user" }));

      userFieldArray.move(2, 0);
      expect(subscriber).toHaveBeenLastCalledWith(expect.objectContaining({ cause: "user" }));

      userFieldArray.remove(2);
      expect(subscriber).toHaveBeenLastCalledWith(expect.objectContaining({ cause: "user" }));

      userFieldArray.insert("d", undefined, { cause: "programmatic" });
      expect(subscriber).toHaveBeenLastCalledWith(
        expect.objectContaining({ cause: "programmatic" }),
      );
    });
  });

  describe("getItemId & getItemIds", () => {
    it("returns stable item IDs (`:<id>`) across insert, swap, move, and remove", () => {
      const form = new FormControl({
        defaultValues: { ...defaultValues, tags: ["a", "b", "c"] },
      });
      const fieldArray = new FieldArrayControl("tags", form);
      const { getItemId, getItemIds } = fieldArray;

      const [idA, idB, idC] = getItemIds();

      expect(idA).toMatch(/^:\d+$/);
      expect(idB).toMatch(/^:\d+$/);
      expect(idC).toMatch(/^:\d+$/);
      expect(form.fieldIdOf("tags.0")).toBe(`tags.${idA}`);
      expect(form.fieldIdOf("tags.1")).toBe(`tags.${idB}`);
      expect(form.fieldIdOf("tags.2")).toBe(`tags.${idC}`);
      expect(getItemId(0)).toBe(idA);
      expect(getItemId(1)).toBe(idB);
      expect(getItemId(2)).toBe(idC);
      expect(getItemId(0, "fallback")).toBe(idA);

      fieldArray.swap(0, 2, { dontValidate: true });
      expect(getItemIds()).toEqual([idC, idB, idA]);
      expect(getItemId(0)).toBe(idC);
      expect(getItemId(2)).toBe(idA);

      fieldArray.move(2, 0, { dontValidate: true });
      expect(getItemIds()).toEqual([idA, idC, idB]);
      expect(getItemId(0)).toBe(idA);
      expect(getItemId(1)).toBe(idC);

      fieldArray.insert("d", 1, { dontValidate: true });
      const idsAfterInsert = getItemIds();
      expect(idsAfterInsert).toHaveLength(4);
      expect(idsAfterInsert[0]).toBe(idA);
      expect(idsAfterInsert[2]).toBe(idC);
      expect(idsAfterInsert[3]).toBe(idB);
      expect([idA, idB, idC]).not.toContain(idsAfterInsert[1]);

      fieldArray.remove(2, { dontValidate: true });
      expect(getItemIds()).toEqual([idA, idsAfterInsert[1], idB]);
    });

    it("returns null or defaultId for invalid indices or non-array values without emitting diagnostics", () => {
      const form = new FormControl({
        defaultValues: { ...defaultValues, tags: ["a"] },
      });
      const diagnostics: unknown[] = [];
      form._devBus.subscribe((event) => {
        if (event.type === "diagnostic") {
          diagnostics.push(event.diagnostic);
        }
      });

      const tagsArray = new FieldArrayControl("tags", form);
      const nonArray = new FieldArrayControl("notArray", form);

      expect(tagsArray.getItemId(-1)).toBeNull();
      expect(tagsArray.getItemId(1)).toBeNull();
      expect(tagsArray.getItemId(0.5)).toBeNull();
      expect(tagsArray.getItemId(Number.NaN)).toBeNull();
      expect(tagsArray.getItemId(5, "fallback")).toBe("fallback");
      expect(tagsArray.getItemId(5, "")).toBe("");

      expect(nonArray.getItemIds()).toEqual([]);
      expect(nonArray.getItemId(0)).toBeNull();
      expect(nonArray.getItemId(0, "default-non-array")).toBe("default-non-array");

      expect(diagnostics).toEqual([]);
    });

    it("allocates fresh item ids after whole-array setFieldValue replacement and reset", () => {
      const form = new FormControl({
        defaultValues: { ...defaultValues, tags: ["a", "b"] },
      });
      const fieldArray = new FieldArrayControl("tags", form);

      const initialIds = fieldArray.getItemIds();

      form.setFieldValue("tags", ["x", "y"], { dontValidate: true });
      const replacedIds = fieldArray.getItemIds();

      expect(replacedIds).toHaveLength(2);
      expect(replacedIds[0]).not.toBe(initialIds[0]);
      expect(replacedIds[1]).not.toBe(initialIds[1]);

      form.reset();
      const resetIds = fieldArray.getItemIds();

      expect(resetIds).toHaveLength(2);
      expect(resetIds[0]).not.toBe(initialIds[0]);
      expect(resetIds[0]).not.toBe(replacedIds[0]);
    });

    it("does not skip item ids when populating an initially empty array via setFieldValue", () => {
      const form = new FormControl({
        defaultValues: { ...defaultValues, tags: [] as string[] },
      });
      const fieldArray = new FieldArrayControl("tags", form);

      expect(fieldArray.getItemIds()).toEqual([]);

      form.setFieldValue("tags", ["a", "b"], { dontValidate: true });
      expect(fieldArray.getItemIds()).toEqual([":1", ":2"]);

      form.setFieldValue("tags", ["x", "y", "z"], { dontValidate: true });
      expect(fieldArray.getItemIds()).toEqual([":3", ":4", ":5"]);
    });

    it("preserves nested array item ids when parent items are reordered", () => {
      type NestedValues = {
        groups: { tags: string[] }[];
      };
      const form = new FormControl<NestedValues>({
        defaultValues: {
          groups: [{ tags: ["g0a", "g0b"] }, { tags: ["g1a"] }],
        },
      });
      const groupsArray = new FieldArrayControl("groups", form);
      const group0Tags = new FieldArrayControl("groups.0.tags", form);

      const originalNestedIds = group0Tags.getItemIds();
      expect(originalNestedIds).toHaveLength(2);

      groupsArray.swap(0, 1, { dontValidate: true });

      const group1Tags = new FieldArrayControl("groups.1.tags", form);
      expect(group1Tags.getItemIds()).toBe(originalNestedIds);
      expect(group1Tags.getItemId(0)).toBe(originalNestedIds[0]);
      expect(group1Tags.getItemId(1)).toBe(originalNestedIds[1]);
    });

    it("returns a stable frozen reference until structural array changes occur", () => {
      const form = new FormControl({
        defaultValues: { ...defaultValues, tags: ["a", "b"] },
      });
      const fieldArray = new FieldArrayControl("tags", form);

      const ids1 = fieldArray.getItemIds();
      const ids2 = fieldArray.getItemIds();

      expect(ids1).toBe(ids2);
      expect(Object.isFrozen(ids1)).toBe(true);

      // Item-level edits, meta updates, and no-op move/swap preserve reference
      form.setFieldValue("tags.0", "a-updated", { dontValidate: true });
      form.setFieldMeta("tags", { ...DEFAULT_META, isTouched: true });
      fieldArray.move(0, 0, { dontValidate: true });
      fieldArray.swap(1, 1, { dontValidate: true });
      expect(fieldArray.getItemIds()).toBe(ids1);

      // Structural operations return a new frozen reference
      fieldArray.insert("c", undefined, { dontValidate: true });
      const idsAfterInsert = fieldArray.getItemIds();
      expect(idsAfterInsert).not.toBe(ids1);
      expect(fieldArray.getItemIds()).toBe(idsAfterInsert);
      expect(Object.isFrozen(idsAfterInsert)).toBe(true);

      fieldArray.swap(0, 2, { dontValidate: true });
      const idsAfterSwap = fieldArray.getItemIds();
      expect(idsAfterSwap).not.toBe(idsAfterInsert);
      expect(fieldArray.getItemIds()).toBe(idsAfterSwap);

      fieldArray.move(2, 0, { dontValidate: true });
      const idsAfterMove = fieldArray.getItemIds();
      expect(idsAfterMove).not.toBe(idsAfterSwap);
      expect(fieldArray.getItemIds()).toBe(idsAfterMove);

      fieldArray.remove(0, { dontValidate: true });
      const idsAfterRemove = fieldArray.getItemIds();
      expect(idsAfterRemove).not.toBe(idsAfterMove);
      expect(fieldArray.getItemIds()).toBe(idsAfterRemove);

      // Whole-array replace and reset return new references
      form.setFieldValue("tags", ["x", "y"], { dontValidate: true });
      const idsAfterReplace = fieldArray.getItemIds();
      expect(idsAfterReplace).not.toBe(idsAfterRemove);
      expect(fieldArray.getItemIds()).toBe(idsAfterReplace);

      form.reset();
      const idsAfterReset = fieldArray.getItemIds();
      expect(idsAfterReset).not.toBe(idsAfterReplace);
      expect(fieldArray.getItemIds()).toBe(idsAfterReset);
    });

    it("returns empty/null for empty arrays and throws UNSUPPORTED_FIELD_KEY for ':' segments", () => {
      const form = new FormControl({ defaultValues });
      const emptyTags = new FieldArrayControl("tags", form);

      const emptyIds1 = emptyTags.getItemIds();
      const emptyIds2 = emptyTags.getItemIds();
      expect(emptyIds1).toEqual([]);
      expect(emptyIds1).toBe(emptyIds2);
      expect(Object.isFrozen(emptyIds1)).toBe(true);
      expect(emptyTags.getItemId(0)).toBeNull();
      expect(emptyTags.getItemId(0, "fallback")).toBe("fallback");

      const unsupportedForm = new FormControl({
        defaultValues: { ":bad": ["a"] },
      });
      const badArray = new FieldArrayControl(":bad" as never, unsupportedForm);

      expect(() => badArray.getItemId(0)).toThrow(RonFormError);
      expect(() => badArray.getItemIds()).toThrow(RonFormError);
    });
  });
});
