import { describe, expect, it, vi } from "vitest";
import { DEFAULT_FORM_META, DEFAULT_META } from "../constants";
import { FieldArrayControl } from "../FieldArrayControl";
import { FormControl } from "../FormControl";

const defaultValues = {
  name: "",
  email: "",
  profile: {
    age: 0,
  },
  links: ["https://abc.com", "https://xyz.com"],
};

describe("FormControl", () => {
  describe("constructor", () => {
    it("creates valueSubjects and registers subscribers for configured fields", () => {
      const nameSubscriber = vi.fn();
      const profileAgeSubscriber = vi.fn();
      const form = new FormControl({
        defaultValues,
        valueSubscribers: {
          name: nameSubscriber,
          "profile.age": profileAgeSubscriber,
        },
      });

      expect(form.valueSubjects.get("name")).toBeDefined();
      expect(form.valueSubjects.get("profile.age")).toBeDefined();
      expect(form.valueSubjects.get("name")?.observers).toContain(nameSubscriber);
      expect(form.valueSubjects.get("profile.age")?.observers).toContain(profileAgeSubscriber);
      expect(form.unsubscribers).toHaveLength(2);
    });
  });

  describe("getFieldArray", () => {
    it("returns a new FieldArrayControl instance on each call and forwards options", () => {
      const form = new FormControl({ defaultValues });

      const first = form.getFieldArray("links");
      const second = form.getFieldArray("links", { defaultChangeCause: "user" });

      expect(first).toBeInstanceOf(FieldArrayControl);
      expect(second).toBeInstanceOf(FieldArrayControl);
      expect(first).not.toBe(second);
      expect(first.form).toBe(form);
      expect(first.name).toBe("links");
      expect(first.defaultChangeCause).toBe("programmatic");
      expect(second.defaultChangeCause).toBe("user");
      expect(first.getValue()).toEqual(defaultValues.links);
    });
  });

  describe("setFieldMeta", () => {
    it("updates field meta with a value updater", () => {
      const form = new FormControl({ defaultValues });

      form.setFieldMeta("name", {
        ...form.getFieldMeta("name"),
        isBlurred: false,
        isTouched: true,
        isDirty: false,
        isValidating: false,
      });

      expect(form.getFieldMeta("name")).toEqual({
        ...DEFAULT_META,
        isBlurred: false,
        isTouched: true,
        isDirty: false,
        isValidating: false,
      });
    });

    it("updates field meta with a function updater", () => {
      const form = new FormControl({ defaultValues });

      form.setFieldMeta("name", (current) => ({
        ...current,
        isTouched: true,
      }));

      expect(form.getFieldMeta("name").isTouched).toBe(true);
    });

    it("calls syncMeta", () => {
      const form = new FormControl({ defaultValues });
      const syncMeta = vi.spyOn(form, "syncMeta");

      form.setFieldMeta("name", {
        ...form.getFieldMeta("name"),
        isBlurred: false,
        isTouched: true,
        isDirty: false,
        isValidating: false,
      });

      expect(syncMeta).toHaveBeenCalledOnce();
    });
  });

  describe("handleSubmit", () => {
    it("calls onSubmit with current values when all validators pass", () => {
      const onSubmit = vi.fn();
      const form = new FormControl({
        defaultValues,
        changeValidators: {
          name: (value) => (value.length > 0 ? null : "Name is required"),
        },
        blurValidators: {
          email: (value) => (value.includes("@") ? null : "Invalid email"),
        },
        onSubmit,
      });

      form.setFieldValue("name", "Jane", { dontValidate: true });
      form.setFieldValue("email", "jane@example.com", { dontValidate: true });

      form.handleSubmit();

      expect(onSubmit).toHaveBeenCalledOnce();
      expect(onSubmit).toHaveBeenCalledWith({
        values: {
          name: "Jane",
          email: "jane@example.com",
          profile: { age: 0 },
          links: defaultValues.links,
        },
        form,
      });
    });

    it("calls onSubmit when no validators are registered", () => {
      const onSubmit = vi.fn();
      const form = new FormControl({ defaultValues, onSubmit });

      form.handleSubmit();

      expect(onSubmit).toHaveBeenCalledOnce();
      expect(onSubmit).toHaveBeenCalledWith({ values: defaultValues, form });
    });

    it("does not call onSubmit when change validation fails", () => {
      const onSubmit = vi.fn();
      const onSubmitFailed = vi.fn();
      const form = new FormControl({
        defaultValues,
        changeValidators: {
          name: () => "Name is required",
        },
        onSubmit,
        onSubmitFailed,
      });

      form.handleSubmit();

      expect(onSubmit).not.toHaveBeenCalled();
      expect(onSubmitFailed).toHaveBeenCalledOnce();
      expect(onSubmitFailed).toHaveBeenCalledWith({
        form,
        errors: {
          name: form.getFieldErrorMap("name"),
        },
      });
    });

    it("does not call onSubmit when blur validation fails", () => {
      const onSubmit = vi.fn();
      const onSubmitFailed = vi.fn();
      const form = new FormControl({
        defaultValues,
        blurValidators: {
          email: () => "Email is required",
        },
        onSubmit,
        onSubmitFailed,
      });

      form.handleSubmit();

      expect(onSubmit).not.toHaveBeenCalled();
      expect(onSubmitFailed).toHaveBeenCalledOnce();
      expect(onSubmitFailed).toHaveBeenCalledWith({
        form,
        errors: {
          email: form.getFieldErrorMap("email"),
        },
      });
    });

    it("calls onSubmitFailed when any validator fails", () => {
      const onSubmitFailed = vi.fn();
      const form = new FormControl({
        defaultValues,
        changeValidators: {
          name: () => "Name is required",
        },
        blurValidators: {
          email: () => "Email is required",
        },
        onSubmitFailed,
      });

      form.handleSubmit();

      expect(onSubmitFailed).toHaveBeenCalledOnce();
      expect(onSubmitFailed).toHaveBeenCalledWith({
        form,
        errors: {
          name: form.getFieldErrorMap("name"),
          email: form.getFieldErrorMap("email"),
        },
      });
    });

    it("does not pass field with no errors into errors argument of onSubmitFailed", () => {
      const onSubmitFailed = vi.fn();
      const form = new FormControl({
        defaultValues,
        changeValidators: {
          name: (value) => (value.length > 0 ? null : "Name is required"),
          email: () => "Email is required",
        },
        onSubmitFailed,
      });

      form.handleSubmit();
      onSubmitFailed.mockClear();
      form.setFieldValue("name", "Jane");
      form.handleSubmit();

      expect(onSubmitFailed).toHaveBeenCalledOnce();
      expect(onSubmitFailed).toHaveBeenCalledWith({
        form,
        errors: {
          email: form.getFieldErrorMap("email"),
          // no name error here
        },
      });
    });

    it("runs all change and blur validators", () => {
      const changeValidator = vi.fn(() => null);
      const blurValidator = vi.fn(() => null);

      const form = new FormControl({
        defaultValues,
        changeValidators: {
          "links.[n]": changeValidator,
        },
        blurValidators: {
          name: blurValidator,
          "profile.age": blurValidator,
        },
      });

      const runSyncValidator = vi.spyOn(form, "_runSyncValidator");

      form.handleSubmit();

      expect(changeValidator).toHaveBeenCalledTimes(defaultValues.links.length);
      expect(changeValidator.mock.calls).toEqual(defaultValues.links.map((link) => [link, form]));

      expect(blurValidator).toHaveBeenCalledTimes(2);
      expect(blurValidator.mock.calls).toEqual([
        ["", form],
        [0, form],
      ]);

      expect(runSyncValidator).toHaveBeenCalledTimes(defaultValues.links.length + 2);
    });

    it("stores sync validation errors in field error maps", () => {
      const form = new FormControl({
        defaultValues,
        changeValidators: {
          name: () => "Name is required",
        },
        blurValidators: {
          email: () => "Email is required",
        },
      });

      form.handleSubmit();

      expect(form.getFieldErrorMap("name").change).toEqual([
        {
          path: "name",
          type: "change",
          message: "Name is required",
          meta: {},
        },
      ]);
      expect(form.getFieldErrorMap("email").blur).toEqual([
        {
          path: "email",
          type: "blur",
          message: "Email is required",
          meta: {},
        },
      ]);
    });

    it("marks validated fields as touched", () => {
      const form = new FormControl({
        defaultValues,
        changeValidators: {
          name: () => null,
        },
        blurValidators: {
          email: () => null,
        },
      });

      form.handleSubmit();

      expect(form.getFieldMeta("name").isTouched).toBe(true);
      expect(form.getFieldMeta("email").isTouched).toBe(true);
    });

    it("sets form meta isTouched to true", () => {
      const form = new FormControl({
        defaultValues,
        changeValidators: {
          name: () => "Name is required",
        },
      });

      form.handleSubmit();

      expect(form.meta.get().isTouched).toBe(true);
    });

    it("keeps form meta isTouched true when no validators are registered", () => {
      const form = new FormControl({ defaultValues });

      form.handleSubmit();

      expect(form.meta.get()).toEqual({
        isBlurred: false,
        isTouched: true,
        isDirty: false,
        isValidating: false,
        submitCount: 1,
      });
    });

    it("notifies form meta subscribers only once on submit", () => {
      const subscriber = vi.fn();
      const form = new FormControl({
        defaultValues,
        changeValidators: {
          name: () => "Name is required",
        },
      });

      form.meta.subscribe(subscriber);
      form.handleSubmit();

      expect(subscriber).toHaveBeenCalledOnce();
      expect(subscriber).toHaveBeenCalledWith({
        isBlurred: false,
        isTouched: true,
        isDirty: false,
        isValidating: false,
        submitCount: 1,
      });
    });

    it("clears stale sync errors when validation passes on submit", () => {
      const onSubmit = vi.fn();
      const onSubmitFailed = vi.fn();
      const emailMetaSubscriber = vi.fn();
      const validName = "Jane";
      const validEmail = "jane@example.com";

      const form = new FormControl({
        defaultValues,
        changeValidators: {
          name: (value) => (value.length > 0 ? null : "Name is required"),
        },
        blurValidators: {
          email: (value) => (value.includes("@") ? null : "Invalid email"),
        },
        onSubmit,
        onSubmitFailed,
      });

      form.validateSync("name", "change");
      form.validateSync("email", "blur");

      expect(form.getFieldErrorMap("name").change).toHaveLength(1);
      expect(form.getFieldErrorMap("email").blur).toHaveLength(1);

      form.setFieldValue("name", validName, { dontValidate: true });
      form.setFieldValue("email", validEmail);
      form.subscribeFieldMeta("email", emailMetaSubscriber);

      form.handleSubmit();

      expect(form.getFieldErrorMap("name").change).toEqual([]);
      expect(form.getFieldErrorMap("email").blur).toEqual([]);
      expect(emailMetaSubscriber).toHaveBeenCalledOnce();
      expect(onSubmit).toHaveBeenCalledOnce();
      expect(onSubmitFailed).not.toHaveBeenCalled();
    });

    it("fails submit when existing async errors are present", async () => {
      const onSubmit = vi.fn();
      const onSubmitFailed = vi.fn();
      const asyncErrorMessage = "Username is taken";

      const form = new FormControl({
        defaultValues,
        changeAsyncValidators: {
          name: async () => asyncErrorMessage,
        },
        blurAsyncValidators: {
          email: async () => "Email is already registered",
        },
        onSubmit,
        onSubmitFailed,
      });

      await form.validateAsync("name", "change");
      await form.validateAsync("email", "blur");

      form.handleSubmit();

      expect(onSubmit).not.toHaveBeenCalled();
      expect(onSubmitFailed).toHaveBeenCalledOnce();
      expect(onSubmitFailed).toHaveBeenCalledWith({
        form,
        errors: {
          name: form.getFieldErrorMap("name"),
          email: form.getFieldErrorMap("email"),
        },
      });
    });

    it("increments submit count", () => {
      const form = new FormControl({ defaultValues });

      form.handleSubmit();

      expect(form.meta.get().submitCount).toBe(1);
    });

    it("does not run async validators", async () => {
      vi.useFakeTimers();

      const asyncValidator = vi.fn(async () => "Async error");
      const onSubmit = vi.fn();
      const form = new FormControl({
        defaultValues,
        changeAsyncValidators: {
          name: asyncValidator,
        },
        onSubmit,
      });

      form.handleSubmit();
      await vi.advanceTimersByTimeAsync(300);

      expect(asyncValidator).not.toHaveBeenCalled();
      expect(onSubmit).toHaveBeenCalledOnce();
      expect(onSubmit).toHaveBeenCalledWith({ values: defaultValues, form });

      vi.useRealTimers();
    });
  });

  describe("reset", () => {
    it("restores values to cloned default values", () => {
      const form = new FormControl({ defaultValues });

      form.setFieldValue("name", "Jane", { dontValidate: true });
      form.setFieldValue("profile.age", 25, { dontValidate: true });

      form.reset();

      expect(form.values).toEqual(defaultValues);
      expect(form.values).not.toBe(defaultValues);
      expect(form.values.profile).not.toBe(defaultValues.profile);
    });

    it("does not mutate default values when values change after reset", () => {
      const form = new FormControl({ defaultValues });

      form.setFieldValue("name", "Jane", { dontValidate: true });
      form.reset();
      form.setFieldValue("name", "Updated", { dontValidate: true });

      expect(form.getFieldValue("name")).toBe("Updated");
      expect(form._defaultValues.name).toBe("");
    });

    it("clears field meta and errors", () => {
      const form = new FormControl({
        defaultValues,
        changeValidators: {
          name: () => "Name is required",
        },
      });

      form.setFieldValue("name", "");
      form.handleSubmit();

      form.reset();

      expect(form.getFieldMeta("name")).toEqual(DEFAULT_META);
      expect(form.getFieldErrorMap("name")).toEqual({
        change: [],
        blur: [],
        changeAsync: [],
        blurAsync: [],
      });
    });

    it("resets form meta to default including submit count", () => {
      const form = new FormControl({
        defaultValues,
        changeValidators: {
          name: () => "Name is required",
        },
      });

      form.setFieldValue("name", "Jane", { dontValidate: true });
      form.handleSubmit();

      form.reset();

      expect(form.meta.get()).toEqual(DEFAULT_FORM_META);
    });

    it("notifies field meta subscribers with reset meta", () => {
      const form = new FormControl({
        defaultValues,
        changeValidators: {
          name: () => "Name is required",
        },
      });
      const subscriber = vi.fn();

      form.subscribeFieldMeta("name", subscriber);
      form.setFieldValue("name", "Jane");
      subscriber.mockClear();

      form.reset();

      expect(subscriber).toHaveBeenCalledOnce();
      expect(subscriber).toHaveBeenCalledWith(DEFAULT_META);
    });

    it("notifies meta subscribers with default form meta", () => {
      const form = new FormControl({ defaultValues });
      const subscriber = vi.fn();

      form.meta.subscribe(subscriber);
      form.setFieldValue("name", "Jane", { dontValidate: true });
      form.handleSubmit();
      subscriber.mockClear();

      form.reset();

      expect(subscriber).toHaveBeenCalledOnce();
      expect(subscriber).toHaveBeenCalledWith({
        isBlurred: false,
        isTouched: false,
        isDirty: false,
        isValidating: false,
        submitCount: 0,
      });
    });

    it("notifies value subscribers with default values", () => {
      const form = new FormControl({
        defaultValues,
      });
      const subscriber = vi.fn();

      form.subscribeFieldValue("name", subscriber);
      form.setFieldValue("name", "Jane");
      subscriber.mockClear();

      form.reset();

      expect(subscriber).toHaveBeenCalledOnce();
      expect(subscriber).toHaveBeenCalledWith(
        expect.objectContaining({
          value: defaultValues.name,
        }),
      );
    });

    it("clears pending async validation timers", async () => {
      vi.useFakeTimers();

      const asyncValidator = vi.fn(async () => "Async error");
      const form = new FormControl({
        defaultValues,
        changeAsyncValidators: {
          name: asyncValidator,
        },
        asyncDebounceMs: 100,
      });

      form.setFieldValue("name", "Jane");
      form.reset();
      await vi.advanceTimersByTimeAsync(100);

      expect(asyncValidator).not.toHaveBeenCalled();
      expect(form.getFieldMeta("name").isValidating).toBe(false);

      vi.useRealTimers();
    });

    it("aborts in-flight async validation and clears validating state", async () => {
      vi.useFakeTimers();

      let resolveValidator: (value: string) => void = () => {};
      const asyncValidator = vi.fn(
        () =>
          new Promise<string>((resolve) => {
            resolveValidator = resolve;
          }),
      );
      const form = new FormControl({
        defaultValues,
        changeAsyncValidators: {
          name: asyncValidator,
        },
        asyncDebounceMs: 100,
      });

      form.setFieldValue("name", "Jane");
      await vi.advanceTimersByTimeAsync(100);

      expect(form.getFieldMeta("name").isValidating).toBe(true);

      form.reset();
      resolveValidator("Async error");
      await Promise.resolve();

      expect(form.getFieldMeta("name").isValidating).toBe(false);
      expect(form.getFieldErrorMap("name").changeAsync).toEqual([]);

      vi.useRealTimers();
    });
  });
});
