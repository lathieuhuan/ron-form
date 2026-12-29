import { createContext, useContext } from "react";
import type { DevToolsDockPosition } from "../../types";

export type DrawerContextType = {
  dockPos: DevToolsDockPosition;
  toggleDockPos: () => void;
};

export const DrawerContext = createContext<DrawerContextType>({
  dockPos: "bottom",
  toggleDockPos: () => null,
});

export function useDrawerContext() {
  return useContext(DrawerContext);
}
