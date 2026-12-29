# Project Intro

This is a repository for ron-form development. Read [README.md](../../lib/README.md) for information about this library.

## Repository structure

This repository contains 2 parts: the ron-form library and the web app for ron-form demonstration.

### Ron Form

- ron-form source code locates in `lib/` directory. It has 3 sub-directories for core implementation, React integration, and optional DevTools:
  - `lib/core`: Framework-agnostic core implementation (TypeScript only, zero runtime dependencies), including typed errors (`RonFormError`), diagnostics, and lazy `_devBus` lifecycle events.
  - `lib/react`: React bindings (`createContexts`, `fieldArray`, hooks).
  - `lib/devtools`: Optional DevTools shipped via separate entrypoints (`ron-form/devtools` headless controller + `attachConsoleLogger`/`attachStrictMode` adapters, and `ron-form/devtools/react` `<RonFormDevTools />` panel).
- Unit tests are colocated in a `__test__` folder inside each corresponding directory (e.g., `lib/core/__test__`, `lib/core/utils/__test__`, `lib/devtools/__test__`, `lib/devtools/react/__test__`).

### Public vs. Internal APIs

- Public API interfaces in `lib/core/types/` (such as `FormApi` in `form-api.ts` and `FieldApi` in `field-api.ts`) are meant strictly for host applications outside `lib/`. Do not add internal or adapter-only APIs to these interfaces.
- Keep internal/adapter-facing APIs on the concrete controller classes (`FormControl`, `FieldControl`, etc.).
- When adapters inside `lib/` (e.g., `lib/react`, `lib/devtools`) need internal APIs, cast from the public interface to the concrete class (e.g., `form as FormControl<TFormValues>`).

### Demonstrating web app

The demonstrating web app for ron-form locates in `src/` directory. It uses custom UI components built with TailwindCSS and integrates `<RonFormDevTools />` across all demo forms (including the DevTools Playground route).
