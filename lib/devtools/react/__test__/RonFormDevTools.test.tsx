// @vitest-environment jsdom

import type { ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { act } from "react-dom/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FieldArrayControl, FormControl, RonFormError } from "../../../core";
import { createFormDevTools } from "../../FormDevTools";
import { RonFormDevTools } from "../index";

type TestValues = {
  name: string;
  email: string;
  profile: { age: number };
  tags: string[];
  contacts: Array<{ name: string }>;
};

const defaultValues: TestValues = {
  name: "Jane",
  email: "jane@example.com",
  profile: { age: 30 },
  tags: ["a", "b"],
  contacts: [{ name: "Alice" }],
};

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean | undefined;
}

let container: HTMLDivElement;
let root: Root;

function render(ui: ReactElement) {
  act(() => {
    root.render(ui);
  });
}

function click(element: Element | null) {
  if (!element) {
    throw new Error("Expected element to exist before clicking");
  }
  act(() => {
    element.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
  });
}

function setInputValue(input: HTMLInputElement | HTMLSelectElement | null, value: string) {
  if (!input) {
    throw new Error("Expected input/select element to exist");
  }
  const proto =
    input instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
  const descriptor = Object.getOwnPropertyDescriptor(proto, "value");
  act(() => {
    descriptor?.set?.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.dispatchEvent(new Event("change", { bubbles: true }));
  });
}

function findButtonByText(text: string): HTMLButtonElement | undefined {
  return Array.from(container.querySelectorAll("button")).find((btn) =>
    btn.textContent?.includes(text),
  );
}

