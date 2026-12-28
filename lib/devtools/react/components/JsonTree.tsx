import { useState } from "react";

export interface JsonTreeProps {
  readonly value: unknown;
  readonly defaultExpandedDepth?: number;
  readonly onSelectPath?: (path: string) => void;
  readonly selectablePaths?: ReadonlySet<string>;
}

interface JsonNodeProps {
  readonly label?: string;
  readonly value: unknown;
  readonly path: string;
  readonly depth: number;
  readonly defaultExpandedDepth: number;
  readonly ancestors: ReadonlySet<object>;
  readonly onSelectPath?: (path: string) => void;
  readonly selectablePaths?: ReadonlySet<string>;
}

function getEntries(value: object): Array<[string, unknown]> {
  if (Array.isArray(value)) {
    return value.map((item, idx) => [String(idx), item]);
  }
  if (value instanceof Map) {
    return Array.from(value.entries()).map(([k, v], idx) => [`[${idx}] ${String(k)}`, v]);
  }
  if (value instanceof Set) {
    return Array.from(value.values()).map((v, idx) => [String(idx), v]);
  }
  if (value instanceof Error) {
    const pairs: Array<[string, unknown]> = [
      ["name", value.name],
      ["message", value.message],
    ];
    if ("code" in value) {
      pairs.push(["code", (value as { code?: unknown }).code]);
    }
    if ("cause" in value && value.cause !== undefined) {
      pairs.push(["cause", value.cause]);
    }
    return pairs;
  }
  return Object.entries(value);
}

function getSummary(value: object, entryCount: number): string {
  if (Array.isArray(value)) {
    return `Array(${entryCount})`;
  }
  if (value instanceof Map) {
    return `Map(${entryCount})`;
  }
  if (value instanceof Set) {
    return `Set(${entryCount})`;
  }
  if (value instanceof Error) {
    return `${value.name}: ${value.message}`;
  }
  if (value instanceof Date) {
    return `Date(${value.toISOString()})`;
  }
  return entryCount === 0 ? "{}" : `{…} (${entryCount})`;
}

function renderPrimitive(value: unknown) {
  if (value === null) {
    return <span className="rfdt-json-null">null</span>;
  }
  if (value === undefined) {
    return <span className="rfdt-json-null">undefined</span>;
  }
  if (typeof value === "string") {
    return <span className="rfdt-json-string">{JSON.stringify(value)}</span>;
  }
  if (typeof value === "number") {
    return <span className="rfdt-json-number">{String(value)}</span>;
  }
  if (typeof value === "bigint") {
    return <span className="rfdt-json-number">{`${value.toString()}n`}</span>;
  }
  if (typeof value === "boolean") {
    return <span className="rfdt-json-boolean">{String(value)}</span>;
  }
  if (typeof value === "function") {
    return <span className="rfdt-json-null">{`[Function: ${value.name || "anonymous"}]`}</span>;
  }
  if (typeof value === "symbol") {
    return <span className="rfdt-json-boolean">{value.toString()}</span>;
  }
  return <span>{String(value)}</span>;
}

function JsonNode({
  label,
  value,
  path,
  depth,
  defaultExpandedDepth,
  ancestors,
  onSelectPath,
  selectablePaths,
}: JsonNodeProps) {
  const [expanded, setExpanded] = useState(depth < defaultExpandedDepth);

  const isExpandable =
    value !== null &&
    typeof value === "object" &&
    !(value instanceof Date) &&
    !(value instanceof RegExp);

  const isCircular = isExpandable && ancestors.has(value);
  const canSelect = Boolean(
    onSelectPath && path && (!selectablePaths || selectablePaths.has(path)),
  );

  const renderLabel = () => {
    if (label === undefined) {
      return null;
    }

    if (canSelect && onSelectPath) {
      return (
        <>
          <button
            type="button"
            className="rfdt-json-key-btn"
            onClick={() => onSelectPath(path)}
            title={`Inspect field "${path}"`}
          >
            {label}
          </button>
          <span className="rfdt-dim">:</span>
        </>
      );
    }

    return (
      <>
        <span className="rfdt-json-key">{label}</span>
        <span className="rfdt-dim">:</span>
      </>
    );
  };

  if (!isExpandable) {
    return (
      <div className={depth === 0 ? "rfdt-json-root" : "rfdt-json-node"}>
        <div className="rfdt-json-row">
          {renderLabel()}
          {value instanceof Date ? (
            <span className="rfdt-json-string">{value.toISOString()}</span>
          ) : value instanceof RegExp ? (
            <span className="rfdt-json-string">{value.toString()}</span>
          ) : (
            renderPrimitive(value)
          )}
        </div>
      </div>
    );
  }

  if (isCircular) {
    return (
      <div className={depth === 0 ? "rfdt-json-root" : "rfdt-json-node"}>
        <div className="rfdt-json-row">
          {renderLabel()}
          <span className="rfdt-json-null">[Circular]</span>
        </div>
      </div>
    );
  }

  const entries = getEntries(value);
  const nextAncestors = new Set(ancestors);
  nextAncestors.add(value);

  return (
    <div className={depth === 0 ? "rfdt-json-root" : "rfdt-json-node"}>
      <div className="rfdt-json-row">
        <button
          type="button"
          className="rfdt-json-caret"
          onClick={() => setExpanded((prev) => !prev)}
          aria-label={expanded ? "Collapse node" : "Expand node"}
          aria-expanded={expanded}
        >
          {expanded ? "▾" : "▸"}
        </button>
        {renderLabel()}
        <span className="rfdt-dim">{getSummary(value, entries.length)}</span>
      </div>
      {expanded &&
        entries.map(([key, childValue]) => {
          const childPath = path ? `${path}.${key}` : key;
          return (
            <JsonNode
              key={key}
              label={key}
              value={childValue}
              path={childPath}
              depth={depth + 1}
              defaultExpandedDepth={defaultExpandedDepth}
              ancestors={nextAncestors}
              onSelectPath={onSelectPath}
              selectablePaths={selectablePaths}
            />
          );
        })}
    </div>
  );
}

export function JsonTree({
  value,
  defaultExpandedDepth = 2,
  onSelectPath,
  selectablePaths,
}: JsonTreeProps) {
  return (
    <div className="rfdt-json">
      <JsonNode
        value={value}
        path=""
        depth={0}
        defaultExpandedDepth={defaultExpandedDepth}
        ancestors={new Set()}
        onSelectPath={onSelectPath}
        selectablePaths={selectablePaths}
      />
    </div>
  );
}
