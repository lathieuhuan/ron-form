import { RonFormError } from "./RonFormError";
import type { AnyObject, DeepNames } from "./types";

import { get } from "./utils/object";

const ITEM_PREFIX = ":";

/**
 * Dot-separated field identity path.
 * Property segments use their key name; array item segments use `:<id>` (e.g. `contacts.:1.name`).
 * Property keys starting with `:` are not supported.
 */
export type FieldId = string;

function isIndex(value: string): boolean {
  return /^\d+$/.test(value);
}

function isItemSegment(segment: string): boolean {
  return segment.startsWith(ITEM_PREFIX);
}

function formatItemSegment(itemId: number): string {
  return `${ITEM_PREFIX}${itemId}`;
}

function parseItemId(segment: string): number | null {
  if (!isItemSegment(segment)) {
    return null;
  }

  const rawId = segment.slice(ITEM_PREFIX.length);

  if (!isIndex(rawId)) {
    return null;
  }

  return Number(rawId);
}

function joinSegment(prefix: FieldId, segment: string): FieldId {
  return prefix ? `${prefix}.${segment}` : segment;
}

function assertValidFieldPathSegments(path: string, segments: string[]): void {
  const unsupportedSegment = segments.find(isItemSegment);

  if (unsupportedSegment !== undefined) {
    throw new RonFormError(
      "UNSUPPORTED_FIELD_KEY",
      `Field path "${path}" contains unsupported segment "${unsupportedSegment}" starting with "${ITEM_PREFIX}".`,
      {
        context: {
          path,
          segment: unsupportedSegment,
        },
      },
    );
  }
}

export class FieldIdentityRegistry<TFormValues> {
  private arrayItemIds = new Map<FieldId, number[]>();
  private itemId = 1;

  private nextItemId(): number {
    return this.itemId++;
  }

  assertValidFieldPath(path: DeepNames<TFormValues>): void {
    assertValidFieldPathSegments(path, path.split("."));
  }

  toFieldId(path: DeepNames<TFormValues>, values: TFormValues): FieldId | null {
    const pathSegments = path.split(".");

    assertValidFieldPathSegments(path, pathSegments);

    let fieldId: FieldId = "";
    let current: unknown = values;

    for (const pathSegment of pathSegments) {
      if (Array.isArray(current) && isIndex(pathSegment)) {
        const index = Number(pathSegment);

        if (index < 0 || index >= current.length) {
          return null;
        }

        const itemIds = this.ensureItemIds(fieldId, current.length);

        fieldId = joinSegment(fieldId, formatItemSegment(itemIds[index]));
        current = current[index];
        continue;
      }

      fieldId = joinSegment(fieldId, pathSegment);

      if (current == null || typeof current !== "object") {
        current = undefined;
      } else {
        current = (current as AnyObject)[pathSegment];
      }
    }

    return fieldId;
  }

  toFieldKey(fieldId: FieldId, values: TFormValues): DeepNames<TFormValues> | null {
    const segments = fieldId.split(".");
    const publicSegments: string[] = [];
    let stableId: FieldId = "";
    let current: unknown = values;

    for (const segment of segments) {
      if (!isItemSegment(segment)) {
        publicSegments.push(segment);
        stableId = joinSegment(stableId, segment);

        if (current == null || typeof current !== "object") {
          current = undefined;
        } else {
          current = (current as AnyObject)[segment];
        }

        continue;
      }

      const itemId = parseItemId(segment);

      if (itemId == null) {
        throw new RonFormError(
          "INTERNAL_INVARIANT",
          `Malformed FieldId "${fieldId}": invalid item segment "${segment}".`,
          {
            context: {
              operation: "toFieldKey",
              fieldId,
              details: `Invalid item segment "${segment}"`,
            },
          },
        );
      }

      if (!Array.isArray(current)) {
        return null;
      }

      const itemIds = this.arrayItemIds.get(stableId);
      const index = itemIds?.indexOf(itemId) ?? -1;

      if (index < 0 || index >= current.length) {
        return null;
      }

      publicSegments.push(String(index));
      stableId = joinSegment(stableId, segment);
      current = current[index];
    }

    return publicSegments.join(".");
  }

  prepareArray(
    path: DeepNames<TFormValues>,
    values: TFormValues,
    fallbackLength?: number,
  ): FieldId | null {
    const value = get(values, path);
    let length: number;

    if (Array.isArray(value)) {
      length = value.length;
    } //
    else if (fallbackLength === undefined) {
      return null;
    } //
    else {
      length = fallbackLength;
    }

    const key = this.toFieldId(path, values);

    if (key == null) {
      return null;
    }

    this.ensureItemIds(key, length);

    return key;
  }

  insert(arrayId: FieldId, index: number): FieldId {
    const itemIds = this.arrayItemIds.get(arrayId) ?? [];
    const itemId = this.nextItemId();

    itemIds.splice(index, 0, itemId);
    this.arrayItemIds.set(arrayId, itemIds);

    return this.itemFieldId(arrayId, itemId);
  }

