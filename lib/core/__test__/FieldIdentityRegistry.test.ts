import { describe, expect, it } from "vitest";
import { FieldIdentityRegistry } from "../FieldIdentityRegistry";

describe("FieldIdentityRegistry", () => {
  it("keeps an item identity when its index changes", () => {
    const values = {
      contacts: [{ name: "A" }, { name: "B" }],
    };
    const registry = new FieldIdentityRegistry<typeof values>();
    const arrayId = registry.prepareArray("contacts", values);
    const firstNameId = registry.toFieldId("contacts.0.name", values);

    expect(arrayId).not.toBeNull();
    expect(firstNameId).not.toBeNull();

    registry.swap(arrayId as string, 0, 1);
    [values.contacts[0], values.contacts[1]] = [values.contacts[1], values.contacts[0]];

    expect(registry.toFieldKey(firstNameId as string, values)).toBe("contacts.1.name");
    expect(registry.toFieldId("contacts.1.name", values)).toBe(firstNameId);
  });

  it("preserves nested array identities when a parent item moves", () => {
    const values = {
      groups: [
        {
          tags: [{ label: "A" }],
        },
        {
          tags: [{ label: "B" }],
        },
      ],
    };
    const registry = new FieldIdentityRegistry<typeof values>();
    const groupsId = registry.prepareArray("groups", values);
    const nestedArrayId = registry.prepareArray("groups.0.tags", values);
    const labelId = registry.toFieldId("groups.0.tags.0.label", values);

    expect(groupsId).not.toBeNull();
    expect(nestedArrayId).not.toBeNull();
    expect(labelId).not.toBeNull();

    registry.move(groupsId as string, 0, 1);
    const [group] = values.groups.splice(0, 1);
    values.groups.splice(1, 0, group);

    expect(registry.toFieldKey(nestedArrayId as string, values)).toBe("groups.1.tags");
    expect(registry.toFieldKey(labelId as string, values)).toBe("groups.1.tags.0.label");
  });

  it("invalidates removed item and nested array identities", () => {
    const values = {
      groups: [
        {
          tags: [{ label: "A" }],
        },
      ],
    };
    const registry = new FieldIdentityRegistry<typeof values>();
    const groupsId = registry.prepareArray("groups", values);
    const nestedArrayId = registry.prepareArray("groups.0.tags", values);
    const labelId = registry.toFieldId("groups.0.tags.0.label", values);

    registry.remove(groupsId as string, 0);
    values.groups.splice(0, 1);

    expect(registry.toFieldKey(nestedArrayId as string, values)).toBeNull();
    expect(registry.toFieldKey(labelId as string, values)).toBeNull();
  });

  it("allocates fresh identities when an array is replaced", () => {
    const values = {
      contacts: [{ name: "A" }],
    };
    const registry = new FieldIdentityRegistry<typeof values>();
    const arrayId = registry.prepareArray("contacts", values);
    const oldNameId = registry.toFieldId("contacts.0.name", values);

    const removedKeys = registry.replace(arrayId as string, 1);
    values.contacts = [{ name: "B" }];
    const newNameId = registry.toFieldId("contacts.0.name", values);

    expect(removedKeys).toHaveLength(1);
    expect(newNameId).not.toBe(oldNameId);
    expect(registry.toFieldKey(oldNameId as string, values)).toBeNull();
  });

  it("encodes field ids using property.:id segments", () => {
    const values = {
      user: { name: "Alice" },
      groups: [
        {
          tags: [{ label: "A" }],
        },
      ],
    };
    const registry = new FieldIdentityRegistry<typeof values>();

    expect(registry.toFieldId("user.name", values)).toBe("user.name");
    expect(registry.toFieldId("groups.0.tags.0.label", values)).toBe("groups.:1.tags.:2.label");
  });

  it("returns null for property keys starting with ':'", () => {
    const values = {
      ":secret": "x",
      user: { ":role": "admin" },
      contacts: [{ ":name": "A" }],
    };
    const registry = new FieldIdentityRegistry<typeof values>();

    expect(registry.toFieldId(":secret", values)).toBeNull();
    expect(registry.toFieldId("user.:role", values)).toBeNull();
    expect(registry.toFieldId("contacts.0.:name", values)).toBeNull();
  });

  it("checks descendant boundaries accurately for multi-digit item ids", () => {
    const values = {
      groups: Array.from({ length: 10 }, (_, index) => ({
        tags: [{ label: `Tag ${index}` }],
      })),
    };
    const registry = new FieldIdentityRegistry<typeof values>();
    const groupsId = registry.prepareArray("groups", values);
    const firstItemPrefix = "groups.:1";
    const tenthLabelId = registry.toFieldId("groups.9.tags.0.label", values);

    expect(groupsId).toBe("groups");
    expect(tenthLabelId).toBe("groups.:10.tags.:11.label");
    expect(registry.isSameOrDescendant(firstItemPrefix, firstItemPrefix)).toBe(true);
    expect(registry.isSameOrDescendant("groups.:1.tags", firstItemPrefix)).toBe(true);
    expect(registry.isSameOrDescendant(tenthLabelId as string, firstItemPrefix)).toBe(false);

    registry.remove(groupsId as string, 0);
    values.groups.splice(0, 1);

    expect(registry.toFieldKey(tenthLabelId as string, values)).toBe("groups.8.tags.0.label");
  });
});
