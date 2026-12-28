import { useFieldPicker } from "../../components/FieldPicker";
import { CrosshairIcon } from "../../components/Icons";

export function PickerToggleButton() {
  const picker = useFieldPicker();

  return (
    <button
      type="button"
      className={`rfdt-btn rfdt-btn--sm ${picker.active ? "rfdt-btn--active" : ""}`}
      onClick={() => picker.toggle()}
      aria-pressed={picker.active}
      title="Click a form input on the page to inspect its field"
    >
      <CrosshairIcon />
      {picker.active ? "Picking..." : "Pick Field"}
    </button>
  );
}
