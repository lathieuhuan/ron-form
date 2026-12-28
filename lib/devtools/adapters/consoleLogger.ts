import type { FormDevEvent, FormDiagnosticSeverity, Noop } from "../../core/types";
import type { ConsoleLoggerOptions, InspectableForm } from "../types";
import { getEventCategory, resolveInternalForm } from "../utils";

const DEFAULT_PREFIX = "[ron-form]";
const DEFAULT_SEVERITIES: readonly FormDiagnosticSeverity[] = ["error", "warn"];

function formatTraceSummary(
  label: string,
  event: Exclude<FormDevEvent, { type: "diagnostic" }>,
): string {
  switch (event.type) {
    case "field:value":
      return `${label} field:value "${event.path}" (${event.cause}${event.replacedArray ? ", replacedArray" : ""})`;
    case "field:meta":
      return `${label} field:meta "${event.path}"`;
    case "field:array":
      return `${label} field:array "${event.path}" ${event.operation} (${event.lengthBefore} -> ${event.lengthAfter})`;
    case "field:notify:skipped":
      return `${label} field:notify:skipped "${event.path}" (${event.reason})`;
    case "validation:sync":
      return `${label} validation:sync "${event.path}" (${event.cause}, ${event.errorCount} errors, ${event.durationMs.toFixed(2)}ms)`;
    case "validation:async:scheduled":
      return `${label} validation:async:scheduled "${event.path}" (${event.cause}, debounce ${event.debounceMs}ms)`;
    case "validation:async:start":
      return `${label} validation:async:start "${event.path}" (${event.cause})`;
    case "validation:async:end": {
      const discarded = event.discardedReason ? `, discarded:${event.discardedReason}` : "";
      return `${label} validation:async:end "${event.path}" (${event.cause}, ${event.errorCount} errors, ${event.durationMs.toFixed(2)}ms${discarded})`;
    }
    case "validation:async:cancelled":
      return `${label} validation:async:cancelled "${event.path ?? event.fieldId}" (${event.cause})`;
    case "form:submit":
      return `${label} form:submit (${event.valid ? "valid" : "invalid"}, #${event.submitCount})`;
    case "form:reset":
      return `${label} form:reset`;
    default:
      event satisfies never;
      throw new Error("Unhandled");
  }
}

export function attachConsoleLogger<TFormValues>(
  form: InspectableForm<TFormValues>,
  options: ConsoleLoggerOptions = {},
): Noop {
  const handle = resolveInternalForm(form);
  const {
    prefix = DEFAULT_PREFIX,
    formName,
    diagnostics = true,
    severities = DEFAULT_SEVERITIES,
    traces = false,
    categories,
    eventTypes,
    filter,
    collapsed = true,
    logger = globalThis.console,
  } = options;

  const label = formName ? `${prefix}(${formName})` : prefix;

  return handle._devBus.subscribe((event) => {
    if (filter && !filter(event)) {
      return;
    }

    if (event.type === "diagnostic") {
      if (!diagnostics) {
        return;
      }

      const { diagnostic } = event;
      if (!severities.includes(diagnostic.severity)) {
        return;
      }

      const header = `${label} [${diagnostic.code}] ${diagnostic.message}`;

      if (diagnostic.severity === "error") {
        logger.error(header, diagnostic.context);
      } else {
        logger.warn(header, diagnostic.context);
      }
      return;
    }

    if (!traces) {
      return;
    }

    if (categories && categories.length > 0) {
      const category = getEventCategory(event);
      if (category === "diagnostic" || !categories.includes(category)) {
        return;
      }
    }

    if (eventTypes && eventTypes.length > 0 && !eventTypes.includes(event.type)) {
      return;
    }

    const summary = formatTraceSummary(label, event);

    if (
      collapsed &&
      typeof logger.groupCollapsed === "function" &&
      typeof logger.groupEnd === "function"
    ) {
      logger.groupCollapsed(summary);
      logger.log(event);
      logger.groupEnd();
      return;
    }

    logger.log(summary, event);
  });
}
