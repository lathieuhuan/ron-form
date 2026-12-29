import { RonFormError } from "../../core/RonFormError";
import type { FormDiagnostic, Noop } from "../../core/types";
import type { InspectableForm, StrictModeOptions } from "../types";
import { resolveInternalForm } from "../utils";

function createErrorFromDiagnostic(diagnostic: FormDiagnostic): RonFormError {
  switch (diagnostic.code) {
    case "SET_VALUE_FAILED":
      return new RonFormError(diagnostic.code, diagnostic.message, {
        context: diagnostic.context,
        ...(diagnostic.context.cause !== undefined ? { cause: diagnostic.context.cause } : {}),
      });
    case "ASYNC_VALIDATOR_THREW":
      return new RonFormError(diagnostic.code, diagnostic.message, {
        context: diagnostic.context,
        cause: diagnostic.context.error,
      });
    case "ARRAY_TARGET_NOT_ARRAY":
      return new RonFormError(diagnostic.code, diagnostic.message, {
        context: diagnostic.context,
      });
    case "ARRAY_INDEX_OUT_OF_BOUNDS":
      return new RonFormError(diagnostic.code, diagnostic.message, {
        context: diagnostic.context,
      });
    case "META_FIELD_UNRESOLVABLE":
      return new RonFormError(diagnostic.code, diagnostic.message, {
        context: diagnostic.context,
      });
    default:
      diagnostic satisfies never;
      throw new Error("Unhandled");
  }
}

export function attachStrictMode<TFormValues>(
  form: InspectableForm<TFormValues>,
  options: StrictModeOptions = {},
): Noop {
  const handle = resolveInternalForm(form);
  const { throwOnWarn = false, ignoreCodes, filter } = options;

  return handle._devBus.subscribe((event) => {
    if (event.type !== "diagnostic") {
      return;
    }

    const { diagnostic } = event;

    if (diagnostic.severity === "warn" && !throwOnWarn) {
      return;
    }

    if (ignoreCodes?.includes(diagnostic.code)) {
      return;
    }

    if (filter && !filter(diagnostic)) {
      return;
    }

    throw createErrorFromDiagnostic(diagnostic);
  });
}
