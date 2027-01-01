# Coding Style

## General

- Prefer readability over performance.
- Use early returns whenever possible.

## Typescript

- In general, prefer `type` to `interface`. Use `interface` when `type` cannot achieve the desired result, such as intention for declaration merging.
- Avoid type `any` as much as possible.
- Always include `default` in switch/case and type guard with `never` if all cases are handled:

  ```ts
  switch (variant) {
    case "A":
      ...
    case "B":
      ...
    default:
      variant satisfies never;
      // throw new Error("Unhandled") if a return is required
  }
  ```

## React

Use React composition with scoped feature providers instead of prop-drilling through monolithic wrapper components:

- Keep layout containers (Drawer, Modal, etc.) children-driven so the top-level component declaratively composes the UI tree.
- Encapsulate each cross-cutting UI concern (open state, theme/styles, container resize...) in its own small provider folder (Component.tsx, Component.context.ts, index.ts) that owns its state, effects, and context hook.
- Prefer small, self-contained leaf controls (ToggleButton, ExportButton, etc.) that read from context directly, and own their local UI state/timers.
- Keep simple leaves as flat files; promote components with context or sub-components to a folder with an index.ts barrel.
- Extend native ComponentProps<...> on interactive primitives, merging className and composing event handlers.
