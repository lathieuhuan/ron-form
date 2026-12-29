import { describe, expect, it, vi } from "vitest";
import { set } from "../object";

describe("set", () => {
  const leafValue = "updated";

  it("returns NULL_ROOT for null or undefined root objects", () => {
    expect(set(null as unknown as Record<string, unknown>, "a", leafValue)).toEqual({
      ok: false,
      reason: "NULL_ROOT",
    });
    expect(set(undefined as unknown as Record<string, unknown>, "a", leafValue)).toEqual({
      ok: false,
      reason: "NULL_ROOT",
    });
  });

  it("sets a value on a shallow path", () => {
    const target: Record<string, unknown> = {};

    expect(set(target, "name", leafValue)).toEqual({ ok: true });
    expect(target).toEqual({ name: leafValue });
  });

  it("creates nested object paths", () => {
    const target: Record<string, unknown> = {};

    expect(set(target, "user.profile.name", leafValue)).toEqual({ ok: true });
    expect(target).toEqual({
      user: {
        profile: {
          name: leafValue,
        },
      },
    });
  });

  it("creates array segments for numeric path keys", () => {
    const target: Record<string, unknown> = {};

    expect(set(target, "items.0.name", leafValue)).toEqual({ ok: true });
    expect(target).toEqual({
      items: [{ name: leafValue }],
    });
  });

  it("updates an existing nested value", () => {
    const target: Record<string, unknown> = {
      user: {
        profile: {
          name: "Jane",
        },
      },
    };

    expect(set(target, "user.profile.name", leafValue)).toEqual({ ok: true });
    expect(target).toEqual({
      user: {
        profile: {
          name: leafValue,
        },
      },
    });
  });

  it("returns NON_OBJECT_SEGMENT when path crosses a non-object value", () => {
    const target: Record<string, unknown> = {
      user: "Jane",
    };

    expect(set(target, "user.profile.name", leafValue)).toEqual({
      ok: false,
      reason: "NON_OBJECT_SEGMENT",
      segment: "user",
    });
    expect(target).toEqual({ user: "Jane" });
    expect(set("primitive" as unknown as Record<string, unknown>, "name", leafValue)).toEqual({
      ok: false,
      reason: "NON_OBJECT_SEGMENT",
      segment: undefined,
    });
  });

  it("returns WRITE_ERROR with segment and cause without logging to console", () => {
    const consoleInfo = vi.spyOn(console, "info").mockImplementation(() => {});
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
    const target = Object.freeze({ name: "Jane" }) as Record<string, unknown>;

    const result = set(target, "name", leafValue);

    expect(result).toEqual({
      ok: false,
      reason: "WRITE_ERROR",
      segment: "name",
      cause: expect.any(TypeError),
    });
    expect(consoleInfo).not.toHaveBeenCalled();
    expect(consoleError).not.toHaveBeenCalled();

    consoleInfo.mockRestore();
    consoleError.mockRestore();
  });
});
