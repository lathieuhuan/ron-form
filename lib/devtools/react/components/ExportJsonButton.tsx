import { type ComponentProps, useEffect, useRef, useState } from "react";

type ExportJsonButtonProps = Omit<ComponentProps<"button">, "children">;

export function ExportJsonButton({ className = "", onClick, ...rest }: ExportJsonButtonProps) {
  const [exportFeedback, setExportFeedback] = useState(false);
  const exportTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (exportTimerRef.current !== null) {
        clearTimeout(exportTimerRef.current);
      }
    };
  }, []);

  const handleExportClick: ExportJsonButtonProps["onClick"] = (e) => {
    onClick?.(e);

    setExportFeedback(true);

    if (exportTimerRef.current !== null) {
      clearTimeout(exportTimerRef.current);
    }

    exportTimerRef.current = setTimeout(() => {
      setExportFeedback(false);
    }, 1500);
  };

  return (
    <button type="button" className={`rfdt-btn ${className}`} onClick={handleExportClick} {...rest}>
      {exportFeedback ? "Exported!" : "Export JSON"}
    </button>
  );
}
