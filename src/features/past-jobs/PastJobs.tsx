import { useFieldValue } from "@lib/react";
import { useFormInstance } from "./context";
import { PastJob } from "./PastJob";

export function PastJobs() {
  const form = useFormInstance();
  const pastJobs = useFieldValue({ name: "pastJobs", form });
  const api = form.getFieldArray("pastJobs");
  const pastJobIds = api.getItemIds();

  return (
    <div className="max-h-[70vh] overflow-y-auto space-y-2 peer">
      {pastJobs.map((_, index) => (
        <PastJob key={pastJobIds[index]} index={index} onRemove={() => api.remove(index)} />
      ))}
    </div>
  );
}
