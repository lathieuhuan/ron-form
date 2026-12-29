import type { FormErrorCode, FormErrorContextMap } from "./types";

export interface RonFormErrorOptions<TCode extends FormErrorCode = FormErrorCode> {
  context?: FormErrorContextMap[TCode];
  cause?: unknown;
}

export class RonFormError<TCode extends FormErrorCode = FormErrorCode> extends Error {
  readonly code: TCode;
  readonly context: FormErrorContextMap[TCode] | undefined;
  readonly cause?: unknown;

  constructor(code: TCode, message: string, options?: RonFormErrorOptions<TCode>) {
    super(message);
    this.name = "RonFormError";
    this.code = code;
    this.context = options?.context;
    if (options && "cause" in options) {
      this.cause = options.cause;
    }
    Object.setPrototypeOf(this, new.target.prototype);
  }
}
