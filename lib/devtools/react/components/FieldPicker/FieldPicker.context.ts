import { createContext, useContext } from "react";

export type FieldPickerContextType = {
  active: boolean;
  toggle: (active?: boolean) => void;
};

export const FieldPickerContext = createContext<FieldPickerContextType>({
  active: false,
  toggle: () => null,
});

export function useFieldPicker() {
  return useContext(FieldPickerContext);
}
