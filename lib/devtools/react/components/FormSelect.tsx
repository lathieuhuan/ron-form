import type { RegisteredFormSnapshot } from "@lib/devtools";
import type { ComponentProps } from "react";

type FormSelectProps = Omit<ComponentProps<"select">, "children"> & {
  forms: readonly RegisteredFormSnapshot[];
};

export function FormSelect({ forms, className = "", ...rest }: FormSelectProps) {
  return (
    <select
      className={`rfdt-select ${className}`}
      aria-label="Select form"
      data-rfdt-form-select="true"
      // value={activeForm?.id ?? ""}
      // onChange={(e) => onSelectForm(e.target.value)}
      {...rest}
    >
      {forms.map((f) => {
        const issues = f.errorCount + f.warnCount;
        return (
          <option key={f.id} value={f.id}>
            {f.name}
            {issues > 0 ? ` (${f.errorCount}E/${f.warnCount}W)` : ""}
          </option>
        );
      })}
    </select>
  );
}
