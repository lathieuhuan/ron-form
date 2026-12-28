import { useEffect } from "react";
import type { Noop } from "../../../core/types";
import { attachConsoleLogger } from "../../adapters/consoleLogger";
import { attachStrictMode } from "../../adapters/strictMode";
import type {
  ConsoleLoggerOptions,
  FormDevTools,
  RegisteredFormSnapshot,
  StrictModeOptions,
} from "../../types";

export interface UseDevToolsAdaptersParams {
  devtools: FormDevTools;
  forms: readonly RegisteredFormSnapshot[];
  consoleLoggerEnabled: boolean;
  consoleLoggerOptions?: Omit<ConsoleLoggerOptions, "formName">;
  strictModeEnabled: boolean;
  strictModeOptions?: StrictModeOptions;
}

export function useDevToolsAdapters({
  devtools,
  forms,
  consoleLoggerEnabled,
  consoleLoggerOptions,
  strictModeEnabled,
  strictModeOptions,
}: UseDevToolsAdaptersParams): void {
  // Stable key of registered form IDs and display names for attaching live adapters
  const registeredFormIdsKey = forms.map((f) => `${f.id}\u0001${f.name}`).join("\u0000");

  useEffect(() => {
    if (!consoleLoggerEnabled || !registeredFormIdsKey) {
      return;
    }

    const unsubs: Noop[] = [];
    for (const pair of registeredFormIdsKey.split("\u0000")) {
      const [id, name] = pair.split("\u0001");
      const target = devtools._getForm(id);
      if (target) {
        unsubs.push(
          attachConsoleLogger(target, {
            ...consoleLoggerOptions,
            formName: name,
          }),
        );
      }
    }

    return () => {
      for (const unsub of unsubs) {
        unsub();
      }
    };
  }, [consoleLoggerEnabled, consoleLoggerOptions, devtools, registeredFormIdsKey]);

  useEffect(() => {
    if (!strictModeEnabled || !registeredFormIdsKey) {
      return;
    }

    const unsubs: Noop[] = [];
    for (const pair of registeredFormIdsKey.split("\u0000")) {
      const [id] = pair.split("\u0001");
      const target = devtools._getForm(id);
      if (target) {
        unsubs.push(attachStrictMode(target, strictModeOptions));
      }
    }

    return () => {
      for (const unsub of unsubs) {
        unsub();
      }
    };
  }, [strictModeEnabled, strictModeOptions, devtools, registeredFormIdsKey]);
}
