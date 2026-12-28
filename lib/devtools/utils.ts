import { RonFormError } from "../core/RonFormError";
import type { FormDevEvent } from "../core/types";
import type {
  DevToolsEventEntry,
  DevToolsEventFilter,
  FormDevEventCategory,
  InspectableForm,
  InternalFormHandle,
} from "./types";

const INTERNAL_STACK_PATTERNS = [
  "captureDiagnosticStack",
  "createSubject",
  "_emitDevEvent",
  "_emitDiagnostic",
  "FormDevTools",
];

export function resolveInternalForm<TFormValues>(
  form: InspectableForm<TFormValues>,
): InternalFormHandle {
  const candidate = form as unknown as Partial<InternalFormHandle>;

  if (
    candidate == null ||
    typeof candidate !== "object" ||
    candidate._devBus == null ||
    typeof candidate._devBus.subscribe !== "function" ||
    typeof candidate._getDebugSnapshot !== "function" ||
    candidate.meta == null ||
    typeof candidate.meta.subscribe !== "function"
  ) {
    throw new RonFormError(
      "INTERNAL_INVARIANT",
      "Expected a Ron Form instance (FormControl, FormCore, or FormApi).",
      {
        context: {
          operation: "devtools.resolveForm",
          details: "Target does not expose _devBus, _getDebugSnapshot, and meta.",
        },
      },
    );
  }

  return candidate as InternalFormHandle;
}

export function getEventCategory(event: FormDevEvent): FormDevEventCategory {
  switch (event.type) {
    case "diagnostic":
      return "diagnostic";
    case "field:value":
      return "value";
    case "field:meta":
    case "field:notify:skipped":
      return "meta";
    case "field:array":
      return "array";
    case "validation:sync":
    case "validation:async:scheduled":
    case "validation:async:start":
    case "validation:async:end":
    case "validation:async:cancelled":
      return "validation";
    case "form:submit":
    case "form:reset":
      return "form";
    default:
      event satisfies never;
      throw new Error("Unhandled");
  }
}

export function getEventPath(event: FormDevEvent): string | null {
  switch (event.type) {
    case "diagnostic":
      return event.diagnostic.path ?? null;
    case "field:value":
    case "field:meta":
    case "field:array":
    case "field:notify:skipped":
    case "validation:sync":
    case "validation:async:scheduled":
    case "validation:async:start":
    case "validation:async:end":
    case "validation:async:cancelled":
      return event.path;
    case "form:submit":
    case "form:reset":
      return null;
    default:
      event satisfies never;
      throw new Error("Unhandled");
  }
}

export function captureDiagnosticStack(): string | undefined {
  const raw = new Error().stack;

  if (!raw) {
    return undefined;
  }

  const lines = raw
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);

  if (lines.length === 0) {
    return undefined;
  }

  // Drop the leading "Error" header line if present
  const frameLines = lines[0] === "Error" ? lines.slice(1) : lines;

  // Strip leading internal dispatch frames while preserving the call site and library entry frames
  let startIndex = 0;
  while (
    startIndex < frameLines.length &&
    INTERNAL_STACK_PATTERNS.some((pattern) => frameLines[startIndex].includes(pattern))
  ) {
    startIndex++;
  }

  const cleaned = frameLines.slice(startIndex);
  const result = cleaned.length > 0 ? cleaned : frameLines;

  return result.length > 0 ? result.join("\n") : undefined;
}

