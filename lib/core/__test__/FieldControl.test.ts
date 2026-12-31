import { afterEach, beforeEach, describe, expect, it, test, vi } from "vitest";
import { DEFAULT_CHANGE_CAUSE, DEFAULT_META } from "../constants";
import { FieldControl } from "../FieldControl";
import { FormControl } from "../FormControl";
import { delay } from "../utils/delay";

const defaultValues = {
  name: "John",
  email: "john@example.com",
  profile: {
    age: 30,
  },
};

describe("FieldControl", () => {
  describe("constructor", () => {
    it("stores the form and field name", () => {
      const form = new FormControl({ defaultValues });
      const field = new FieldControl(form, "name");

      expect(field.form).toBe(form);
      expect(field.name).toBe("name");
      expect(field.defaultChangeCause).toBe(DEFAULT_CHANGE_CAUSE);
    });

    it("stores a custom defaultChangeCause when provided", () => {
      const form = new FormControl({ defaultValues });
      const field = new FieldControl(form, "name", { defaultChangeCause: "user" });

      expect(field.defaultChangeCause).toBe("user");
    });
  });

  describe("handleChange", () => {
    it("updates the field value through the form", () => {
      const form = new FormControl({ defaultValues });
      const field = new FieldControl(form, "name");

      field.handleChange("Jane");

      expect(form.getFieldValue("name")).toBe("Jane");
    });

    it("updates nested field values", () => {
      const form = new FormControl({ defaultValues });
      const field = new FieldControl(form, "profile.age");

      field.handleChange(25);

      expect(form.getFieldValue("profile.age")).toBe(25);
    });

    it("marks the field as touched and dirty", () => {
      const form = new FormControl({ defaultValues });
      const field = new FieldControl(form, "name");

      field.handleChange("Jane");

      expect(form.getFieldMeta("name")).toEqual({
        ...DEFAULT_META,
        isBlurred: false,
        isTouched: true,
        isDirty: true,
        isValidating: false,
      });
    });

    it("runs change validators", () => {
      const validator = vi.fn(() => "Name is required");
      const form = new FormControl({
        defaultValues,
        changeValidators: { name: validator },
      });
      const field = new FieldControl(form, "name");

      field.handleChange("");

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

    it("uses DEFAULT_CHANGE_CAUSE by default and allows per-call cause override", () => {
      const subscriber = vi.fn();
      const form = new FormControl({
        defaultValues,
        valueSubscribers: { name: subscriber },
      });
      const field = new FieldControl(form, "name");

      field.handleChange("Jane");
      expect(subscriber).toHaveBeenLastCalledWith(
        expect.objectContaining({
          value: "Jane",
          cause: DEFAULT_CHANGE_CAUSE,
        }),
      );

      field.handleChange("Janet", { cause: "user" });
      expect(subscriber).toHaveBeenLastCalledWith(
        expect.objectContaining({
          value: "Janet",
          cause: "user",
        }),
      );
    });

    it("uses configured defaultChangeCause and allows per-call cause override", () => {
      const subscriber = vi.fn();
      const form = new FormControl({
        defaultValues,
        valueSubscribers: { name: subscriber },
      });
      const field = new FieldControl(form, "name", { defaultChangeCause: "user" });

      field.handleChange("Jane");
      expect(subscriber).toHaveBeenLastCalledWith(
        expect.objectContaining({
          value: "Jane",
          cause: "user",
        }),
      );

      field.handleChange("Janet", { cause: "programmatic" });
      expect(subscriber).toHaveBeenLastCalledWith(
        expect.objectContaining({
          value: "Janet",
          cause: "programmatic",
        }),
      );
    });
  });

  describe("handleBlur", () => {
    beforeEach(() => {
      vi.useFakeTimers();
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    describe("blurred and touched state", () => {
      test("when field is not blurred, it marks the field as blurred and touched, notifies field and form subscribers", () => {
        const form = new FormControl({ defaultValues });
        const field = new FieldControl(form, "name");

        form.fieldMetaMap.set("name", {
          ...form.getFieldMeta("name"),
          isBlurred: false,
          isTouched: true,
        });

        const formSubscriber = vi.fn();
        const metaSubscriber = vi.fn();

        form.meta.subscribe(formSubscriber);
        form.subscribeFieldMeta("name", metaSubscriber);

        field.handleBlur();

        const newMeta = {
          ...form.getFieldMeta("name"),
          isBlurred: true,
          isTouched: true,
          isDirty: false,
          isValidating: false,
        };

        expect(form.getFieldMeta("name")).toEqual(newMeta);
        expect(formSubscriber).toHaveBeenCalledOnce();
        expect(metaSubscriber).toHaveBeenCalledExactlyOnceWith(newMeta);
      });

      test("when field is not touched, it marks the field as blurred and touched, notifies field and form subscribers", () => {
        const form = new FormControl({ defaultValues });
        const field = new FieldControl(form, "name");

        form.fieldMetaMap.set("name", {
          ...form.getFieldMeta("name"),
          isBlurred: true,
          isTouched: false,
        });

        const formSubscriber = vi.fn();
        const metaSubscriber = vi.fn();

        form.meta.subscribe(formSubscriber);
        form.subscribeFieldMeta("name", metaSubscriber);

        field.handleBlur();

        const newMeta = {
          ...form.getFieldMeta("name"),
          isBlurred: true,
          isTouched: true,
          isDirty: false,
          isValidating: false,
        };

        expect(form.getFieldMeta("name")).toEqual(newMeta);
        expect(formSubscriber).toHaveBeenCalledOnce();
        expect(metaSubscriber).toHaveBeenCalledExactlyOnceWith(newMeta);
      });

      it("preserves other meta when marking as blurred and touched", async () => {
        const form = new FormControl({
          defaultValues,
          changeAsyncValidators: {
            name: async () => {
              await delay(100);
              return "Async error";
            },
          },
          asyncDebounceMs: 100,
        });
        const field = new FieldControl(form, "name");

        form.setFieldValue("name", "Jane");
        await vi.advanceTimersByTimeAsync(100);

        field.handleBlur();

        expect(form.getFieldMeta("name")).toEqual({
          ...DEFAULT_META,
          isBlurred: true,
          isTouched: true,
          isDirty: true,
          isValidating: true,
        });
      });
    });

    describe("sync validation", () => {
      it("runs blur validators and stores errors", () => {
        const validator = vi.fn(() => "Email is required");
        const form = new FormControl({
          defaultValues,
          blurValidators: { email: validator },
        });
        const field = new FieldControl(form, "email");

        field.handleBlur();

        expect(validator).toHaveBeenCalledWith("john@example.com", form);
        expect(form.getFieldErrorMap("email").blur).toEqual([
          {
            path: "email",
            type: "blur",
            message: "Email is required",
            meta: {},
          },
        ]);
      });
    });

    describe("async validation", () => {
      it("runs blur async validators after debounce when sync validation passes", async () => {
        const asyncValidator = vi.fn(async () => "Async blur error");
        const form = new FormControl({
          defaultValues,
          blurAsyncValidators: { name: asyncValidator },
          asyncDebounceMs: 100,
        });
        const field = new FieldControl(form, "name");

        field.handleBlur();

        expect(asyncValidator).not.toHaveBeenCalled();

        await vi.advanceTimersByTimeAsync(100);

        expect(asyncValidator).toHaveBeenCalledWith("John", form);
        expect(form.getFieldErrorMap("name").blurAsync).toEqual([
          {
            path: "name",
            type: "blurAsync",
            message: "Async blur error",
            meta: {},
          },
        ]);
      });

      it("does not run blur async validation when sync validation fails", async () => {
        const asyncValidator = vi.fn(async () => "Async blur error");
        const form = new FormControl({
          defaultValues,
          blurValidators: { name: () => "Sync error" },
          blurAsyncValidators: { name: asyncValidator },
          asyncDebounceMs: 100,
        });
        const field = new FieldControl(form, "name");

        field.handleBlur();
        await vi.advanceTimersByTimeAsync(100);

        expect(asyncValidator).not.toHaveBeenCalled();
      });

      it("does not run blur async validation when no validator is registered", async () => {
        const form = new FormControl({ defaultValues });
        const field = new FieldControl(form, "name");
        const validateAsync = vi.spyOn(form, "validateAsync");

        field.handleBlur();
        await vi.advanceTimersByTimeAsync(300);

        expect(validateAsync).not.toHaveBeenCalled();
      });
    });

    describe("cleanup", () => {
      it("aborts the previous blur async validation on subsequent blur", async () => {
        let resolveFirstValidator: (value: string | undefined) => void = () => {};
        const firstValidator = vi.fn(
          () =>
            new Promise<string | undefined>((resolve) => {
              resolveFirstValidator = resolve;
            }),
        );
        const secondValidator = vi.fn(async () => "Second error");
        const form = new FormControl({
          defaultValues,
          blurAsyncValidators: { name: firstValidator },
          asyncDebounceMs: 100,
        });
        const field = new FieldControl(form, "name");

        field.handleBlur();
        await vi.advanceTimersByTimeAsync(100);

        expect(firstValidator).toHaveBeenCalledOnce();
        expect(form.getFieldMeta("name").isValidating).toBe(true);

        form.asyncValidators.blur.name = secondValidator;
        field.handleBlur();
        await vi.advanceTimersByTimeAsync(100);

        resolveFirstValidator("First error");
        await vi.runAllTimersAsync();

        expect(secondValidator).toHaveBeenCalledOnce();
        expect(form.getFieldErrorMap("name").blurAsync).toEqual([
          {
            path: "name",
            type: "blurAsync",
            message: "Second error",
            meta: {},
          },
        ]);
      });

      it("clears pending debounced blur validation on subsequent blur", async () => {
        const asyncValidator = vi.fn(async () => "Async blur error");
        const form = new FormControl({
          defaultValues,
          blurAsyncValidators: { name: asyncValidator },
          asyncDebounceMs: 100,
        });
        const field = new FieldControl(form, "name");

        field.handleBlur();
        await vi.advanceTimersByTimeAsync(50);
        field.handleBlur();
        await vi.advanceTimersByTimeAsync(100);

        expect(asyncValidator).toHaveBeenCalledOnce();
      });
    });

    describe("form meta", () => {
      it("updates form meta after blur", () => {
        const form = new FormControl({ defaultValues });
        const field = new FieldControl(form, "name");

        field.handleBlur();

        expect(form.meta.get().isTouched).toBe(true);
      });
    });

    // PERFORMANCE TESTS

    describe("should not notify field or form subscribers", () => {
      test("when field is already blurred and touched, no blur sync or async validator", () => {
        const form = new FormControl({ defaultValues });
        const field = new FieldControl(form, "name");
        const formSubscriber = vi.fn();
        const metaSubscriber = vi.fn();

        field.handleBlur();

        form.meta.subscribe(formSubscriber);
        form.subscribeFieldMeta("name", metaSubscriber);

        field.handleBlur();

        expect(formSubscriber).not.toHaveBeenCalled();
        expect(metaSubscriber).not.toHaveBeenCalled();
      });

      test("when field is already blurred and touched, no blur async validator, has blur sync validator but no errors", () => {
        const form = new FormControl({
          defaultValues,
          blurValidators: { name: () => null },
        });
        const field = new FieldControl(form, "name");
        const formSubscriber = vi.fn();
        const metaSubscriber = vi.fn();

        field.handleBlur();

        form.meta.subscribe(formSubscriber);
        form.subscribeFieldMeta("name", metaSubscriber);

        field.handleBlur();

        expect(formSubscriber).not.toHaveBeenCalled();
        expect(metaSubscriber).not.toHaveBeenCalled();
      });
    });
  });

  describe("handleTouch", () => {
    it("marks an untouched field as touched and notifies field and form subscribers", () => {
      const fieldName = "name";
      const form = new FormControl({ defaultValues });
      const field = new FieldControl(form, fieldName);
      const formSubscriber = vi.fn();
      const metaSubscriber = vi.fn();

      form.meta.subscribe(formSubscriber);
      form.subscribeFieldMeta(fieldName, metaSubscriber);

      field.handleTouch();

      const expectedMeta = {
        ...DEFAULT_META,
        isBlurred: false,
        isTouched: true,
        isDirty: false,
        isValidating: false,
      };

      expect(form.getFieldMeta(fieldName)).toEqual(expectedMeta);
      expect(form.meta.get().isTouched).toBe(true);
      expect(formSubscriber).toHaveBeenCalledOnce();
      expect(metaSubscriber).toHaveBeenCalledExactlyOnceWith(expectedMeta);
    });

    it("marks nested fields as touched", () => {
      const nestedField = "profile.age";
      const form = new FormControl({ defaultValues });
      const field = new FieldControl(form, nestedField);

      field.handleTouch();

      expect(form.getFieldMeta(nestedField).isTouched).toBe(true);
      expect(form.meta.get().isTouched).toBe(true);
    });

    it("preserves other meta when marking as touched", () => {
      const fieldName = "name";
      const form = new FormControl({ defaultValues });
      const field = new FieldControl(form, fieldName);

      form.setFieldMeta(fieldName, {
        ...DEFAULT_META,
        isBlurred: true,
        isTouched: false,
        isDirty: true,
        isValidating: true,
      });

      const prevErrors = form.getFieldMeta(fieldName).errors;

      field.handleTouch();

      const nextMeta = form.getFieldMeta(fieldName);

      expect(nextMeta).toEqual({
        ...DEFAULT_META,
        isBlurred: true,
        isTouched: true,
        isDirty: true,
        isValidating: true,
      });
      expect(nextMeta.errors).toBe(prevErrors);
    });

    it("does not run validators or notify value subscribers", () => {
      const fieldName = "name";
      const changeValidator = vi.fn(() => "Change error");
      const blurValidator = vi.fn(() => "Blur error");
      const changeAsyncValidator = vi.fn(async () => "Change async error");
      const blurAsyncValidator = vi.fn(async () => "Blur async error");
      const valueSubscriber = vi.fn();
      const form = new FormControl({
        defaultValues,
        changeValidators: { [fieldName]: changeValidator },
        blurValidators: { [fieldName]: blurValidator },
        changeAsyncValidators: { [fieldName]: changeAsyncValidator },
        blurAsyncValidators: { [fieldName]: blurAsyncValidator },
        valueSubscribers: { [fieldName]: valueSubscriber },
      });
      const field = new FieldControl(form, fieldName);

      field.handleTouch();

      expect(changeValidator).not.toHaveBeenCalled();
      expect(blurValidator).not.toHaveBeenCalled();
      expect(changeAsyncValidator).not.toHaveBeenCalled();
      expect(blurAsyncValidator).not.toHaveBeenCalled();
      expect(valueSubscriber).not.toHaveBeenCalled();
    });

    it("does not notify field or form subscribers when field is already touched", () => {
      const fieldName = "name";
      const form = new FormControl({ defaultValues });
      const field = new FieldControl(form, fieldName);
      const formSubscriber = vi.fn();
      const metaSubscriber = vi.fn();

      field.handleTouch();

      form.meta.subscribe(formSubscriber);
      form.subscribeFieldMeta(fieldName, metaSubscriber);

      field.handleTouch();

      expect(formSubscriber).not.toHaveBeenCalled();
      expect(metaSubscriber).not.toHaveBeenCalled();
    });
  });

  describe("store API (getMeta, subscribeMeta, getValue, subscribeValue, form.getField)", () => {
    it("caches FieldControl instances per field on FormControl.getField", () => {
      const form = new FormControl({ defaultValues });

      const first = form.getField("name");
      const second = form.getField("name");
      const other = form.getField("email");

      expect(first).toBe(second);
      expect(first).not.toBe(other);
    });

    it("prunes unsubscribed FieldControls on reset while keeping subscribed ones", () => {
      const form = new FormControl({ defaultValues });

      const subscribedField = form.getField("name");
      const unsubscribedField = form.getField("email");
      const unsub = subscribedField.subscribeMeta(() => {});

      form.reset();

      expect(form.getField("name")).toBe(subscribedField);
      expect(form.getField("email")).not.toBe(unsubscribedField);

      unsub();
    });

    it("returns a referentially stable meta until meta changes", () => {
      const form = new FormControl({ defaultValues });
      const field = form.getField("name");

      const meta1 = field.getMeta();
      const meta2 = field.getMeta();

      expect(meta1).toBe(meta2);
      expect(meta1).toBe(DEFAULT_META);

      field.handleChange("Jane");
      const meta3 = field.getMeta();

      expect(meta3).not.toBe(meta1);
      expect(meta3.isDirty).toBe(true);
      expect(field.getMeta()).toBe(meta3);

      // Value-only change keeps meta reference stable
      field.handleChange("Janet");
      expect(field.getMeta()).toBe(meta3);
    });

    it("updates meta when validation errors change", () => {
      const form = new FormControl({
        defaultValues,
        changeValidators: {
          name: (v) => (v.length < 3 ? "Too short" : null),
        },
      });
      const field = form.getField("name");

      field.handleChange("A");
      const errorMeta = field.getMeta();
      expect(errorMeta.errors.change).toHaveLength(1);
      expect(errorMeta.errors.change[0].message).toBe("Too short");

      field.handleChange("Alice");
      const validMeta = field.getMeta();
      expect(validMeta).not.toBe(errorMeta);
      expect(validMeta.errors.change).toEqual([]);
    });

    it("subscribes to field meta and value changes independently via FieldControl", () => {
      const form = new FormControl({ defaultValues });
      const field = form.getField("name");
      const metaListener = vi.fn();
      const valueListener = vi.fn();

      const unsubMeta = field.subscribeMeta(metaListener);
      const unsubValue = field.subscribeValue(valueListener);

      expect(field.getValue()).toBe("John");

      field.handleBlur();
      expect(metaListener).toHaveBeenCalledTimes(1);
      expect(valueListener).not.toHaveBeenCalled();

      field.handleChange("Jane");
      expect(field.getValue()).toBe("Jane");
      expect(metaListener).toHaveBeenCalledTimes(2);
      expect(valueListener).toHaveBeenCalledTimes(1);

      // Second value change with unchanged meta only notifies valueListener
      field.handleChange("Janet");
      expect(field.getValue()).toBe("Janet");
      expect(metaListener).toHaveBeenCalledTimes(2);
      expect(valueListener).toHaveBeenCalledTimes(2);

      unsubMeta();
      unsubValue();
    });
  });
});