  remove(arrayId: FieldId, index: number): FieldId {
    const itemIds = this.arrayItemIds.get(arrayId);

    if (itemIds == null) {
      throw new RonFormError(
        "INTERNAL_INVARIANT",
        `Cannot remove item from unprepared array "${arrayId}".`,
        {
          context: {
            operation: "remove",
            arrayId,
            details: `Array "${arrayId}" is not prepared in FieldIdentityRegistry`,
          },
        },
      );
    }

    if (!Number.isInteger(index) || index < 0 || index >= itemIds.length) {
      throw new RonFormError(
        "INTERNAL_INVARIANT",
        `Cannot remove index ${index} from array "${arrayId}" of length ${itemIds.length}.`,
        {
          context: {
            operation: "remove",
            arrayId,
            details: `Index ${index} out of bounds for length ${itemIds.length}`,
          },
        },
      );
    }

    const [itemId] = itemIds.splice(index, 1);
    const removedItemKey = this.itemFieldId(arrayId, itemId);

    this.removeArrayDescendants(removedItemKey);

    return removedItemKey;
  }

  move(arrayId: FieldId, fromIndex: number, toIndex: number): void {
    const itemIds = this.arrayItemIds.get(arrayId);

    if (itemIds == null) {
      throw new RonFormError(
        "INTERNAL_INVARIANT",
        `Cannot move item in unprepared array "${arrayId}".`,
        {
          context: {
            operation: "move",
            arrayId,
            details: `Array "${arrayId}" is not prepared in FieldIdentityRegistry`,
          },
        },
      );
    }

    if (
      !Number.isInteger(fromIndex) ||
      fromIndex < 0 ||
      fromIndex >= itemIds.length ||
      !Number.isInteger(toIndex) ||
      toIndex < 0 ||
      toIndex >= itemIds.length
    ) {
      throw new RonFormError(
        "INTERNAL_INVARIANT",
        `Cannot move item from ${fromIndex} to ${toIndex} in array "${arrayId}" of length ${itemIds.length}.`,
        {
          context: {
            operation: "move",
            arrayId,
            details: `Indices (${fromIndex}, ${toIndex}) out of bounds for length ${itemIds.length}`,
          },
        },
      );
    }

    const [itemId] = itemIds.splice(fromIndex, 1);
    itemIds.splice(toIndex, 0, itemId);
  }

  swap(arrayId: FieldId, indexA: number, indexB: number): void {
    const itemIds = this.arrayItemIds.get(arrayId);

    if (itemIds == null) {
      throw new RonFormError(
        "INTERNAL_INVARIANT",
        `Cannot swap items in unprepared array "${arrayId}".`,
        {
          context: {
            operation: "swap",
            arrayId,
            details: `Array "${arrayId}" is not prepared in FieldIdentityRegistry`,
          },
        },
      );
    }

    if (
      !Number.isInteger(indexA) ||
      indexA < 0 ||
      indexA >= itemIds.length ||
      !Number.isInteger(indexB) ||
      indexB < 0 ||
      indexB >= itemIds.length
    ) {
      throw new RonFormError(
        "INTERNAL_INVARIANT",
        `Cannot swap indices (${indexA}, ${indexB}) in array "${arrayId}" of length ${itemIds.length}.`,
        {
          context: {
            operation: "swap",
            arrayId,
            details: `Indices (${indexA}, ${indexB}) out of bounds for length ${itemIds.length}`,
          },
        },
      );
    }

    [itemIds[indexA], itemIds[indexB]] = [itemIds[indexB], itemIds[indexA]];
  }

  replace(arrayId: FieldId, length: number): FieldId[] {
    const oldItemIds = this.arrayItemIds.get(arrayId) ?? [];
    const removedItemIds = oldItemIds.map((itemId) => this.itemFieldId(arrayId, itemId));

    for (const removedItemId of removedItemIds) {
      this.removeArrayDescendants(removedItemId);
    }

    this.arrayItemIds.set(
      arrayId,
      Array.from({ length }, () => this.nextItemId()),
    );

    return removedItemIds;
  }

  isSameOrDescendant(fieldId: FieldId, prefix: FieldId): boolean {
    if (fieldId === prefix) {
      return true;
    }

    if (prefix === "") {
      return fieldId.length > 0;
    }

    return fieldId.startsWith(`${prefix}.`);
  }

  clear(): void {
    this.arrayItemIds.clear();
  }

  /** Ensure item ids of the array are created up to the given length. */
  private ensureItemIds(arrayKey: FieldId, length: number): number[] {
    const itemIds = this.arrayItemIds.get(arrayKey) ?? [];

    while (itemIds.length < length) {
      itemIds.push(this.nextItemId());
    }

    this.arrayItemIds.set(arrayKey, itemIds);

    return itemIds;
  }

  private itemFieldId(arrayId: FieldId, itemId: number): FieldId {
    return joinSegment(arrayId, formatItemSegment(itemId));
  }

  private removeArrayDescendants(itemKey: FieldId): void {
    for (const key of this.arrayItemIds.keys()) {
      if (this.isSameOrDescendant(key, itemKey)) {
        this.arrayItemIds.delete(key);
      }
    }
  }
}
