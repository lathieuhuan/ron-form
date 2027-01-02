import { describe, expect, it, vi } from "vitest";
import { DEFAULT_CHANGE_CAUSE, DEFAULT_META } from "../constants";
import { FormCore } from "../FormCore";
import type { FormApi } from "../types";

const defaultValues = {
  name: "John",
  email: "john@example.com",
  profile: {
    age: 30,
  },
};

describe("FormCore", () => {
  describe("constructor", () => {
    it("initializes with cloned default values", () => {
      const form = new FormCore({ defaultValues });

      expect(form.values).toEqual(defaultValues);
      expect(form.values).not.toBe(defaultValues);
      expect(form.values.profile).not.toBe(defaultValues.profile);
    });

    it("initializes with an empty object when default values are omitted", () => {
      const form = new FormCore();

      expect(form.values).toEqual({});
    });

    it("initializes form meta as not blurred, untouched, clean, and not validating, and submit count 0", () => {
      const form = new FormCore({ defaultValues });

      expect(form.meta.get()).toEqual({
        isBlurred: false,
        isTouched: false,
        isDirty: false,
        isValidating: false,
        submitCount: 0,
      });
    });

    it("uses the provided async debounce delay", () => {
      const form = new FormCore({ defaultValues, asyncDebounceMs: 500 });

      expect(form.asyncDebounceMs).toBe(500);
    });

    it("defaults async debounce to 300ms", () => {
      const form = new FormCore({ defaultValues });

      expect(form.asyncDebounceMs).toBe(300);
    });
  });

  describe("getFieldValue", () => {
    it("returns shallow field values", () => {
      const form = new FormCore({ defaultValues });

      expect(form.getFieldValue("name")).toBe("John");
    });

    it("returns nested field values", () => {
      const form = new FormCore({ defaultValues });

      expect(form.getFieldValue("profile.age")).toBe(30);
    });
  });

  describe("getFieldMeta", () => {
    it("returns default meta for fresh fields", () => {
      const form = new FormCore({ defaultValues });

      expect(form.getFieldMeta("name")).toEqual(DEFAULT_META);
    });

    it("returns stored meta after it has been set", () => {
      const form = new FormCore({ defaultValues });
      const meta = {
        ...DEFAULT_META,
        isBlurred: false,
        isTouched: true,
        isDirty: true,
        isValidating: false,
      };

      form.updateAndNotifyFieldMeta("email", meta);

      expect(form.getFieldMeta("email")).toEqual(meta);
    });

    it("returns empty errors for fresh fields", () => {
      const form = new FormCore({ defaultValues });

      expect(form.getFieldMeta("name").errors).toEqual(DEFAULT_META.errors);
    });

    it("returns stored errors after validation", () => {
      const form = new FormCore({
        defaultValues,
        changeValidators: {
          email: () => "Invalid email",
        },
      });

      form.updateAndNotifyFieldMeta("email", {
        ...form.getFieldMeta("email"),
        errors: {
          ...DEFAULT_META.errors,
          change: [
            {
              path: "email",
              type: "change",
              message: "Invalid email",
              meta: {},
            },
          ],
        },
      });

      expect(form.getFieldMeta("email").errors.change).toEqual([
        {
          path: "email",
          type: "change",
          message: "Invalid email",
          meta: {},
        },
      ]);
    });

    it("does not store default meta in fieldMetaMap when reading fresh fields", () => {
      const form = new FormCore({ defaultValues });

      expect(form.getFieldMeta("name")).toBe(DEFAULT_META);
      expect(form.fieldMetaMap.size).toBe(0);
    });

    it("returns the same meta reference on repeated reads when error paths already match", () => {
      const form = new FormCore({ defaultValues });
      const storedMeta = {
        ...DEFAULT_META,
        isTouched: true,
        errors: {
          ...DEFAULT_META.errors,
          change: [
            {
              path: "email" as const,
              type: "change" as const,
              message: "Invalid email",
              meta: {},
            },
          ],
        },
      };

      form.updateAndNotifyFieldMeta("email", storedMeta);

      expect(form.getFieldMeta("email")).toBe(storedMeta);
      expect(form.getFieldMeta("email")).toBe(storedMeta);
    });

    it("rewrites mismatched error paths and caches the updated meta", () => {
      const form = new FormCore({ defaultValues });
      const matchingBlurError = {
        path: "email" as const,
        type: "blur" as const,
        message: "Blur error",
        meta: {},
      };

      form.updateAndNotifyFieldMeta("email", {
        ...DEFAULT_META,
        errors: {
          ...DEFAULT_META.errors,
          change: [
            {
              path: "name",
              type: "change",
              message: "Stale path error",
              meta: {},
            },
          ],
          blur: [matchingBlurError],
        },
      });

      const normalizedMeta = form.getFieldMeta("email");

      expect(normalizedMeta.errors.change).toEqual([
        {
          path: "email",
          type: "change",
          message: "Stale path error",
          meta: {},
        },
      ]);
      expect(normalizedMeta.errors.blur[0]).toBe(matchingBlurError);
      expect(form.getFieldMeta("email")).toBe(normalizedMeta);
    });
  });

  describe("subscribeFieldMeta", () => {
    it("notifies subscribers when field meta changes", () => {
      const form = new FormCore({ defaultValues });
      const subscriber = vi.fn();

      form.subscribeFieldMeta("name", subscriber);

      const meta = { ...DEFAULT_META, isTouched: true };

      form.metaSubjects.get("name")?.next(meta);

      expect(subscriber).toHaveBeenCalledOnce();
      expect(subscriber).toHaveBeenCalledWith(meta);
    });

    it("stops notifying after unsubscribe", () => {
      const form = new FormCore({ defaultValues });
      const subscriber = vi.fn();

      const unsubscribe = form.subscribeFieldMeta("name", subscriber);
      unsubscribe();

      const meta = { ...DEFAULT_META, isTouched: true };

      form.metaSubjects.get("name")?.next(meta);

      expect(subscriber).not.toHaveBeenCalled();
    });
  });

  describe("subscribeFieldValue", () => {
    it("notifies subscribers when field value changes", () => {
      const form = new FormCore({ defaultValues });
      const subscriber = vi.fn();
      const changeData = {
        value: "Jane",
        oldValue: defaultValues.name,
        cause: DEFAULT_CHANGE_CAUSE,
        form: form as unknown as FormApi<typeof defaultValues>,
      };

      form.subscribeFieldValue("name", subscriber);
      form.valueSubjects.get("name")?.next(changeData);

      expect(subscriber).toHaveBeenCalledOnce();
      expect(subscriber).toHaveBeenCalledWith(changeData);
    });

    it("stops notifying after unsubscribe", () => {
      const form = new FormCore({ defaultValues });
      const subscriber = vi.fn();
      const changeData = {
        value: "Jane",
        oldValue: defaultValues.name,
        cause: DEFAULT_CHANGE_CAUSE,
        form: form as unknown as FormApi<typeof defaultValues>,
      };

      const unsubscribe = form.subscribeFieldValue("name", subscriber);
      unsubscribe();

      form.valueSubjects.get("name")?.next(changeData);

      expect(subscriber).not.toHaveBeenCalled();
    });

    it("removes empty subjects on unsubscribe and ignores repeated unsubscribe calls", () => {
      const form = new FormCore({ defaultValues });
      const subA = vi.fn();
      const subB = vi.fn();

      const unsubA = form.subscribeFieldValue("name", subA);
      const unsubB = form.subscribeFieldValue("name", subB);

      unsubA();
      unsubA(); // repeated call must not affect subB or ref-count

      expect(form.valueSubjects.has("name")).toBe(true);

      unsubB();

      expect(form.valueSubjects.has("name")).toBe(false);
    });
  });

  describe("updateAndNotifyFieldMeta", () => {
    it("short circuits if meta is the same reference as current meta", () => {
      const form = new FormCore({ defaultValues });
      const subscriber = vi.fn();
      form.subscribeFieldMeta("name", subscriber);

      const meta = form.getFieldMeta("name");

      expect(form.updateAndNotifyFieldMeta("name", meta)).toBe(false);
      expect(subscriber).not.toHaveBeenCalled();
    });

    it("persists and notifies meta subscribers on change", () => {
      const form = new FormCore({ defaultValues });
      const subscriber = vi.fn();
      const nextMeta = {
        ...DEFAULT_META,
        isBlurred: false,
        isTouched: true,
        isDirty: false,
        isValidating: false,
      };

      form.subscribeFieldMeta("name", subscriber);
      expect(form.updateAndNotifyFieldMeta("name", nextMeta)).toBe(true);

      expect(subscriber).toHaveBeenCalledOnce();
      expect(subscriber).toHaveBeenCalledWith(nextMeta);
      expect(form.getFieldMeta("name")).toBe(nextMeta);
    });

    it("persists error changes to field meta", () => {
      const form = new FormCore({ defaultValues });
      const errors = {
        change: [
          {
            path: "name" as const,
            type: "change" as const,
            message: "Name is required",
            meta: {},
          },
        ],
        blur: [],
        changeAsync: [],
        blurAsync: [],
      };

      expect(
        form.updateAndNotifyFieldMeta("name", {
          ...form.getFieldMeta("name"),
          errors,
        }),
      ).toBe(true);

      expect(form.getFieldMeta("name").errors).toEqual(errors);
    });

    it("does not notify form meta", () => {
      const form = new FormCore({ defaultValues });
      const metaSubscriber = vi.fn();

      form.meta.subscribe(metaSubscriber);
      expect(
        form.updateAndNotifyFieldMeta("name", {
          ...DEFAULT_META,
          isBlurred: false,
          isTouched: true,
          isDirty: true,
          isValidating: false,
        }),
      ).toBe(true);

      expect(metaSubscriber).not.toHaveBeenCalled();
    });
  });

  describe("syncMeta", () => {
    it("keeps form meta false when no field meta exists", () => {
      const form = new FormCore({ defaultValues });

      form.syncMeta();

      expect(form.meta.get()).toEqual({
        isBlurred: false,
        isTouched: false,
        isDirty: false,
        isValidating: false,
        submitCount: 0,
      });
    });

    it("aggregates isTouched from any field", () => {
      const form = new FormCore({ defaultValues });

      form.fieldMetaMap.set("name", {
        ...DEFAULT_META,
        isBlurred: false,
        isTouched: true,
        isDirty: false,
        isValidating: false,
      });
      form.fieldMetaMap.set("email", {
        ...DEFAULT_META,
        isBlurred: false,
        isTouched: false,
        isDirty: false,
        isValidating: false,
      });

      form.syncMeta();

      expect(form.meta.get()).toEqual({
        isBlurred: false,
        isTouched: true,
        isDirty: false,
        isValidating: false,
        submitCount: 0,
      });
    });

    it("aggregates isDirty from any field", () => {
      const form = new FormCore({ defaultValues });

      form.fieldMetaMap.set("name", {
        ...DEFAULT_META,
        isBlurred: false,
        isTouched: false,
        isDirty: true,
        isValidating: false,
      });
      form.fieldMetaMap.set("email", {
        ...DEFAULT_META,
        isBlurred: false,
        isTouched: false,
        isDirty: false,
        isValidating: false,
      });

      form.syncMeta();

      expect(form.meta.get()).toEqual({
        isBlurred: false,
        isTouched: false,
        isDirty: true,
        isValidating: false,
        submitCount: 0,
      });
    });

    it("aggregates isValidating from any field", () => {
      const form = new FormCore({ defaultValues });

      form.fieldMetaMap.set("name", {
        ...DEFAULT_META,
        isBlurred: false,
        isTouched: false,
        isDirty: false,
        isValidating: true,
      });
      form.fieldMetaMap.set("email", {
        ...DEFAULT_META,
        isBlurred: false,
        isTouched: false,
        isDirty: false,
        isValidating: false,
      });

      form.syncMeta();

      expect(form.meta.get()).toEqual({
        isBlurred: false,
        isTouched: false,
        isDirty: false,
        isValidating: true,
        submitCount: 0,
      });
    });

    it("aggregates all flags across multiple fields", () => {
      const form = new FormCore({ defaultValues });

      form.fieldMetaMap.set("name", {
        ...DEFAULT_META,
        isBlurred: false,
        isTouched: true,
        isDirty: false,
        isValidating: false,
      });
      form.fieldMetaMap.set("email", {
        ...DEFAULT_META,
        isBlurred: false,
        isTouched: false,
        isDirty: true,
        isValidating: false,
      });
      form.fieldMetaMap.set("profile.age", {
        ...DEFAULT_META,
        isBlurred: false,
        isTouched: false,
        isDirty: false,
        isValidating: true,
      });

      form.syncMeta();

      expect(form.meta.get()).toEqual({
        isBlurred: false,
        isTouched: true,
        isDirty: true,
        isValidating: true,
        submitCount: 0,
      });
    });

    it("resets aggregated flags when all field meta is clean", () => {
      const form = new FormCore({ defaultValues });

      form.fieldMetaMap.set("name", {
        ...DEFAULT_META,
        isBlurred: false,
        isTouched: true,
        isDirty: true,
        isValidating: false,
      });
      form.syncMeta();

      form.fieldMetaMap.set("name", {
        ...DEFAULT_META,
        isBlurred: false,
        isTouched: false,
        isDirty: false,
        isValidating: false,
      });
      form.syncMeta();

      expect(form.meta.get()).toEqual({
        isBlurred: false,
        isTouched: false,
        isDirty: false,
        isValidating: false,
        submitCount: 0,
      });
    });

    it("notifies meta subscribers", () => {
      const form = new FormCore({ defaultValues });
      const subscriber = vi.fn();

      form.meta.subscribe(subscriber);
      form.fieldMetaMap.set("name", {
        ...DEFAULT_META,
        isBlurred: false,
        isTouched: true,
        isDirty: true,
        isValidating: false,
      });

      form.syncMeta();

      expect(subscriber).toHaveBeenCalledOnce();
      expect(subscriber).toHaveBeenCalledWith({
        isBlurred: false,
        isTouched: true,
        isDirty: true,
        isValidating: false,
        submitCount: 0,
      });
    });

    it("preserves isTouched when submitCount is greater than 0 even if no field is touched", () => {
      const form = new FormCore({ defaultValues });

      form.syncMeta({ isTouched: true, submitCount: 1 });
      form.syncMeta();

      expect(form.meta.get()).toEqual({
        isBlurred: false,
        isTouched: true,
        isDirty: false,
        isValidating: false,
        submitCount: 1,
      });
    });
  });
});
