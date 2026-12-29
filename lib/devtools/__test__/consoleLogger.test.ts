import { describe, expect, it, vi } from "vitest";
import { FieldArrayControl, FormControl } from "../../core";
import { attachConsoleLogger, type ConsoleLoggerLike } from "../index";

type TestValues = {
  name: string;
  profile: { age: number };
  tags: string[];
};

const defaultValues: TestValues = {
  name: "Jane",
  profile: { age: 30 },
  tags: ["a", "b"],
};

function createMockLogger(): ConsoleLoggerLike & {
  error: ReturnType<typeof vi.fn>;
  warn: ReturnType<typeof vi.fn>;
  log: ReturnType<typeof vi.fn>;
  groupCollapsed: ReturnType<typeof vi.fn>;
  groupEnd: ReturnType<typeof vi.fn>;
} {
  return {
    error: vi.fn(),
    warn: vi.fn(),
    log: vi.fn(),
    groupCollapsed: vi.fn(),
    groupEnd: vi.fn(),
  };
}

describe("attachConsoleLogger", () => {
  it("logs error and warn diagnostics by default without logging traces", () => {
    const form = new FormControl({ defaultValues });
    const tagsArray = new FieldArrayControl("tags", form);
    const logger = createMockLogger();

    const detach = attachConsoleLogger(form, {
      formName: "checkout",
      logger,
    });

    // Normal value change (trace) should not be logged by default
    form.setFieldValue("name", "Alex", { dontValidate: true });
    expect(logger.log).not.toHaveBeenCalled();
    expect(logger.groupCollapsed).not.toHaveBeenCalled();

    // Error diagnostic -> logger.error
    form.setFieldValue("profile.age.bad" as "name", "x" as never);
    expect(logger.error).toHaveBeenCalledTimes(1);
    expect(logger.error).toHaveBeenCalledWith(
      expect.stringContaining("[ron-form](checkout) [SET_VALUE_FAILED]"),
      expect.objectContaining({
        path: "profile.age.bad",
        reason: "NON_OBJECT_SEGMENT",
      }),
    );

    // Warn diagnostic -> logger.warn
    tagsArray.remove(99);
    expect(logger.warn).toHaveBeenCalledTimes(1);
    expect(logger.warn).toHaveBeenCalledWith(
      expect.stringContaining("[ron-form](checkout) [ARRAY_INDEX_OUT_OF_BOUNDS]"),
      expect.objectContaining({
        path: "tags",
        operation: "remove",
        index: 99,
      }),
    );

    detach();
    expect(form._hasDevObservers()).toBe(false);

    logger.error.mockClear();
    form.setFieldValue("profile.age.bad" as "name", "x" as never);
    expect(logger.error).not.toHaveBeenCalled();
  });

  it("filters diagnostics by severity and can disable diagnostics while enabling traces", () => {
    const form = new FormControl({ defaultValues });
    const tagsArray = new FieldArrayControl("tags", form);
    const logger = createMockLogger();

    const detachErrorsOnly = attachConsoleLogger(form, {
      severities: ["error"],
      logger,
    });

    tagsArray.remove(99); // warn -> filtered out
    form.setFieldValue("profile.age.bad" as "name", "x" as never); // error -> logged

    expect(logger.warn).not.toHaveBeenCalled();
    expect(logger.error).toHaveBeenCalledTimes(1);
    detachErrorsOnly();

    logger.error.mockClear();
    const detachNoDiag = attachConsoleLogger(form, {
      diagnostics: false,
      traces: true,
      categories: ["array"],
      logger,
    });

    form.setFieldValue("profile.age.bad" as "name", "x" as never);
    form.setFieldValue("name", "Alex", { dontValidate: true });
    tagsArray.insert("c", 1, { dontValidate: true });

    expect(logger.error).not.toHaveBeenCalled();
    expect(logger.groupCollapsed).toHaveBeenCalledTimes(1);
    expect(logger.groupCollapsed).toHaveBeenCalledWith(
      '[ron-form] field:array "tags" insert (2 -> 3)',
    );
    expect(logger.log).toHaveBeenCalledTimes(1);
    expect(logger.groupEnd).toHaveBeenCalledTimes(1);

    detachNoDiag();
  });

  it("supports flat logging when collapsed is false and filters by eventTypes or custom predicate", () => {
    const form = new FormControl({
      defaultValues,
      changeValidators: {
        name: (v) => (v.length < 3 ? "Short" : null),
      },
    });
    const logger = createMockLogger();

    const detach = attachConsoleLogger(form, {
      prefix: "[custom]",
      traces: true,
      collapsed: false,
      eventTypes: ["validation:sync", "form:submit"],
      filter: (event) => event.type !== "form:submit" || !event.valid,
      logger,
    });

    form.setFieldValue("name", "Jo");
    form.handleSubmit();

    expect(logger.groupCollapsed).not.toHaveBeenCalled();
    // 1 sync validation from setFieldValue + 1 sync validation from handleSubmit + 1 invalid form:submit
    expect(logger.log).toHaveBeenCalledTimes(3);
    expect(logger.log.mock.calls[0][0]).toContain('[custom] validation:sync "name"');
    expect(logger.log.mock.calls[2][0]).toBe("[custom] form:submit (invalid, #1)");

    detach();
  });
});
