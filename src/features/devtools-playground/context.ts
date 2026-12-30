import { delay } from "@lib/core/utils/delay";
import { createFormContext, type UseFormOptions } from "@lib/react";
import { require } from "@src/utils/validation";

export type PlaygroundItem = {
  id: string;
  title: string;
};

export interface PlaygroundFormValues {
  username: string;
  unstableField: string;
  items: PlaygroundItem[];
}

export const { FormContext, Form, Field, useForm, useFormInstance } =
  createFormContext<PlaygroundFormValues>();

export const playgroundFormOptions: UseFormOptions<PlaygroundFormValues> = {
  defaultValues: {
    username: "alice",
    unstableField: "probe",
    items: [
      { id: "item-1", title: "First item" },
      { id: "item-2", title: "Second item" },
    ],
  },
  changeValidators: {
    username: require,
    "items.[n].title": require,
  },
  blurAsyncValidators: {
    username: async (value) => {
      await delay(700);
      return value.trim().toLowerCase() === "taken" ? "Username is already taken" : null;
    },
    unstableField: async () => {
      await delay(250);
      throw new Error("Simulated async validator network failure");
    },
    "items.[n].title": async (value) => {
      await delay(700);
      return value.trim().length < 2 ? "Title must be at least 2 characters" : null;
    },
  },
  onSubmit: ({ values }) => {
    console.log("Playground submit:", values);
  },
  onSubmitFailed: ({ errors }) => {
    console.log("Playground submit failed:", errors);
  },
};

export interface SecondaryNotesFormValues {
  note: string;
}

export const secondaryNotesFormOptions: UseFormOptions<SecondaryNotesFormValues> = {
  defaultValues: {
    note: "Switch between forms using the DevTools dropdown.",
  },
  changeValidators: {
    note: require,
  },
};
