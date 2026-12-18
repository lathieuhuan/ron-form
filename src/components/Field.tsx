import { cn } from "@src/utils";
import type { HTMLAttributes, LabelHTMLAttributes } from "react";

type FieldLabelProps = Pick<
  LabelHTMLAttributes<HTMLLabelElement>,
  "className" | "children" | "htmlFor"
>;

export function FieldLabel({ className, htmlFor, children, ...rest }: FieldLabelProps) {
  if (children == null) {
    return <div className={cn("h-5", className)} {...rest} />;
  }

  return (
    <label className={cn("mb-1.5 block text-sm", className)} htmlFor={htmlFor} {...rest}>
      {children}
    </label>
  );
}

type FormErrorProps = HTMLAttributes<HTMLDivElement>;

export function FieldError({ className, ...rest }: FormErrorProps) {
  return <div className={cn("mt-1 text-sm text-destructive", className)} {...rest} />;
}
