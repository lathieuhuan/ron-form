import { describe, expect, it } from "vitest";
import { PathTrie } from "../PathTrie";

describe("PathTrie", () => {
  const contactsRoot = "contacts";
  const contact0Name = "contacts.0.name";
  const contact0Phone = "contacts.0.phones.0.number";
  const contact1Name = "contacts.1.name";
  const otherField = "profile.name";

  it("collects only strict descendants under a prefix by default", () => {
    const trie = new PathTrie();

    trie.add(contactsRoot);
    trie.add(contact0Name);
    trie.add(contact0Phone);
    trie.add(contact1Name);
    trie.add(otherField);

    const result = new Set<string>();
    trie.collectSubtree(contactsRoot, result);

    expect(result).toEqual(new Set([contact0Name, contact0Phone, contact1Name]));
  });

  it("includes the prefix itself when includeSelf is true", () => {
    const trie = new PathTrie();

    trie.add(contactsRoot);
    trie.add(contact0Name);
    trie.add(otherField);

    const result = new Set<string>();
    trie.collectSubtree(contactsRoot, result, { includeSelf: true });

    expect(result).toEqual(new Set([contactsRoot, contact0Name]));
  });

  it("skips excluded paths", () => {
    const trie = new PathTrie();

    trie.add(contact0Name);
    trie.add(contact0Phone);
    trie.add(contact1Name);

    const exclude = new Set([contact0Name]);
    const result = new Set<string>();
    trie.collectSubtree(contactsRoot, result, { exclude });

    expect(result).toEqual(new Set([contact0Phone, contact1Name]));
  });

  it("reference-counts duplicate adds and prunes empty branches on remove", () => {
    const trie = new PathTrie();

    trie.add(contact0Name);
    trie.add(contact0Name);
    trie.add(contact1Name);

    trie.remove(contact0Name);

    const afterFirstRemove = new Set<string>();
    trie.collectSubtree(contactsRoot, afterFirstRemove);
    expect(afterFirstRemove).toEqual(new Set([contact0Name, contact1Name]));

    trie.remove(contact0Name);

    const afterSecondRemove = new Set<string>();
    trie.collectSubtree(contactsRoot, afterSecondRemove);
    expect(afterSecondRemove).toEqual(new Set([contact1Name]));

    // Removing an already-removed or non-existent path is a safe no-op
    trie.remove(contact0Name);
    trie.remove("missing.path");

    trie.remove(contact1Name);

    const afterAllRemoved = new Set<string>();
    trie.collectSubtree(contactsRoot, afterAllRemoved);
    expect(afterAllRemoved.size).toBe(0);
  });

  it("does not match sibling prefixes that share a string prefix without a dot boundary", () => {
    const trie = new PathTrie();

    trie.add("contactsExtra.0.name");
    trie.add(contact0Name);

    const result = new Set<string>();
    trie.collectSubtree(contactsRoot, result);

    expect(result).toEqual(new Set([contact0Name]));
  });
});
