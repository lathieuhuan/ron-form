type TrieNode<TPath extends string> = {
  path?: TPath;
  refCount: number;
  children: Map<string, TrieNode<TPath>>;
};

export type CollectSubtreeOptions<TPath extends string> = {
  includeSelf?: boolean;
  exclude?: ReadonlySet<TPath>;
};

function createNode<TPath extends string>(): TrieNode<TPath> {
  return {
    refCount: 0,
    children: new Map(),
  };
}

export class PathTrie<TPath extends string = string> {
  private root: TrieNode<TPath> = createNode();

  add = (path: TPath): void => {
    const segments = path.split(".");
    let node = this.root;

    for (let i = 0; i < segments.length; i++) {
      const segment = segments[i];
      let child = node.children.get(segment);

      if (!child) {
        child = createNode();
        node.children.set(segment, child);
      }

      node = child;
    }

    node.path = path;
    node.refCount++;
  };

  remove = (path: TPath): void => {
    const segments = path.split(".");
    const trail: Array<[TrieNode<TPath>, string]> = [];
    let node = this.root;

    for (let i = 0; i < segments.length; i++) {
      const segment = segments[i];
      const child = node.children.get(segment);

      if (!child) {
        return;
      }

      trail.push([node, segment]);
      node = child;
    }

    if (node.refCount === 0) {
      return;
    }

    node.refCount--;

    if (node.refCount > 0) {
      return;
    }

    node.path = undefined;

    for (let i = trail.length - 1; i >= 0; i--) {
      const [parent, segment] = trail[i];
      const current = parent.children.get(segment);

      if (!current || current.refCount > 0 || current.children.size > 0) {
        break;
      }

      parent.children.delete(segment);
    }
  };

  collectSubtree = (
    prefix: string,
    out: Set<TPath>,
    options: CollectSubtreeOptions<TPath> = {},
  ): void => {
    const { includeSelf = false, exclude } = options;
    const segments = prefix.split(".");
    let node = this.root;

    for (let i = 0; i < segments.length; i++) {
      const child = node.children.get(segments[i]);

      if (!child) {
        return;
      }

      node = child;
    }

    if (includeSelf && node.refCount > 0 && node.path !== undefined && !exclude?.has(node.path)) {
      out.add(node.path);
    }

    this.collectChildren(node, out, exclude);
  };

  private collectChildren = (
    node: TrieNode<TPath>,
    out: Set<TPath>,
    exclude?: ReadonlySet<TPath>,
  ): void => {
    for (const child of node.children.values()) {
      if (child.refCount > 0 && child.path !== undefined && !exclude?.has(child.path)) {
        out.add(child.path);
      }

      if (child.children.size > 0) {
        this.collectChildren(child, out, exclude);
      }
    }
  };
}