describe("RonFormDevTools", () => {
  beforeEach(() => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => {
      root.unmount();
    });
    container.remove();
    globalThis.IS_REACT_ACT_ENVIRONMENT = undefined;
  });

  it("injects isolated styles, updates live error/warn badges and validating spinner, and toggles drawer", async () => {
    let resolveAsync: (value: string | null) => void = () => {};
    const form = new FormControl({
      defaultValues,
      changeAsyncValidators: {
        name: () =>
          new Promise<string | null>((resolve) => {
            resolveAsync = resolve;
          }),
      },
    });
    const tagsArray = new FieldArrayControl("tags", form);

    render(<RonFormDevTools form={form} formName="Profile" />);

    // Injected style tag exists
    expect(document.head.querySelector('style[data-rfdt-styles="true"]')).not.toBeNull();

    // Starts closed with floating toggle button
    const toggle = container.querySelector('[data-rfdt-toggle="true"]');
    expect(toggle).not.toBeNull();
    expect(container.querySelector('[data-rfdt-drawer="true"]')).toBeNull();
    expect(container.querySelector('[data-rfdt-error-badge="true"]')).toBeNull();
    expect(container.querySelector('[data-rfdt-warn-badge="true"]')).toBeNull();

    // Trigger 1 error diagnostic and 1 warn diagnostic
    act(() => {
      form.setFieldValue("profile.age.bad" as "name", "x" as never);
      tagsArray.remove(99);
    });

    expect(container.querySelector('[data-rfdt-error-badge="true"]')?.textContent).toBe("1");
    expect(container.querySelector('[data-rfdt-warn-badge="true"]')?.textContent).toBe("1");

    // Start in-flight async validation -> spinner appears
    let validationPromise: Promise<unknown> = Promise.resolve();
    act(() => {
      validationPromise = form.validateAsync("name", "change");
    });
    expect(container.querySelector('[data-rfdt-validating-spinner="true"]')).not.toBeNull();

    await act(async () => {
      resolveAsync(null);
      await validationPromise;
    });
    expect(container.querySelector('[data-rfdt-validating-spinner="true"]')).toBeNull();

    // Open drawer and then close it
    click(container.querySelector('[data-rfdt-toggle="true"]'));
    expect(container.querySelector('[data-rfdt-drawer="true"]')).not.toBeNull();

    click(container.querySelector('button[aria-label="Close DevTools"]'));
    expect(container.querySelector('[data-rfdt-drawer="true"]')).toBeNull();
    expect(container.querySelector('[data-rfdt-toggle="true"]')).not.toBeNull();

    // Unmounting cleans up injected style tag
    act(() => {
      root.unmount();
    });
    expect(document.head.querySelector('style[data-rfdt-styles="true"]')).toBeNull();
  });

  it("switches across all tabs, filters diagnostics, jumps to field inspector, and renders timeline & validators", async () => {
    const asyncResolvers: Array<(value: string | null) => void> = [];
    const form = new FormControl({
      defaultValues,
      changeValidators: {
        name: (v) => (v.length < 3 ? "Too short" : null),
      },
      blurValidators: {
        "contacts.[n].name": (v) => (v ? null : "Required"),
      },
      changeAsyncValidators: {
        email: () =>
          new Promise<string | null>((resolve) => {
            asyncResolvers.push(resolve);
          }),
      },
    });
    const tagsArray = new FieldArrayControl("tags", form);
    const unsubSub = form.subscribeFieldMeta("name", () => {});

    render(<RonFormDevTools form={form} defaultOpen />);

    // Generate value, validation, array, abort, and diagnostic events
    act(() => {
      form.setFieldValue("name", "Jo", { cause: "user" });
      tagsArray.insert("c", 1, { dontValidate: true });
      tagsArray.remove(99); // warn: ARRAY_INDEX_OUT_OF_BOUNDS
      form.setFieldValue("profile.age.bad" as "name", "x" as never); // error: SET_VALUE_FAILED
    });

    // Trigger and abort an async validation to verify aborted badge in Timeline
    let firstAsync: Promise<unknown> = Promise.resolve();
    let secondAsync: Promise<unknown> = Promise.resolve();
    act(() => {
      firstAsync = form.validateAsync("email", "change");
      secondAsync = form.validateAsync("email", "change");
    });

    // State & Fields tab shows field error and subscriber count
    expect(container.querySelector('[data-rfdt-panel="state"]')).not.toBeNull();
    const nameOption = Array.from(container.querySelectorAll('[role="option"]')).find((el) =>
      el.textContent?.startsWith("name"),
    );
    click(nameOption ?? null);
    const inspector = container.querySelector('[data-rfdt-field-inspector="true"]');
    expect(inspector?.textContent).toContain("Too short");
    expect(inspector?.textContent).toContain("meta subs: 1");

    // Switch to Diagnostics tab
    click(findButtonByText("Diagnostics") ?? null);
    expect(container.querySelector('[data-rfdt-panel="diagnostics"]')).not.toBeNull();
    expect(container.querySelectorAll("[data-rfdt-diagnostic-code]")).toHaveLength(2);

    // Filter to Errors only
    click(findButtonByText("Errors (1)") ?? null);
    const errorCards = container.querySelectorAll("[data-rfdt-diagnostic-code]");
    expect(errorCards).toHaveLength(1);
    expect(errorCards[0].getAttribute("data-rfdt-diagnostic-code")).toBe("SET_VALUE_FAILED");

    // Filter to Warnings only
    click(findButtonByText("Warnings (1)") ?? null);
    const warnCards = container.querySelectorAll("[data-rfdt-diagnostic-code]");
    expect(warnCards).toHaveLength(1);
    expect(warnCards[0].getAttribute("data-rfdt-diagnostic-code")).toBe(
      "ARRAY_INDEX_OUT_OF_BOUNDS",
    );

    // Clicking the diagnostic's field link ("tags") jumps to State tab with "tags" selected
    const tagsLink = warnCards[0].querySelector("button.rfdt-link");
    click(tagsLink);
    expect(container.querySelector('[data-rfdt-panel="state"]')).not.toBeNull();
    expect(container.querySelector('[data-rfdt-field-inspector="true"]')?.textContent).toContain(
      "tags",
    );

    // Finish async validations so aborted validation:async:end is emitted
    await act(async () => {
      for (const resolve of asyncResolvers) {
        resolve(null);
      }
      await Promise.all([firstAsync, secondAsync]);
    });

    // Switch to Timeline tab and check category filtering + aborted badge + inline diff
    click(findButtonByText("Timeline") ?? null);
    expect(container.querySelector('[data-rfdt-panel="timeline"]')).not.toBeNull();
    expect(container.textContent).toContain('"Jane"');
    expect(container.textContent).toContain('"Jo"');
    expect(container.textContent).toContain("aborted");

    click(findButtonByText("Array") ?? null);
    const arrayRows = container.querySelectorAll("[data-rfdt-event-type]");
    expect(arrayRows).toHaveLength(1);
    expect(arrayRows[0].getAttribute("data-rfdt-event-type")).toBe("field:array");

    // Switch to Validators & Subs tab
    click(findButtonByText("Validators & Subs") ?? null);
    const validatorsPanel = container.querySelector('[data-rfdt-panel="validators"]');
    expect(validatorsPanel).not.toBeNull();
    expect(validatorsPanel?.querySelector(".rfdt-wildcard")?.textContent).toBe("[n]");
    expect(validatorsPanel?.textContent).toContain("contacts.");
    expect(validatorsPanel?.textContent).toContain("email");

    unsubSub();
  });

  it("supports multi-form switching, DOM click-to-select field picker, and live adapter toggles", () => {
    const formA = new FormControl({ defaultValues: { ...defaultValues, name: "FormAUser" } });
    const formB = new FormControl({ defaultValues: { ...defaultValues, name: "FormBUser" } });
    const devtools = createFormDevTools();
    const unsubA = devtools.register(formA, { id: "form-a", name: "Checkout" });
    const unsubB = devtools.register(formB, { id: "form-b", name: "Settings" });

    // Create a host page input outside the devtools root for click-to-select picker testing
    const hostInput = document.createElement("input");
    hostInput.name = "email";
    document.body.appendChild(hostInput);

    const consoleErrorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    render(<RonFormDevTools devTools={devtools} defaultOpen />);

    // Initially displays Checkout (FormA)
    expect(container.querySelector('[data-rfdt-panel="state"]')?.textContent).toContain(
      "FormAUser",
    );

    // Switch to Settings (FormB) via dropdown
    const select = container.querySelector<HTMLSelectElement>('[data-rfdt-form-select="true"]');
    setInputValue(select, "form-b");
    expect(container.querySelector('[data-rfdt-panel="state"]')?.textContent).toContain(
      "FormBUser",
    );

    // Activate DOM click-to-select field picker and click host input[name="email"]
    click(findButtonByText("Pick Field") ?? null);
    expect(container.textContent).toContain("Click any form field on the page");
    click(hostInput);
    expect(container.querySelector('[data-rfdt-field-inspector="true"]')?.textContent).toContain(
      "email",
    );

    // Options menu starts closed behind the 3-dot button
    const menuTrigger = container.querySelector('[data-rfdt-menu-trigger="true"]');
    expect(menuTrigger?.getAttribute("data-active")).toBe("false");
    expect(container.querySelector('[data-rfdt-menu="true"]')).toBeNull();
    click(menuTrigger);
    expect(container.querySelector('[data-rfdt-menu="true"]')).not.toBeNull();

    // Toggle Console Logger ON and trigger error diagnostic
    const consoleLoggerBtn = findButtonByText("Console Logger") ?? null;
    expect(consoleLoggerBtn?.getAttribute("aria-checked")).toBe("false");
    click(consoleLoggerBtn);
    expect(consoleLoggerBtn?.getAttribute("aria-checked")).toBe("true");
    expect(menuTrigger?.getAttribute("data-active")).toBe("true");
    act(() => {
      formB.setFieldValue("profile.age.bad" as "name", "x" as never);
    });
    expect(consoleErrorSpy).toHaveBeenCalledTimes(1);

    // Toggle Strict Mode ON -> error diagnostic now throws RonFormError
    const strictModeBtn = findButtonByText("Strict Mode") ?? null;
    expect(strictModeBtn?.getAttribute("aria-checked")).toBe("false");
    click(strictModeBtn);
    expect(strictModeBtn?.getAttribute("aria-checked")).toBe("true");
    expect(() => {
      act(() => {
        formB.setFieldValue("profile.age.bad" as "name", "x" as never);
      });
    }).toThrow(RonFormError);

    // Toggle Dock & Theme
    click(container.querySelector('button[aria-label="Dock right"]'));
    expect(
      container.querySelector('[data-rfdt-drawer="true"]')?.getAttribute("data-dock-pos"),
    ).toBe("right");

    click(findButtonByText("Light theme") ?? null);
    expect(container.querySelector('[data-rfdt-root="true"]')?.getAttribute("data-theme")).toBe(
      "light",
    );

    // Pressing Escape closes the menu
    act(() => {
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    });
    expect(container.querySelector('[data-rfdt-menu="true"]')).toBeNull();

    // Reopening and clicking outside closes the menu
    click(container.querySelector('[data-rfdt-menu-trigger="true"]'));
    expect(container.querySelector('[data-rfdt-menu="true"]')).not.toBeNull();
    click(container.querySelector('[data-rfdt-panel="state"]'));
    expect(container.querySelector('[data-rfdt-menu="true"]')).toBeNull();

    consoleErrorSpy.mockRestore();
    hostInput.remove();
    act(() => {
      unsubA();
      unsubB();
    });
  });
});
