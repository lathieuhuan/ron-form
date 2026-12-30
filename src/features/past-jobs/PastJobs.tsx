import { fieldArray, useFieldValue } from "@lib/react";
import { useMemo } from "react";
import { useFormInstance } from "./context";
import { PastJob } from "./PastJob";

export function PastJobs() {
  const form = useFormInstance();

  const pastJobs = useFieldValue({
    form,
    name: "pastJobs",
  });

  const pastJobsApi = useMemo(() => {
    return fieldArray({
      name: "pastJobs",
      form,
    });
  }, [form]);

  return (
    <div className="max-h-[70vh] overflow-y-auto space-y-2 peer">
      {pastJobs.map((pastJob, index) => (
        <PastJob key={pastJob.id} index={index} onRemove={() => pastJobsApi.remove(index)} />
      ))}
    </div>
  );
}
