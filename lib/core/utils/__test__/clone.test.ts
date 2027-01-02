import { describe, expect, it } from "vitest";
import { clone } from "../clone";

describe("clone", () => {
  const sourceObject = {
    name: "Jane",
    nested: {
      count: 2,
      tags: ["a", "b"],
    },
  };

  it("returns a deep copy that is not the same reference", () => {
    const cloned = clone(sourceObject);

    expect(cloned).toEqual(sourceObject);
    expect(cloned).not.toBe(sourceObject);
    expect(cloned.nested).not.toBe(sourceObject.nested);
    expect(cloned.nested.tags).not.toBe(sourceObject.nested.tags);
  });

  it("does not mutate the original when the clone is changed", () => {
    const cloned = clone(sourceObject);

    cloned.nested.count = 99;
    cloned.nested.tags.push("c");

    expect(sourceObject.nested.count).toBe(2);
    expect(sourceObject.nested.tags).toEqual(["a", "b"]);
  });

  it("preserves non-plain objects and functions by reference", () => {
    class CustomModel {
      constructor(public label: string) {}
    }

    const createdAt = new Date("2026-01-01T00:00:00.000Z");
    const model = new CustomModel("alpha");
    const handler = () => "run";
    const source = {
      id: 1,
      createdAt,
      model,
      handler,
      items: [createdAt, model],
    };

    const cloned = clone(source);

    expect(cloned).not.toBe(source);
    expect(cloned.items).not.toBe(source.items);
    expect(cloned.createdAt).toBe(createdAt);
    expect(cloned.model).toBe(model);
    expect(cloned.handler).toBe(handler);
    expect(cloned.items[0]).toBe(createdAt);
    expect(cloned.items[1]).toBe(model);
  });

  it("returns primitives and non-plain top-level values as-is", () => {
    const date = new Date("2026-01-01T00:00:00.000Z");

    expect(clone(42)).toBe(42);
    expect(clone("hello")).toBe("hello");
    expect(clone(null)).toBeNull();
    expect(clone(undefined)).toBeUndefined();
    expect(clone(date)).toBe(date);
  });

  it("clones null-prototype plain objects while preserving their prototype", () => {
    const source = Object.assign(Object.create(null), { a: 1, nested: { b: 2 } }) as {
      a: number;
      nested: { b: number };
    };

    const cloned = clone(source);

    expect(Object.getPrototypeOf(cloned)).toBeNull();
    expect(cloned).not.toBe(source);
    expect(cloned.nested).not.toBe(source.nested);
    expect(cloned).toEqual({ a: 1, nested: { b: 2 } });
  });

  it("handles circular references safely", () => {
    const node: { name: string; self?: unknown; list?: unknown[] } = { name: "root" };
    node.self = node;
    node.list = [node];

    const cloned = clone(node);

    expect(cloned).not.toBe(node);
    expect(cloned.self).toBe(cloned);
    expect(cloned.list).not.toBe(node.list);
    expect(cloned.list?.[0]).toBe(cloned);
  });
});
