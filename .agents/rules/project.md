# Project Intro

This is a repository for ron-form development. Read [README.md](../../lib/README.md) for information about this library.

## Repository structure

This repository contains 2 parts: the ron-form library and the web app for ron-form demonstration.

### Ron Form

- ron-form source code locates in `lib/` directory. It has 3 sub-directories for core implementation, React integration, and optional DevTools:
  - `lib/core`: Framework-agnostic core implementation (TypeScript only, zero runtime dependencies), including typed errors (`RonFormError`), diagnostics, and lazy `_devBus` lifecycle events.
  - `lib/react`: React bindings (`createFormContext`, `fieldArray`, hooks).
  - `lib/devtools`: Optional DevTools shipped via separate entrypoints (`ron-form/devtools` headless controller + `attachConsoleLogger`/`attachStrictMode` adapters, and `ron-form/devtools/react` `<RonFormDevTools />` panel).
- Unit tests are colocated in a `__test__` folder inside each corresponding directory (e.g., `lib/core/__test__`, `lib/core/utils/__test__`, `lib/devtools/__test__`, `lib/devtools/react/__test__`).

### Documentation

- Repo-wide documentation, architecture plans, and cross-package guides live in `docs/` at the repository root.
- Package-specific documentation (internal flows, design notes, specs) lives in `lib/<package>/docs/` (e.g., `lib/core/docs/`, `lib/react/docs/`, `lib/devtools/docs/`).
- Check both `docs/` and the relevant `lib/<package>/docs/` directory before making non-trivial changes, and keep existing docs in sync when behavior changes.

### Public vs. Internal APIs

- Public API interfaces in `lib/core/types/` (such as `FormApi` in `form-api.ts` and `FieldApi` in `field-api.ts`) are meant strictly for host applications outside `lib/`. Do not add internal or adapter-only APIs to these interfaces.
- Keep internal/adapter-facing APIs on the concrete controller classes (`FormControl`, `FieldControl`, etc.).
- When adapters inside `lib/` (e.g., `lib/react`, `lib/devtools`) need internal APIs, cast from the public interface to the concrete class (e.g., `form as FormControl<TFormValues>`).

### React Bindings & `createFormContext`

- Standalone React hooks and utilities (`useForm`, `useField`, `useFieldArray`, `useFieldMeta`, `useFieldValue`, `useFormMeta`, `fieldArray`) are the universal layer: they take an explicit `form` instance so they work in both isolated forms and cross-form reusable components.
- `createFormContext<TFormValues>()` is intentionally an optional, thin ergonomic shortcut for isolated, strongly typed forms.
- Keep `createFormContext` scoped to primitives built on its internal `FormContext` (`Form`, `FormMeta`, `Field`, `useFormInstance`, plus the pre-typed `useForm` alias). Do not mirror standalone hooks/helpers into `createFormContext` — consumers inside a context form can pass `useFormInstance()` to standalone hooks, or skip `createFormContext` altogether and pass a `useForm()` instance directly.

### Demonstrating web app

The demonstrating web app for ron-form locates in `src/` directory. It uses custom UI components built with TailwindCSS and integrates `<RonFormDevTools />` across all demo forms (including the DevTools Playground route).
