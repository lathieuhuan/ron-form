export function resolveFieldPathFromElement(
  target: EventTarget | null,
  knownPaths: ReadonlySet<string>,
): string | null {
  if (!(target instanceof Element)) {
    return null;
  }

  let current: Element | null = target;

  while (current && current !== document.body) {
    const explicit = current.getAttribute("data-rf-field") || current.getAttribute("data-field");
    if (explicit) {
      return explicit;
    }

    const nameAttr = current.getAttribute("name");
    if (nameAttr && (knownPaths.size === 0 || knownPaths.has(nameAttr))) {
      return nameAttr;
    }

    if (current instanceof HTMLLabelElement && current.htmlFor) {
      const labeled = document.getElementById(current.htmlFor);
      if (labeled) {
        const labeledName =
          labeled.getAttribute("data-rf-field") ||
          labeled.getAttribute("data-field") ||
          labeled.getAttribute("name") ||
          labeled.id;
        if (labeledName && (knownPaths.size === 0 || knownPaths.has(labeledName))) {
          return labeledName;
        }
      }
    }

    if (current.id && knownPaths.has(current.id)) {
      return current.id;
    }

    if (nameAttr) {
      return nameAttr;
    }

    current = current.parentElement;
  }

  return null;
}

export function triggerJsonDownload(filename: string, content: string): void {
  if (typeof document === "undefined" || typeof URL === "undefined" || !URL.createObjectURL) {
    return;
  }

  const blob = new Blob([content], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}
