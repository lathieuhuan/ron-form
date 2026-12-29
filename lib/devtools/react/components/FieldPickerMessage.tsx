import { useFieldPicker } from "./FieldPicker";

export function FieldPickerMessage() {
  const picker = useFieldPicker();

  if (!picker.active) {
    return null;
  }

  return (
    <div className="rfdt-picker-banner">
      <span>Click any form field on the page to inspect it (Esc to cancel)</span>
      <button type="button" className="rfdt-btn rfdt-btn--sm" onClick={() => picker.toggle(false)}>
        Cancel
      </button>
    </div>
  );
}
