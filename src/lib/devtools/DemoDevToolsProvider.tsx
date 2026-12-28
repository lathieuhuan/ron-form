import { createFormDevTools } from "@lib/devtools";
import { RonFormDevTools } from "@lib/devtools/react";
import { type ReactNode, useState } from "react";
import { DemoDevToolsContext } from "./context";

export function DemoDevToolsProvider({ children }: { children: ReactNode }) {
  const [devtools] = useState(() => createFormDevTools());

  return (
    <DemoDevToolsContext.Provider value={devtools}>
      {children}
      {/* Production consumer apps typically gate this behind `import.meta.env.DEV` */}
      <RonFormDevTools devTools={devtools} defaultOpen defaultDockPos="right" />
    </DemoDevToolsContext.Provider>
  );
}
