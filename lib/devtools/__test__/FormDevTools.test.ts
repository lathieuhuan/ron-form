import { describe, expect, it, vi } from "vitest";
import {
  DEFAULT_META,
  FieldArrayControl,
  type FormApi,
  FormControl,
  RonFormError,
} from "../../core";
import { FormCore } from "../../core/FormCore";
import { createFormDevTools, filterDevToolsEvents, getEventCategory, getEventPath } from "../index";

type TestValues = {
  name: string;
  email: string;
  profile: {
    age: number;
  };
  tags: string[];
  notArray: string;
};

const defaultValues: TestValues = {
  name: "Jane",
  email: "jane@example.com",
  profile: { age: 30 },
  tags: ["a", "b"],
  notArray: "hello",
};

const FORM_A_ID = "checkout";
const FORM_B_ID = "profile";
const FORM_A_NAME = "Checkout Form";
const FORM_B_NAME = "Profile Form";

describe("createFormDevTools", () => {
  describe("multi-form registry and lifecycle cleanup", () => {
    it("registers multiple forms, auto-generates ids/names, and cleans up on unsubscribe", () => {
      const devtools = createFormDevTools();
      const formA = new FormControl({ defaultValues });
      const formB = new FormControl({ defaultValues });

      expect(devtools.getSnapshot()).toEqual({
        paused: false,
        selectedFormId: null,
        forms: [],
        errorCount: 0,
        warnCount: 0,
      });

      const unsubA = devtools.register(formA);
      const unsubB = devtools.register(formB, { id: FORM_B_ID, name: FORM_B_NAME });

      expect(formA._hasDevObservers()).toBe(true);
      expect(formB._hasDevObservers()).toBe(true);

      const snapshot = devtools.getSnapshot();
      expect(snapshot.selectedFormId).toBe("form-1");
      expect(snapshot.forms.map((f) => ({ id: f.id, name: f.name }))).toEqual([
        { id: "form-1", name: "Form 1" },
        { id: FORM_B_ID, name: FORM_B_NAME },
      ]);

      // Unsubscribing selected form falls back to remaining form
      unsubA();
      expect(formA._hasDevObservers()).toBe(false);
      expect(devtools.getSnapshot().selectedFormId).toBe(FORM_B_ID);
      expect(devtools.getSnapshot().forms).toHaveLength(1);

      // Idempotent double unsubscribe
      unsubA();
      expect(devtools.getSnapshot().forms).toHaveLength(1);

      unsubB();
      expect(formB._hasDevObservers()).toBe(false);
      expect(devtools.getSnapshot().selectedFormId).toBeNull();
      expect(devtools.getSnapshot().forms).toHaveLength(0);
    });

    it("accepts FormApi references and ref-counts duplicate registrations of the same form", () => {
      const devtools = createFormDevTools();
      const control = new FormControl({ defaultValues });
      const formApi: FormApi<TestValues> = control;

      const unsub1 = devtools.register(formApi, { id: FORM_A_ID, name: "Initial" });
      const unsub2 = devtools.register(formApi, { name: FORM_A_NAME });

      expect(devtools.getSnapshot().forms).toHaveLength(1);
      expect(devtools.getFormSnapshot(FORM_A_ID)?.name).toBe(FORM_A_NAME);

      // Single event should only be recorded once despite duplicate register
      formApi.setFieldValue("name", "Alex", { dontValidate: true });
      const valueEvents = devtools.getEvents(FORM_A_ID, { types: ["field:value"] });
      expect(valueEvents).toHaveLength(1);

      unsub1();
      expect(devtools.getSnapshot().forms).toHaveLength(1);
      expect(control._hasDevObservers()).toBe(true);

      unsub2();
      expect(devtools.getSnapshot().forms).toHaveLength(0);
      expect(control._hasDevObservers()).toBe(false);
    });

    it("throws RonFormError on duplicate id for a different form, conflicting id, or invalid target", () => {
      const devtools = createFormDevTools();
      const formA = new FormControl({ defaultValues });
      const formB = new FormControl({ defaultValues });

      devtools.register(formA, { id: FORM_A_ID });

      expect(() => devtools.register(formB, { id: FORM_A_ID })).toThrow(RonFormError);
      expect(() => devtools.register(formA, { id: "different-id" })).toThrow(RonFormError);
      expect(() => devtools.register({} as unknown as FormApi<TestValues>)).toThrow(RonFormError);

      devtools.destroy();
    });

    it("destroy unsubscribes all forms and listeners", () => {
      const devtools = createFormDevTools();
      const formA = new FormControl({ defaultValues });
      const formB = new FormControl({ defaultValues });
      const listener = vi.fn();

      devtools.register(formA, { id: FORM_A_ID });
      devtools.register(formB, { id: FORM_B_ID });
      devtools.subscribe(listener);
      listener.mockClear();

      devtools.destroy();

      expect(formA._hasDevObservers()).toBe(false);
      expect(formB._hasDevObservers()).toBe(false);
      expect(devtools.getSnapshot().forms).toEqual([]);
      expect(devtools.getSnapshot().selectedFormId).toBeNull();

      formA.setFieldValue("name", "Ignored", { dontValidate: true });
      expect(listener).not.toHaveBeenCalled();
    });
  });

  describe("ring buffer, monotonic IDs, and unread diagnostic counts", () => {
    it("evicts oldest events beyond maxEvents while keeping unread error/warn counts accurate", () => {
      const devtools = createFormDevTools({ maxEvents: 3 });
      const form = new FormControl({ defaultValues });
      const tagsArray = new FieldArrayControl("tags", form);

      devtools.register(form, { id: FORM_A_ID });

      // 1) error diagnostic (id 1)
      form.setFieldValue("profile.age.bad" as "name", "x" as never);
      // 2) warn diagnostic (id 2)
      tagsArray.remove(99);
      // 3-6) 4 value+meta updates to push diagnostics out of the 3-item ring buffer
      form.setFieldValue("name", "One", { dontValidate: true });
      form.setFieldValue("name", "Two", { dontValidate: true });

      const formSnap = devtools.getFormSnapshot(FORM_A_ID);
      expect(formSnap).toBeDefined();
      expect(formSnap?.events).toHaveLength(3);
      expect(formSnap?.totalEvents).toBe(6);
      expect(formSnap?.droppedEvents).toBe(3);

      // Sequence IDs are strictly monotonic and retained the latest 3
      expect(formSnap?.events.map((e) => e.id)).toEqual([4, 5, 6]);

      // Unread error/warn counts survive ring-buffer eviction
      expect(formSnap?.errorCount).toBe(1);
      expect(formSnap?.warnCount).toBe(1);
      expect(devtools.getSnapshot().errorCount).toBe(1);
      expect(devtools.getSnapshot().warnCount).toBe(1);

      // markDiagnosticsRead resets unread counts without clearing timeline
      devtools.markDiagnosticsRead(FORM_A_ID);
      expect(devtools.getFormSnapshot(FORM_A_ID)?.errorCount).toBe(0);
      expect(devtools.getFormSnapshot(FORM_A_ID)?.warnCount).toBe(0);
      expect(devtools.getFormSnapshot(FORM_A_ID)?.events).toHaveLength(3);

      // clear resets both events and counts
      tagsArray.remove(99);
      expect(devtools.getFormSnapshot(FORM_A_ID)?.warnCount).toBe(1);

      devtools.clear(FORM_A_ID);
      expect(devtools.getFormSnapshot(FORM_A_ID)?.events).toEqual([]);
      expect(devtools.getFormSnapshot(FORM_A_ID)?.warnCount).toBe(0);
      expect(devtools.getFormSnapshot(FORM_A_ID)?.totalEvents).toBe(0);
      expect(devtools.getFormSnapshot(FORM_A_ID)?.droppedEvents).toBe(0);
    });

    it("handles maxEvents: 0 by dropping events while still tracking counts", () => {
      const devtools = createFormDevTools({ maxEvents: 0 });
      const form = new FormControl({ defaultValues });

      devtools.register(form, { id: FORM_A_ID });
      form.setFieldValue("profile.age.bad" as "name", "x" as never);

      const snap = devtools.getFormSnapshot(FORM_A_ID);
      expect(snap?.events).toEqual([]);
      expect(snap?.totalEvents).toBe(1);
      expect(snap?.droppedEvents).toBe(1);
      expect(snap?.errorCount).toBe(1);
    });
  });

  describe("diagnostic stack capture", () => {
    it("captures call-site stack synchronously for diagnostic events by default", () => {
      const devtools = createFormDevTools();
      const form = new FormControl({ defaultValues });
      devtools.register(form, { id: FORM_A_ID });

      function triggerInvalidWriteFromCaller() {
        form.setFieldValue("profile.age.bad" as "name", "x" as never);
      }

      form.setFieldValue("name", "Valid", { dontValidate: true });
      triggerInvalidWriteFromCaller();

      const events = devtools.getEvents(FORM_A_ID);
      const valueEntry = events.find((e) => e.event.type === "field:value");
      const diagEntry = events.find((e) => e.event.type === "diagnostic");

      expect(valueEntry?.stack).toBeUndefined();
      expect(diagEntry?.stack).toBeDefined();
      expect(diagEntry?.stack).toContain("triggerInvalidWriteFromCaller");
    });

    it("omits stack when captureStack is false", () => {
      const devtools = createFormDevTools({ captureStack: false });
      const form = new FormControl({ defaultValues });
      devtools.register(form, { id: FORM_A_ID });

      form.setFieldValue("profile.age.bad" as "name", "x" as never);

      const diagnostics = devtools.getDiagnostics(FORM_A_ID);
      expect(diagnostics).toHaveLength(1);
      expect(diagnostics[0].stack).toBeUndefined();
    });
  });

  describe("reactive store, pause/resume, and selection", () => {
    it("returns referentially stable snapshots between updates and preserves unaffected form snapshots", () => {
      const devtools = createFormDevTools();
      const formA = new FormControl({ defaultValues });
      const formB = new FormControl({ defaultValues });
      const listener = vi.fn();

      devtools.subscribe(listener);
      devtools.register(formA, { id: FORM_A_ID });
      devtools.register(formB, { id: FORM_B_ID });

      const snap1 = devtools.getSnapshot();
      const snap2 = devtools.getSnapshot();
      expect(snap1).toBe(snap2);

      const formBSnapBefore = devtools.getFormSnapshot(FORM_B_ID);
      listener.mockClear();

      formA.setFieldValue("name", "Updated", { dontValidate: true });

      expect(listener).toHaveBeenCalled();
      const snap3 = devtools.getSnapshot();
      expect(snap3).not.toBe(snap1);
      expect(devtools.getFormSnapshot(FORM_A_ID)?.debugSnapshot.values).toMatchObject({
        name: "Updated",
      });
      // Unchanged sibling form retains its cached snapshot reference
      expect(devtools.getFormSnapshot(FORM_B_ID)).toBe(formBSnapBefore);
    });

    it("pauses event recording and catches up live debugSnapshot on resume", () => {
      const devtools = createFormDevTools();
      const form = new FormControl({ defaultValues });
      const listener = vi.fn();

      devtools.register(form, { id: FORM_A_ID });
      devtools.subscribe(listener);

      devtools.pause();
      expect(devtools.isPaused()).toBe(true);
      expect(devtools.getSnapshot().paused).toBe(true);

      listener.mockClear();
      form.setFieldValue("name", "WhilePaused", { dontValidate: true });
      form.setFieldValue("profile.age.bad" as "name", "x" as never);

      expect(listener).not.toHaveBeenCalled();
      expect(devtools.getEvents(FORM_A_ID)).toHaveLength(0);
      expect(devtools.getSnapshot().errorCount).toBe(0);

      devtools.resume();
      expect(devtools.isPaused()).toBe(false);
      expect(listener).toHaveBeenCalledTimes(1);
      expect(devtools.getFormSnapshot(FORM_A_ID)?.debugSnapshot.values).toMatchObject({
        name: "WhilePaused",
      });

      form.setFieldValue("name", "AfterResume", { dontValidate: true });
      expect(devtools.getEvents(FORM_A_ID, { types: ["field:value"] })).toHaveLength(1);
    });

    it("supports selectForm and refresh for external subscriber count changes", () => {
      const devtools = createFormDevTools();
      const formA = new FormControl({ defaultValues });
      const formB = new FormControl({ defaultValues });

      devtools.register(formA, { id: FORM_A_ID });
      devtools.register(formB, { id: FORM_B_ID });

      devtools.selectForm(FORM_B_ID);
      expect(devtools.getSnapshot().selectedFormId).toBe(FORM_B_ID);

      // Unknown formId is ignored
      devtools.selectForm("nonexistent");
      expect(devtools.getSnapshot().selectedFormId).toBe(FORM_B_ID);

      const unsubMeta = formB.subscribeFieldMeta("email", () => {});
      devtools.refresh(FORM_B_ID);

      const emailField = devtools
        .getFormSnapshot(FORM_B_ID)
        ?.debugSnapshot.fields.find((f) => f.path === "email");
      expect(emailField?.metaSubscriberCount).toBe(1);

      unsubMeta();
    });
  });

  describe("query and filter helpers", () => {
    it("filters timeline events by category, type, severity, code, pathPrefix, and text query", () => {
      const devtools = createFormDevTools();
      const form = new FormControl({
        defaultValues,
        changeValidators: {
          name: (value) => (value.length < 3 ? "Too short" : null),
        },
      });
      const tagsArray = new FieldArrayControl("tags", form);

      devtools.register(form, { id: FORM_A_ID });

      form.setFieldValue("name", "Jo", { cause: "user" });
      tagsArray.insert("c", 1, { dontValidate: true });
      tagsArray.remove(99);
      form.setFieldValue("profile.age.bad" as "name", "x" as never);
      form.handleSubmit();
      form.reset();

      const allEvents = devtools.getEvents(FORM_A_ID);

      expect(
        filterDevToolsEvents(allEvents, { categories: ["array"] }).map((e) => e.event.type),
      ).toEqual(["field:array"]);

      expect(
        devtools.getEvents(FORM_A_ID, { categories: ["form"] }).map((e) => e.event.type),
      ).toEqual(["form:submit", "form:reset"]);

      expect(devtools.getDiagnostics(FORM_A_ID, { severities: ["error"] })).toHaveLength(1);
      expect(devtools.getDiagnostics(FORM_A_ID, { severities: ["warn"] })).toHaveLength(1);
      expect(
        devtools.getDiagnostics(FORM_A_ID, { codes: ["ARRAY_INDEX_OUT_OF_BOUNDS"] }),
      ).toHaveLength(1);

      // pathPrefix matches nested paths
      const profileEvents = devtools.getEvents(FORM_A_ID, { pathPrefix: "profile" });
      expect(profileEvents).toHaveLength(1);
      expect(getEventPath(profileEvents[0].event)).toBe("profile.age.bad");
      expect(getEventCategory(profileEvents[0].event)).toBe("diagnostic");

      // Case-insensitive query matches diagnostic code/message and array operations
      expect(devtools.getEvents(FORM_A_ID, { query: "SET_VALUE_FAILED" })).toHaveLength(1);
      expect(devtools.getEvents(FORM_A_ID, { query: "insert" }).map((e) => e.event.type)).toEqual([
        "field:array",
      ]);
    });
  });

  describe("exportSnapshot and form actions", () => {
    it("exports valid JSON even with Error causes, circular references, BigInt, Map, and Set", async () => {
      const circularErr = new Error("Circular boom") as Error & { cause?: unknown };
      circularErr.cause = circularErr;

      const form = new FormControl({
        defaultValues,
        changeAsyncValidators: {
          name: async () => {
            throw circularErr;
          },
        },
      });
      const devtools = createFormDevTools();
      devtools.register(form, { id: FORM_A_ID, name: FORM_A_NAME });

      // Trigger WRITE_ERROR (TypeError cause) and ASYNC_VALIDATOR_THREW (circular Error)
      Object.freeze(form._values.profile);
      form.setFieldValue("profile.age", 99);
      await form.validateAsync("name", "change");

      // Store non-JSON-native values (BigInt, Set, Map, and a circular non-plain object)
      class CustomBox {
        count = 42n;
        set = new Set(["x"]);
        map = new Map([["k", "v"]]);
        self: CustomBox = this;
      }
      (form._values as unknown as Record<string, unknown>).extra = new CustomBox();
      devtools.refresh(FORM_A_ID);

      const singleJson = devtools.exportSnapshot(FORM_A_ID);
      const parsed = JSON.parse(singleJson);

      expect(parsed.exportedAt).toEqual(expect.any(String));
      expect(parsed.form.id).toBe(FORM_A_ID);
      expect(parsed.form.name).toBe(FORM_A_NAME);
      expect(parsed.form.snapshot.values.extra).toEqual({
        count: "42n",
        set: ["x"],
        map: [["k", "v"]],
        self: "[Circular]",
      });

      const writeErrEvent = parsed.form.events.find(
        (e: { event: { type: string; diagnostic?: { code: string } } }) =>
          e.event.type === "diagnostic" && e.event.diagnostic?.code === "SET_VALUE_FAILED",
      );
      expect(writeErrEvent.event.diagnostic.context.cause).toMatchObject({
        name: "TypeError",
        message: expect.any(String),
      });

      const asyncErrEvent = parsed.form.events.find(
        (e: { event: { type: string; diagnostic?: { code: string } } }) =>
          e.event.type === "diagnostic" && e.event.diagnostic?.code === "ASYNC_VALIDATOR_THREW",
      );
      expect(asyncErrEvent.event.diagnostic.context.error).toMatchObject({
        name: "Error",
        message: "Circular boom",
        cause: "[Circular]",
      });

      // Unknown formId returns valid JSON with form: null
      expect(JSON.parse(devtools.exportSnapshot("missing")).form).toBeNull();

      // Omitting formId exports all forms
      const allParsed = JSON.parse(devtools.exportSnapshot());
      expect(allParsed.forms).toHaveLength(1);
      expect(allParsed.forms[0].id).toBe(FORM_A_ID);
    });

    it("executes reset, submit, and validateField actions on registered FormControl", async () => {
      const onSubmit = vi.fn();
      const asyncValidator = vi.fn(async (value: string) =>
        value === "taken" ? "Already taken" : null,
      );
      const form = new FormControl({
        defaultValues,
        changeValidators: {
          name: (value) => (value.length < 3 ? "Too short" : null),
        },
        changeAsyncValidators: {
          name: asyncValidator,
        },
        onSubmit,
      });

      const devtools = createFormDevTools();
      devtools.register(form, { id: FORM_A_ID });

      // Sync error blocks async by default
      form.setFieldValue("name", "Jo", { dontValidate: true });
      const syncFailResult = await devtools.validateField(FORM_A_ID, "name");
      expect(syncFailResult?.syncErrors).toHaveLength(1);
      expect(syncFailResult?.asyncErrors).toHaveLength(0);
      expect(asyncValidator).not.toHaveBeenCalled();

      // Valid sync proceeds to async
      form.setFieldValue("name", "taken", { dontValidate: true });
      const asyncFailResult = await devtools.validateField(FORM_A_ID, "name");
      expect(asyncFailResult?.syncErrors).toHaveLength(0);
      expect(asyncFailResult?.asyncErrors).toHaveLength(1);
      expect(asyncFailResult?.asyncErrors[0].message).toBe("Already taken");

      // Submit & reset
      form.setFieldValue("name", "ValidName", { dontValidate: true });
      const validResult = await devtools.validateField(FORM_A_ID, "name");
      expect(validResult?.syncErrors).toHaveLength(0);
      expect(validResult?.asyncErrors).toHaveLength(0);
      expect(devtools.submit(FORM_A_ID)).toBe(true);
      expect(onSubmit).toHaveBeenCalledTimes(1);

      expect(devtools.reset(FORM_A_ID)).toBe(true);
      expect(form.values.name).toBe(defaultValues.name);

      // Unknown formId returns false / null
      expect(devtools.reset("missing")).toBe(false);
      expect(devtools.submit("missing")).toBe(false);
      expect(await devtools.validateField("missing", "name")).toBeNull();
    });

    it("returns false / null for FormControl-only actions on bare FormCore instances", async () => {
      const core = new FormCore({ defaultValues });
      const devtools = createFormDevTools();
      devtools.register(core, { id: FORM_A_ID });

      core.updateAndNotifyFieldMeta("name", { ...DEFAULT_META, isTouched: true });

      expect(devtools.getEvents(FORM_A_ID, { types: ["field:meta"] })).toHaveLength(1);
      expect(devtools.reset(FORM_A_ID)).toBe(false);
      expect(devtools.submit(FORM_A_ID)).toBe(false);
      expect(await devtools.validateField(FORM_A_ID, "name")).toBeNull();
    });
  });
});
