import { describe, expect, it } from "vitest";
import { newPatcher } from "../newPatcher";

describe("Patcher", () => {
  it("exposes the initial object as value and is not updated", () => {
    const obj = { a: 1, b: "x" };
    const patcher = newPatcher(obj);

    expect(patcher.current).toBe(obj);
    expect(patcher.updated).toBe(false);
  });

  it("returns false when set value is unchanged", () => {
    const patcher = newPatcher({ count: 0 });
    const before = patcher.current;

    const success = patcher.set("count", 0);

    expect(success).toBe(false);
    expect(patcher.current).toBe(before);
    expect(patcher.updated).toBe(false);
  });

  it("replaces latest with a shallow copy when a property changes", () => {
    const obj = { a: 1, b: 2 };
    const patcher = newPatcher(obj);

    const success = patcher.set("a", 10);

    expect(success).toBe(true);
    expect(obj).toEqual({ a: 1, b: 2 });
    expect(patcher.updated).toBe(true);
  });

  it("applies successive sets on the current latest object", () => {
    const patcher = newPatcher({ x: 1, y: 2 });

    patcher.set("x", 3);
    patcher.set("y", 4);

    expect(patcher.current).toEqual({ x: 3, y: 4 });
    expect(patcher.updated).toBe(true);
  });

  it("treats distinct object references as a change", () => {
    const inner = { id: 1 };
    const patcher = newPatcher({ nested: inner });

    const replacement = { id: 1 };
    patcher.set("nested", replacement);

    expect(patcher.current.nested).toBe(replacement);
    expect(patcher.current.nested).not.toBe(inner);
    expect(patcher.updated).toBe(true);
  });

  it("returns false when updater function yields unchanged value", () => {
    const patcher = newPatcher({ count: 0 });
    const before = patcher.current;

    const success = patcher.set("count", (prev) => prev);

    expect(success).toBe(false);
    expect(patcher.current).toBe(before);
    expect(patcher.updated).toBe(false);
  });

  it("applies updater function to change property value", () => {
    const obj = { a: 1, b: 2 };
    const patcher = newPatcher(obj);

    const success = patcher.set("a", (prev) => prev + 9);

    expect(success).toBe(true);
    expect(patcher.current).toEqual({ a: 10, b: 2 });
    expect(obj).toEqual({ a: 1, b: 2 });
    expect(patcher.updated).toBe(true);
  });

  it("passes current value to updater function on successive sets", () => {
    const patcher = newPatcher({ count: 0 });

    patcher.set("count", (prev) => prev + 1);
    patcher.set("count", (prev) => prev + 2);

    expect(patcher.current).toEqual({ count: 3 });
    expect(patcher.updated).toBe(true);
  });

  it("treats distinct object references as a change when using updater function", () => {
    const inner = { id: 1 };
    const patcher = newPatcher({ nested: inner });

    const replacement = { id: 1 };
    patcher.set("nested", () => replacement);

    expect(patcher.current.nested).toBe(replacement);
    expect(patcher.current.nested).not.toBe(inner);
    expect(patcher.updated).toBe(true);
  });

  it("returns false when patch values are unchanged", () => {
    const patcher = newPatcher({ count: 0, label: "x" });
    const before = patcher.current;

    const success = patcher.patch({ count: 0, label: "x" });

    expect(success).toBe(false);
    expect(patcher.current).toBe(before);
    expect(patcher.updated).toBe(false);
  });

  it("returns false for an empty patch", () => {
    const patcher = newPatcher({ count: 0 });
    const before = patcher.current;

    const success = patcher.patch({});

    expect(success).toBe(false);
    expect(patcher.current).toBe(before);
    expect(patcher.updated).toBe(false);
  });

  it("replaces latest with a shallow copy when patch changes a property", () => {
    const obj = { a: 1, b: 2 };
    const patcher = newPatcher(obj);

    const success = patcher.patch({ a: 10 });

    expect(success).toBe(true);
    expect(obj).toEqual({ a: 1, b: 2 });
    expect(patcher.updated).toBe(true);
  });

  it("merges all patch fields when any property changes", () => {
    const patcher = newPatcher({ a: 1, b: 2, c: 3 });

    patcher.patch({ a: 1, b: 20, c: 30 });

    expect(patcher.current).toEqual({ a: 1, b: 20, c: 30 });
    expect(patcher.updated).toBe(true);
  });

  it("applies successive patches on the current latest object", () => {
    const patcher = newPatcher({ x: 1, y: 2 });

    patcher.patch({ x: 3 });
    patcher.patch({ y: 4 });

    expect(patcher.current).toEqual({ x: 3, y: 4 });
    expect(patcher.updated).toBe(true);
  });

  it("treats distinct object references as a change when patching", () => {
    const inner = { id: 1 };
    const patcher = newPatcher({ nested: inner });

    const replacement = { id: 1 };
    patcher.patch({ nested: replacement });

    expect(patcher.current.nested).toBe(replacement);
    expect(patcher.current.nested).not.toBe(inner);
    expect(patcher.updated).toBe(true);
  });
});
