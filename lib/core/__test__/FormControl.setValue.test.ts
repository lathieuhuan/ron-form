import { describe, expect, it, vi } from "vitest";
import { DEFAULT_CHANGE_CAUSE, DEFAULT_META } from "../constants";
import { FormControl } from "../FormControl";

const defaultValues = {
  name: "",
  email: "",
  profile: {
    age: 0,
  },
  links: ["https://abc.com", "https://xyz.com"],
};

describe("FormControl setFieldValue", () => {
  it("updates the field value", () => {
    const form = new FormControl({ defaultValues });

    form.setFieldValue("name", "Jane", { dontValidate: true });

    expect(form.getFieldValue("name")).toBe("Jane");
    expect(form.values.name).toBe("Jane");
  });

  it("clones the value if it is a plain object", () => {
    const form = new FormControl({ defaultValues });
    const newProfile = { age: 1 };

    form.setFieldValue("profile", newProfile, { dontValidate: true });
    newProfile.age = 2;

    expect(form.getFieldValue("profile.age")).toBe(1);
    expect(form.getFieldValue("profile")).not.toBe(newProfile);
  });

  it("returns false and emits SET_VALUE_FAILED without logging when the field path cannot be set", () => {
    const form = new FormControl({ defaultValues });
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
    const events: unknown[] = [];

    form._devBus.subscribe((event) => events.push(event));

    const result = form.setFieldValue("profile.age.name" as "name", "invalid" as never);

    expect(result).toBe(false);
    expect(consoleError).not.toHaveBeenCalled();
    expect(events).toEqual([
      expect.objectContaining({
        type: "diagnostic",
        diagnostic: expect.objectContaining({
          code: "SET_VALUE_FAILED",
          severity: "error",
          path: "profile.age.name",
          context: {
            path: "profile.age.name",
            reason: "NON_OBJECT_SEGMENT",
            segment: "age",
          },
        }),
      }),
    ]);

    consoleError.mockRestore();
  });

  describe("update meta of related fields", () => {
    it("marks the field as touched and dirty by default", () => {
      const form = new FormControl({ defaultValues });

      form.setFieldValue("name", "Jane", { dontValidate: true });

      expect(form.getFieldMeta("name")).toEqual({
        ...DEFAULT_META,
        isBlurred: false,
        isTouched: true,
        isDirty: true,
        isValidating: false,
      });
    });

    // it("marks parent fields as touched and dirty when setting a nested value", () => {
    //   const form = new FormControl({ defaultValues });

    //   form.setFieldValue("profile.age", 25, { dontValidate: true });

    //   expect(form.getFieldMeta("profile")).toEqual({
    //     ...DEFAULT_META,
    //     isBlurred: false,
    //     isTouched: true,
    //     isDirty: true,
    //     isValidating: false,
    //   });
    // });

    it("marks nested sub fields as touched and dirty when setting an object value", () => {
      const form = new FormControl({ defaultValues });

      form.setFieldValue("profile", { age: 25 }, { dontValidate: true });

      expect(form.getFieldMeta("profile.age")).toEqual({
        ...DEFAULT_META,
        isBlurred: false,
        isTouched: true,
        isDirty: true,
        isValidating: false,
      });
    });

    it("respects dontTouch and dontDirty options", () => {
      const form = new FormControl({ defaultValues });

      form.setFieldMeta("name", {
        ...form.getFieldMeta("name"),
        isBlurred: false,
        isTouched: false,
        isDirty: false,
        isValidating: false,
      });

      form.setFieldValue("name", "Jane", {
        dontTouch: true,
        dontDirty: true,
        dontValidate: true,
      });

      expect(form.getFieldMeta("name")).toEqual({
        ...DEFAULT_META,
        isBlurred: false,
        isTouched: false,
        isDirty: false,
        isValidating: false,
      });
    });

    it("respects dontTouch and dontDirty options on nested subFields", () => {
      const form = new FormControl({ defaultValues });

      form.setFieldMeta("profile", {
        ...form.getFieldMeta("profile"),
        isBlurred: false,
        isTouched: false,
        isDirty: false,
        isValidating: false,
      });
      form.setFieldMeta("profile.age", {
        ...form.getFieldMeta("profile.age"),
        isBlurred: false,
        isTouched: false,
        isDirty: false,
        isValidating: false,
      });

      form.setFieldValue(
        "profile",
        { age: 25 },
        {
          dontTouch: true,
          dontDirty: true,
          dontValidate: true,
        },
      );

      expect(form.getFieldMeta("profile")).toEqual({
        ...DEFAULT_META,
        isBlurred: false,
        isTouched: false,
        isDirty: false,
        isValidating: false,
      });
      expect(form.getFieldMeta("profile.age")).toEqual({
        ...DEFAULT_META,
        isBlurred: false,
        isTouched: false,
        isDirty: false,
        isValidating: false,
      });
    });
  });

  it("runs change validators and stores sync errors", () => {
    const validator = vi.fn(() => "Name is required");
    const form = new FormControl({
      defaultValues,
      changeValidators: {
        name: validator,
      },
    });

    form.setFieldValue("name", "");

    expect(validator).toHaveBeenCalledWith("", form);
    expect(form.getFieldErrorMap("name").change).toEqual([
      {
        path: "name",
        type: "change",
        message: "Name is required",
        meta: {},
      },
    ]);
  });

  it("runs change validators on nested subFields when setting a parent object", () => {
    const profileAgeValidator = vi.fn((value: number) => (value < 18 ? "Must be 18+" : null));
    const form = new FormControl({
      defaultValues,
      changeValidators: {
        "profile.age": profileAgeValidator,
      },
    });

    form.setFieldValue("profile", { age: 16 });

    expect(profileAgeValidator).toHaveBeenCalledWith(16, form);
    expect(form.getFieldErrorMap("profile.age").change).toEqual([
      {
        path: "profile.age",
        type: "change",
        message: "Must be 18+",
        meta: {},
      },
    ]);
  });

  it("skips async validation when sync validation fails", () => {
    const asyncValidator = vi.fn(async () => "Async error");
    const form = new FormControl({
      defaultValues,
      changeValidators: {
        name: () => "Sync error",
      },
      changeAsyncValidators: {
        name: asyncValidator,
      },
      asyncDebounceMs: 100,
    });

    form.setFieldValue("name", "Jane");

    expect(asyncValidator).not.toHaveBeenCalled();
  });

  it("cancels pending debounced async validation when sync validation fails", async () => {
    vi.useFakeTimers();

    const debounceMs = 100;
    const asyncValidator = vi.fn(async () => "Async error");
    const form = new FormControl({
      defaultValues,
      changeValidators: {
        name: (value) => (value.length < 3 ? "Too short" : null),
      },
      changeAsyncValidators: {
        name: asyncValidator,
      },
      asyncDebounceMs: debounceMs,
    });

    form.setFieldValue("name", "Jane");
    await vi.advanceTimersByTimeAsync(debounceMs / 2);

    form.setFieldValue("name", "Jo");
    await vi.advanceTimersByTimeAsync(debounceMs);

    expect(asyncValidator).not.toHaveBeenCalled();
    expect(form.getFieldErrorMap("name").changeAsync).toEqual([]);

    vi.useRealTimers();
  });

  it("aborts in-flight async validation when sync validation fails", async () => {
    vi.useFakeTimers();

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
        name: (value) => (value.length < 3 ? "Too short" : null),
      },
      changeAsyncValidators: {
        name: asyncValidator,
      },
      asyncDebounceMs: debounceMs,
    });

    form.setFieldValue("name", "Jane");
    await vi.advanceTimersByTimeAsync(debounceMs);

    expect(form.getFieldMeta("name").isValidating).toBe(true);
    expect(form.meta.get().isValidating).toBe(true);

    form.setFieldValue("name", "Jo");

    expect(form.getFieldMeta("name").isValidating).toBe(false);
    expect(form.meta.get().isValidating).toBe(false);

    resolveValidator("Stale async error");
    await vi.runAllTimersAsync();

    expect(form.getFieldErrorMap("name").changeAsync).toEqual([]);
    expect(form.getFieldMeta("name").isValidating).toBe(false);
    expect(form.meta.get().isValidating).toBe(false);

    vi.useRealTimers();
  });

  it("cancels pending debounced async validation when dontValidate is enabled", async () => {
    vi.useFakeTimers();

    const debounceMs = 100;
    const asyncValidator = vi.fn(async () => "Async error");
    const form = new FormControl({
      defaultValues,
      changeAsyncValidators: {
        name: asyncValidator,
      },
      asyncDebounceMs: debounceMs,
    });

    form.setFieldValue("name", "Jane");
    await vi.advanceTimersByTimeAsync(debounceMs / 2);

    form.setFieldValue("name", "John", { dontValidate: true });
    await vi.advanceTimersByTimeAsync(debounceMs);

    expect(asyncValidator).not.toHaveBeenCalled();
    expect(form.getFieldErrorMap("name").changeAsync).toEqual([]);

    vi.useRealTimers();
  });

  it("aborts in-flight change async validation when dontValidate is enabled while keeping blur async running", async () => {
    vi.useFakeTimers();

    const debounceMs = 100;
    let resolveChange: (value: string | null) => void = () => {};
    let resolveBlur: (value: string | null) => void = () => {};
    const form = new FormControl({
      defaultValues,
      changeAsyncValidators: {
        name: () =>
          new Promise<string | null>((resolve) => {
            resolveChange = resolve;
          }),
      },
      blurAsyncValidators: {
        name: () =>
          new Promise<string | null>((resolve) => {
            resolveBlur = resolve;
          }),
      },
      asyncDebounceMs: debounceMs,
    });

    form.setFieldValue("name", "Jane");
    await vi.advanceTimersByTimeAsync(debounceMs);
    const blurValidation = form.validateAsync("name", "blur");

    expect(form.getFieldMeta("name").isValidating).toBe(true);
    expect(form.meta.get().isValidating).toBe(true);

    form.setFieldValue("name", "John", { dontValidate: true });

    expect(form.getFieldMeta("name").isValidating).toBe(true);
    expect(form.meta.get().isValidating).toBe(true);

    resolveChange("Stale change async error");
    await Promise.resolve();

    expect(form.getFieldErrorMap("name").changeAsync).toEqual([]);
    expect(form.getFieldMeta("name").isValidating).toBe(true);

    resolveBlur(null);
    await blurValidation;

    expect(form.getFieldMeta("name").isValidating).toBe(false);
    expect(form.meta.get().isValidating).toBe(false);

    vi.useRealTimers();
  });

  it("keeps change errors when dontValidate is enabled", async () => {
    const form = new FormControl({
      defaultValues,
      changeValidators: {
        name: (value) => (value.length < 3 ? "Error" : null),
      },
    });

    form.setFieldValue("name", "Na");

    const errorMap1 = form.getFieldErrorMap("name");
    expect(errorMap1.change).toEqual([
      {
        path: "name",
        type: "change",
        message: "Error",
        meta: {},
      },
    ]);

    form.setFieldValue("name", "Joel", { dontValidate: true });

    const errorMap2 = form.getFieldErrorMap("name");
    expect(errorMap2.change).toEqual([
      {
        path: "name",
        type: "change",
        message: "Error",
        meta: {},
      },
    ]);
  });

  it("keeps changeAsync errors when dontValidate is enabled", async () => {
    vi.useFakeTimers();

    const form = new FormControl({
      defaultValues,
      changeAsyncValidators: {
        name: async (value) => (value.length < 4 ? "Async error" : null),
      },
      asyncDebounceMs: 100,
    });

    form.setFieldValue("name", "Joe");
    await vi.advanceTimersByTimeAsync(100);

    const errorMap1 = form.getFieldErrorMap("name");
    expect(errorMap1.change).toEqual([]);
    expect(errorMap1.changeAsync).toEqual([
      {
        path: "name",
        type: "changeAsync",
        message: "Async error",
        meta: {},
      },
    ]);

    form.setFieldValue("name", "Joel", { dontValidate: true });
    await vi.advanceTimersByTimeAsync(100);

    const errorMap2 = form.getFieldErrorMap("name");
    expect(errorMap2.change).toEqual([]);
    expect(errorMap2.changeAsync).toEqual([
      {
        path: "name",
        type: "changeAsync",
        message: "Async error",
        meta: {},
      },
    ]);

    vi.useRealTimers();
  });

  it("keeps change errors on all subFields when dontValidate is enabled", async () => {
    const form = new FormControl({
      defaultValues,
      changeValidators: {
        "profile.age": (value) => (value < 18 ? "Too young" : null),
      },
    });

    form.setFieldValue("profile", { age: 16 });

    expect(form.getFieldErrorMap("profile.age").change).toEqual([
      {
        path: "profile.age",
        type: "change",
        message: "Too young",
        meta: {},
      },
    ]);

    form.setFieldValue("profile", { age: 20 }, { dontValidate: true });

    expect(form.getFieldErrorMap("profile.age").change).toEqual([
      {
        path: "profile.age",
        type: "change",
        message: "Too young",
        meta: {},
      },
    ]);
  });

  it("keeps changeAsync errors on all subFields when dontValidate is enabled", async () => {
    vi.useFakeTimers();

    const form = new FormControl({
      defaultValues,
      changeAsyncValidators: {
        "profile.age": async (value) => (value < 21 ? "Too young" : null),
      },
      asyncDebounceMs: 100,
    });

    form.setFieldValue("profile", { age: 16 });
    await vi.advanceTimersByTimeAsync(100);

    expect(form.getFieldErrorMap("profile.age").changeAsync).toEqual([
      {
        path: "profile.age",
        type: "changeAsync",
        message: "Too young",
        meta: {},
      },
    ]);

    form.setFieldValue("profile", { age: 24 }, { dontValidate: true });
    await vi.advanceTimersByTimeAsync(100);

    expect(form.getFieldErrorMap("profile.age").changeAsync).toEqual([
      {
        path: "profile.age",
        type: "changeAsync",
        message: "Too young",
        meta: {},
      },
    ]);
  });

  it("notifies field meta subscribers when meta changes and skips on value-only changes", () => {
    const form = new FormControl({
      defaultValues,
    });
    const subscriber = vi.fn();

    form.subscribeFieldMeta("name", subscriber);
    form.setFieldValue("name", "Jane");

    expect(subscriber).toHaveBeenCalledOnce();
    expect(subscriber).toHaveBeenCalledWith({
      ...DEFAULT_META,
      isTouched: true,
      isDirty: true,
    });

    // Subsequent value-only change does not notify meta subscribers
    form.setFieldValue("name", "Janet");
    expect(subscriber).toHaveBeenCalledOnce();

    // Nor does dontValidate when meta flags are unchanged
    form.setFieldValue("name", "Janice", { dontValidate: true });
    expect(subscriber).toHaveBeenCalledOnce();
  });

  it("notifies meta subscribers on nested subFields when setting a parent object", () => {
    const form = new FormControl({
      defaultValues,
      changeValidators: {
        "profile.age": () => null,
      },
    });
    const profileAgeSubscriber = vi.fn();

    form.subscribeFieldMeta("profile.age", profileAgeSubscriber);
    form.setFieldValue("profile", { age: 25 });

    expect(profileAgeSubscriber).toHaveBeenCalledOnce();
    expect(profileAgeSubscriber).toHaveBeenCalledWith({
      ...DEFAULT_META,
      isTouched: true,
      isDirty: true,
    });
  });

  it("schedules async validation on nested subFields when setting a parent object", async () => {
    vi.useFakeTimers();

    const asyncValidator = vi.fn(async () => null);
    const form = new FormControl({
      defaultValues,
      changeAsyncValidators: {
        "profile.age": asyncValidator,
      },
      asyncDebounceMs: 100,
    });

    form.setFieldValue("profile", { age: 25 });
    await vi.advanceTimersByTimeAsync(100);

    expect(asyncValidator).toHaveBeenCalledWith(25, form);

    vi.useRealTimers();
  });

  it("updates form meta after sync validation", () => {
    const form = new FormControl({
      defaultValues,
      changeValidators: {
        name: () => "Name is required",
      },
    });

    form.setFieldValue("name", "");

    expect(form.meta.get()).toEqual({
      isBlurred: false,
      isTouched: true,
      isDirty: true,
      isValidating: false,
      submitCount: 0,
    });
  });

  it("notifies meta subscribers after sync validation", () => {
    const form = new FormControl({
      defaultValues,
      changeValidators: {
        name: () => "Name is required",
      },
    });
    const subscriber = vi.fn();

    form.meta.subscribe(subscriber);
    form.setFieldValue("name", "");

    expect(subscriber).toHaveBeenCalledWith({
      isBlurred: false,
      isTouched: true,
      isDirty: true,
      isValidating: false,
      submitCount: 0,
    });
  });

  // ===== NOTIFY VALUE CHANGE =====

  it("notifies the value subscriber with value, oldValue, form, and default cause", () => {
    const subscriber = vi.fn();
    const form = new FormControl({
      defaultValues,
      valueSubscribers: {
        name: subscriber,
      },
    });

    form.setFieldValue("name", "Jane");

    expect(subscriber).toHaveBeenCalledOnce();
    expect(subscriber).toHaveBeenCalledWith({
      value: "Jane",
      oldValue: "",
      form,
      cause: DEFAULT_CHANGE_CAUSE,
    });
  });

  it("notifies the value subscriber with the provided cause", () => {
    const subscriber = vi.fn();
    const form = new FormControl({
      defaultValues,
      valueSubscribers: {
        name: subscriber,
      },
    });

    form.setFieldValue("name", "Jane", { cause: "user" });

    expect(subscriber).toHaveBeenCalledWith(
      expect.objectContaining({
        cause: "user",
      }),
    );
  });

  it("does not notify when the field path cannot be set", () => {
    const subscriber = vi.fn();
    const form = new FormControl({
      defaultValues,
      valueSubscribers: {
        name: subscriber,
      },
    });
    vi.spyOn(console, "error").mockImplementation(() => {});

    form.setFieldValue("profile.age.name" as "name", "invalid" as never);

    expect(subscriber).not.toHaveBeenCalled();
  });

  it("does not notify subscribers when set value of another field", () => {
    const nameSubscriber = vi.fn();
    const form = new FormControl({
      defaultValues,
      valueSubscribers: {
        name: nameSubscriber,
      },
    });

    form.setFieldValue("email", "jane@example.com");

    expect(nameSubscriber).not.toHaveBeenCalled();
  });

  it("notifies nested subField value subscribers when setting a parent object", () => {
    const profileAgeSubscriber = vi.fn();
    const form = new FormControl({
      defaultValues,
      valueSubscribers: {
        "profile.age": profileAgeSubscriber,
      },
    });

    form.setFieldValue("profile", { age: 25 });

    expect(profileAgeSubscriber).toHaveBeenCalledOnce();
    expect(profileAgeSubscriber).toHaveBeenCalledWith({
      value: 25,
      oldValue: 0,
      form,
      cause: DEFAULT_CHANGE_CAUSE,
    });
  });

  it("notifies each configured subField value subscriber when setting a parent object", () => {
    const profileSubscriber = vi.fn();
    const profileAgeSubscriber = vi.fn();
    const form = new FormControl({
      defaultValues,
      valueSubscribers: {
        profile: profileSubscriber,
        "profile.age": profileAgeSubscriber,
      },
    });

    form.setFieldValue("profile", { age: 25 });

    expect(profileSubscriber).toHaveBeenCalledOnce();
    expect(profileSubscriber).toHaveBeenCalledWith({
      value: { age: 25 },
      oldValue: { age: 0 },
      form,
      cause: DEFAULT_CHANGE_CAUSE,
    });
    expect(profileAgeSubscriber).toHaveBeenCalledOnce();
    expect(profileAgeSubscriber).toHaveBeenCalledWith({
      value: 25,
      oldValue: 0,
      form,
      cause: DEFAULT_CHANGE_CAUSE,
    });
  });

  it("notifies value subscribers even when dontValidate is enabled", () => {
    const subscriber = vi.fn();
    const form = new FormControl({
      defaultValues,
      valueSubscribers: {
        name: subscriber,
      },
    });

    form.setFieldValue("name", "Jane", { dontValidate: true });

    expect(subscriber).toHaveBeenCalledOnce();
    expect(subscriber).toHaveBeenCalledWith({
      value: "Jane",
      oldValue: "",
      form,
      cause: DEFAULT_CHANGE_CAUSE,
    });
  });

  it("clones array values and preserves non-plain leaf instances by reference", () => {
    class Attachment {
      constructor(public filename: string) {}
    }

    const attachment = new Attachment("resume.pdf");
    const createdAt = new Date("2026-01-01T00:00:00.000Z");
    const inputLinks = ["https://one.com"];

    type RichValues = {
      links: string[];
      createdAt: Date | null;
      meta: {
        attachment: Attachment;
        dates: Date[];
      };
    };

    const form = new FormControl<RichValues>({
      defaultValues: {
        links: [],
        createdAt: null,
        meta: {
          attachment,
          dates: [],
        },
      },
    });

    form.setFieldValue("links", inputLinks, { dontValidate: true });
    inputLinks.push("https://mutated.com");

    expect(form.getFieldValue("links")).toEqual(["https://one.com"]);
    expect(form.getFieldValue("links")).not.toBe(inputLinks);

    form.setFieldValue("createdAt", createdAt, { dontValidate: true });
    expect(form.getFieldValue("createdAt")).toBe(createdAt);

    form.setFieldValue("meta", { attachment, dates: [createdAt] }, { dontValidate: true });
    expect(form.getFieldValue("meta.attachment")).toBe(attachment);
    expect(form.getFieldValue("meta.dates.0")).toBe(createdAt);
  });

  describe("plain object replacement with dropped keys", () => {
    type ProfileFormValues = {
      profile?: {
        age?: number;
        bio?: string;
        address?: {
          city?: string;
        };
      };
    };

    it("keeps metadata on surviving and dropped keys and treats dropped keys as set to undefined", () => {
      const bioRequiredMsg = "Bio is required";
      const cityRequiredMsg = "City is required";
      const existingBlurError = {
        path: "profile.bio" as const,
        type: "blur" as const,
        message: "Blur error",
        meta: {},
      };

      const bioValidator = vi.fn((value?: string) => (value ? null : bioRequiredMsg));
      const cityValidator = vi.fn((value?: string) => (value ? null : cityRequiredMsg));
      const bioValueSub = vi.fn();
      const cityValueSub = vi.fn();
      const bioMetaSub = vi.fn();

      const form = new FormControl<ProfileFormValues>({
        defaultValues: {
          profile: {
            age: 20,
            bio: "Engineer",
            address: { city: "Hanoi" },
          },
        },
        changeValidators: {
          "profile.bio": bioValidator,
          "profile.address.city": cityValidator,
        },
        valueSubscribers: {
          "profile.bio": bioValueSub,
          "profile.address.city": cityValueSub,
        },
      });

      form.setFieldMeta("profile.age", {
        ...DEFAULT_META,
        isBlurred: true,
      });
      form.setFieldMeta("profile.bio", {
        ...DEFAULT_META,
        isBlurred: true,
        errors: {
          ...DEFAULT_META.errors,
          blur: [existingBlurError],
        },
      });
      form.subscribeFieldMeta("profile.bio", bioMetaSub);

      form.setFieldValue("profile", { age: 25 });

      expect(form.getFieldMeta("profile.age")).toMatchObject({
        isBlurred: true,
        isTouched: true,
        isDirty: true,
      });

      expect(bioValidator).toHaveBeenCalledWith(undefined, form);
      expect(cityValidator).toHaveBeenCalledWith(undefined, form);

      expect(form.getFieldMeta("profile.bio")).toMatchObject({
        isBlurred: true,
        isTouched: true,
        isDirty: true,
        errors: {
          ...DEFAULT_META.errors,
          blur: [existingBlurError],
          change: [
            {
              path: "profile.bio",
              type: "change",
              message: bioRequiredMsg,
              meta: {},
            },
          ],
        },
      });

      expect(form.getFieldErrorMap("profile.address.city").change).toEqual([
        {
          path: "profile.address.city",
          type: "change",
          message: cityRequiredMsg,
          meta: {},
        },
      ]);

      expect(bioMetaSub).toHaveBeenCalledOnce();
      expect(bioValueSub).toHaveBeenCalledWith({
        value: undefined,
        oldValue: "Engineer",
        form,
        cause: DEFAULT_CHANGE_CAUSE,
      });
      expect(cityValueSub).toHaveBeenCalledWith({
        value: undefined,
        oldValue: "Hanoi",
        form,
        cause: DEFAULT_CHANGE_CAUSE,
      });
    });

    it("treats nested keys as set to undefined when replacing a plain object with undefined", () => {
      const bioValueSub = vi.fn();
      const form = new FormControl<ProfileFormValues>({
        defaultValues: {
          profile: {
            age: 20,
            bio: "Engineer",
          },
        },
        valueSubscribers: {
          "profile.bio": bioValueSub,
        },
      });

      form.setFieldMeta("profile.bio", {
        ...DEFAULT_META,
        isBlurred: true,
      });

      form.setFieldValue("profile", undefined, { dontValidate: true });

      expect(form.getFieldMeta("profile.bio")).toMatchObject({
        isBlurred: true,
        isTouched: true,
        isDirty: true,
      });
      expect(bioValueSub).toHaveBeenCalledWith({
        value: undefined,
        oldValue: "Engineer",
        form,
        cause: DEFAULT_CHANGE_CAUSE,
      });
    });
  });

  describe("recursive nested array replacement inside plain objects", () => {
    type NestedArrayFormValues = {
      profile: {
        name: string;
        tags?: string[];
      };
    };

    it("replaces nested array identities, clears old item state, and notifies removed item subscribers", async () => {
      vi.useFakeTimers();

      const debounceMs = 50;
      let resolveTagAsync: (value: string | null) => void = () => {};
      const removedItemMetaSub = vi.fn();
      const removedItemValueSub = vi.fn();
      const events: Array<{ type: string; replacedArray?: boolean }> = [];

      const form = new FormControl<NestedArrayFormValues>({
        defaultValues: {
          profile: {
            name: "Jane",
            tags: ["alpha", "beta"],
          },
        },
        changeAsyncValidators: {
          "profile.tags.[n]": () =>
            new Promise<string | null>((resolve) => {
              resolveTagAsync = resolve;
            }),
        },
        asyncDebounceMs: debounceMs,
      });

      form.setFieldMeta("profile.tags.0", {
        ...DEFAULT_META,
        isBlurred: true,
        errors: {
          ...DEFAULT_META.errors,
          blur: [
            {
              path: "profile.tags.0",
              type: "blur",
              message: "Old tag error",
              meta: {},
            },
          ],
        },
      });

      form.setFieldValue("profile.tags.1", "beta-edited");
      await vi.advanceTimersByTimeAsync(debounceMs);
      expect(form.getFieldMeta("profile.tags.1").isValidating).toBe(true);

      form.subscribeFieldMeta("profile.tags.1", removedItemMetaSub);
      form.subscribeFieldValue("profile.tags.1", removedItemValueSub);
      form._devBus.subscribe((event) =>
        events.push(event as { type: string; replacedArray?: boolean }),
      );

      form.setFieldValue("profile", { name: "Jane", tags: ["gamma"] }, { dontValidate: true });

      resolveTagAsync("Stale tag async error");
      await vi.runAllTimersAsync();

      expect(form.getFieldMeta("profile.tags.0")).toMatchObject({
        isBlurred: false,
        isTouched: true,
        isDirty: true,
        errors: DEFAULT_META.errors,
      });
      expect(form.getFieldMeta("profile.tags.1")).toEqual(DEFAULT_META);
      expect(form.meta.get().isValidating).toBe(false);
      expect(removedItemMetaSub).toHaveBeenCalledWith(DEFAULT_META);
      expect(removedItemValueSub).toHaveBeenCalledWith({
        value: undefined,
        oldValue: "beta-edited",
        form,
        cause: DEFAULT_CHANGE_CAUSE,
      });
      expect(events.find((event) => event.type === "field:value")).toMatchObject({
        type: "field:value",
        replacedArray: true,
      });

      vi.useRealTimers();
    });

    it("clears nested array items while treating the dropped array key itself as set to undefined", () => {
      const tagsRequiredMsg = "Tags required";
      const tagsValueSub = vi.fn();
      const itemMetaSub = vi.fn();
      const itemValueSub = vi.fn();

      const form = new FormControl<NestedArrayFormValues>({
        defaultValues: {
          profile: {
            name: "Jane",
            tags: ["alpha", "beta"],
          },
        },
        changeValidators: {
          "profile.tags": (value) => (value && value.length > 0 ? null : tagsRequiredMsg),
        },
        valueSubscribers: {
          "profile.tags": tagsValueSub,
          "profile.tags.0": itemValueSub,
        },
      });

      form.setFieldMeta("profile.tags", {
        ...DEFAULT_META,
        isBlurred: true,
      });
      form.setFieldMeta("profile.tags.0", {
        ...DEFAULT_META,
        isBlurred: true,
      });
      form.subscribeFieldMeta("profile.tags.0", itemMetaSub);

      form.setFieldValue("profile", { name: "Jane" });

      expect(form.getFieldMeta("profile.tags")).toMatchObject({
        isBlurred: true,
        isTouched: true,
        isDirty: true,
        errors: {
          ...DEFAULT_META.errors,
          change: [
            {
              path: "profile.tags",
              type: "change",
              message: tagsRequiredMsg,
              meta: {},
            },
          ],
        },
      });
      expect(tagsValueSub).toHaveBeenCalledWith({
        value: undefined,
        oldValue: ["alpha", "beta"],
        form,
        cause: DEFAULT_CHANGE_CAUSE,
      });

      expect(form.getFieldMeta("profile.tags.0")).toEqual(DEFAULT_META);
      expect(itemMetaSub).toHaveBeenCalledWith(DEFAULT_META);
      expect(itemValueSub).toHaveBeenCalledWith({
        value: undefined,
        oldValue: "alpha",
        form,
        cause: DEFAULT_CHANGE_CAUSE,
      });
    });
  });
});