export function safeJsonStringify(value: unknown, space?: number): string {
  const ancestors: unknown[] = [];

  return JSON.stringify(
    value,
    function replacer(_key, currentValue) {
      if (typeof currentValue === "bigint") {
        return `${currentValue.toString()}n`;
      }

      if (typeof currentValue === "function") {
        return `[Function: ${currentValue.name || "anonymous"}]`;
      }

      if (typeof currentValue === "symbol") {
        return currentValue.toString();
      }

      if (currentValue !== null && typeof currentValue === "object") {
        // Maintain current ancestor chain so shared (non-circular) references serialize normally
        while (ancestors.length > 0 && ancestors[ancestors.length - 1] !== this) {
          ancestors.pop();
        }

        if (ancestors.includes(currentValue)) {
          return "[Circular]";
        }

        ancestors.push(currentValue);

        if (currentValue instanceof Error) {
          const serializedError: Record<string, unknown> = {
            name: currentValue.name,
            message: currentValue.message,
          };

          if (currentValue.stack) {
            serializedError.stack = currentValue.stack;
          }

          if (currentValue instanceof RonFormError) {
            serializedError.code = currentValue.code;
            if (currentValue.context !== undefined) {
              serializedError.context = currentValue.context;
            }
          }

          if ("cause" in currentValue && currentValue.cause !== undefined) {
            serializedError.cause = currentValue.cause;
          }

          ancestors.push(serializedError);
          return serializedError;
        }

        if (currentValue instanceof Map) {
          const entries = Array.from(currentValue.entries());
          ancestors.push(entries);
          return entries;
        }

        if (currentValue instanceof Set) {
          const items = Array.from(currentValue.values());
          ancestors.push(items);
          return items;
        }
      }

      return currentValue;
    },
    space,
  );
}

function buildSearchableText(entry: DevToolsEventEntry): string {
  const { event } = entry;
  const parts: string[] = [entry.category, event.type];
  const path = getEventPath(event);

  if (path) {
    parts.push(path);
  }

  switch (event.type) {
    case "diagnostic":
      parts.push(event.diagnostic.code, event.diagnostic.severity, event.diagnostic.message);
      parts.push(safeJsonStringify(event.diagnostic.context));
      if (entry.stack) {
        parts.push(entry.stack);
      }
      break;
    case "field:value":
      parts.push(event.cause);
      break;
    case "field:array":
      parts.push(event.operation);
      break;
    case "validation:sync":
    case "validation:async:scheduled":
    case "validation:async:start":
    case "validation:async:cancelled":
      parts.push(event.cause);
      break;
    case "validation:async:end":
      parts.push(event.cause);
      if (event.discardedReason) {
        parts.push(event.discardedReason);
      }
      break;
    case "form:submit":
      if (event.errorFields.length > 0) {
        parts.push(event.errorFields.join(" "));
      }
      break;
    case "field:meta":
    case "field:notify:skipped":
    case "form:reset":
      break;
    default:
      event satisfies never;
  }

  return parts.join(" ").toLowerCase();
}

export function matchesEventFilter(
  entry: DevToolsEventEntry,
  filter?: DevToolsEventFilter,
): boolean {
  if (!filter) {
    return true;
  }

  if (filter.categories && filter.categories.length > 0) {
    if (!filter.categories.includes(entry.category)) {
      return false;
    }
  }

  if (filter.types && filter.types.length > 0) {
    if (!filter.types.includes(entry.event.type)) {
      return false;
    }
  }

  if (filter.severities && filter.severities.length > 0) {
    if (
      entry.event.type !== "diagnostic" ||
      !filter.severities.includes(entry.event.diagnostic.severity)
    ) {
      return false;
    }
  }

  if (filter.codes && filter.codes.length > 0) {
    if (entry.event.type !== "diagnostic" || !filter.codes.includes(entry.event.diagnostic.code)) {
      return false;
    }
  }

  const trimmedPrefix = filter.pathPrefix?.trim();
  if (trimmedPrefix) {
    const path = getEventPath(entry.event);
    if (!path?.startsWith(trimmedPrefix)) {
      return false;
    }
  }

  const trimmedQuery = filter.query?.trim().toLowerCase();
  if (trimmedQuery) {
    if (!buildSearchableText(entry).includes(trimmedQuery)) {
      return false;
    }
  }

  return true;
}

export function filterDevToolsEvents(
  entries: readonly DevToolsEventEntry[],
  filter?: DevToolsEventFilter,
): DevToolsEventEntry[] {
  if (!filter) {
    return [...entries];
  }

  return entries.filter((entry) => matchesEventFilter(entry, filter));
}
