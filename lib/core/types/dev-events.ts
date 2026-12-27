import type { FormDiagnostic } from "./errors";

export type FormDiagnosticEvent = {
  type: "diagnostic";
  diagnostic: FormDiagnostic;
  timestamp: number;
};

export type FormDevEvent = FormDiagnosticEvent;
