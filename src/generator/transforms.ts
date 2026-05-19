// Post-traversal IR transforms.
//
// flattenPaddingContainers: a container layer whose name contains "padding"
// is treated as a pass-through visual wrapper. It gets removed from the tree,
// and a small set of "decorative" properties are copied onto each of its
// direct children:
//   - padding / padding-*  (the spacing it was named for)
//   - background-color     (so the child carries the wrapper's fill)
//   - border-radius and per-corner border-*-radius
// Other styles on the wrapper (flex-direction, justify-content, dimensions,
// etc.) are dropped, since the wrapper exists purely to decorate.
//
// deduplicateByLayerName: when several VisualElements share the same Figma
// layer name (and therefore would produce class names "foo", "foo-2", "foo-3"
// after collision-suffixing), collapse them all to the same class so only one
// style block is emitted. Labels are left alone — duplicate hrstring keys
// would clobber each other.
//
// renameRootPanelToContainer: if the selected (root) frame's name ends with
// "Panel", rename its class from "*-panel" to "*-container". The wrapper
// class (also "*-panel" since it's the filename) keeps its shell styles, and
// the root's actual designer styles get their own non-colliding rule.
//
// applyDesignSystemPatterns: recognize named patterns (e.g. "left corner
// button") and rewrite the subtree to use the project's standardized markup +
// classes. Returns matching USS rule blocks alongside the new IR so the USS
// emitter can append them at the end of the file.
//
// filterOrphanedAssets: after all transforms, drop any AssetRequest whose
// className is no longer referenced by the IR — happens when dedupe collapses
// instances or a pattern transform replaces a subtree.

import {
  CLOSE_BUTTON_NAME_ATTR,
  CORNER_BUTTON_USS,
  imageUrl,
} from "../config/highrise";
import type { AssetRequest, UIElement, UINode, UIStyle } from "./model";

export function flattenPaddingContainers(root: UINode): UINode {
  if (root.kind !== "element") return root;
  return flatten(root);
}

function flatten(node: UIElement): UIElement {
  const newChildren: UINode[] = [];
  for (const child of node.children) {
    if (child.kind !== "element") {
      newChildren.push(child);
      continue;
    }

    // Recurse first so nested padding containers collapse from the inside out.
    const flattened = flatten(child);

    if (isPaddingContainer(flattened)) {
      const migrated = extractMigratedStyles(flattened.style);
      for (const grandchild of flattened.children) {
        mergeMigratedStyles(grandchild, migrated);
        newChildren.push(grandchild);
      }
    } else {
      newChildren.push(flattened);
    }
  }
  return { ...node, children: newChildren };
}

function isPaddingContainer(node: UIElement): boolean {
  return /padding/i.test(node.rawName);
}

function extractMigratedStyles(style: UIStyle): UIStyle {
  const out: UIStyle = {};
  for (const [k, v] of Object.entries(style)) {
    if (
      k === "padding" ||
      k.startsWith("padding-") ||
      k === "background-color" ||
      k === "border-radius" ||
      (k.startsWith("border-") && k.endsWith("-radius"))
    ) {
      out[k] = v;
    }
  }
  return out;
}

function mergeMigratedStyles(node: UINode, migrated: UIStyle): void {
  // Outer wrapper wins on conflict — its decorative intent should take
  // precedence over any same-named property already on the child.
  Object.assign(node.style, migrated);
}

/**
 * Collapse VisualElement nodes sharing the same original Figma layer name to
 * a single class. The first occurrence is canonical; later occurrences are
 * renamed to it. Since the USS emitter dedupes by class via its `seen` set,
 * only the first node's styles get emitted.
 *
 * Two-step normalization keeps the output clean:
 *   1. Dedup key strips trailing " N" so Figma's auto-numbered duplicates
 *      collapse together ("Icon Container", "Icon Container 2", ... all share
 *      the same key).
 *   2. The canonical class strips trailing "-N" so the emitted class is the
 *      base form ("icon-container", never "icon-container-2"), even when no
 *      un-numbered variant appears in the tree.
 *
 * Labels are excluded: two labels named the same in Figma may still hold
 * different text and need distinct &lt;string&gt; entries in .hrstrings.
 *
 * AssetRequests are updated so their className matches the IR's canonical
 * class; subsequent duplicates per className are dropped here (only the first
 * — the one whose URL ends up in the USS — survives).
 */
export interface DedupeResult {
  root: UINode;
  assetRequests: AssetRequest[];
}

export function deduplicateByLayerName(
  root: UINode,
  assetRequests: AssetRequest[],
): DedupeResult {
  const canonicalByBaseName = new Map<string, string>();
  const classRenames = new Map<string, string>();

  const newRoot = walkDedup(root, canonicalByBaseName, classRenames);

  // Update each AssetRequest's className to its canonical class, then keep
  // only the first occurrence per className (matches the USS first-wins rule).
  const seen = new Set<string>();
  const updated: AssetRequest[] = [];
  for (const a of assetRequests) {
    const newClassName = classRenames.get(a.className) ?? a.className;
    if (seen.has(newClassName)) continue;
    seen.add(newClassName);
    updated.push({ ...a, className: newClassName });
  }

  return { root: newRoot, assetRequests: updated };
}

/**
 * "Icon Container 2" → "Icon Container". Strip a trailing space+digits group
 * so Figma's auto-numbered duplicates share a dedup key. The lazy `.+?` plus
 * end anchor guarantees we keep at least one non-numeric segment (e.g., "2"
 * by itself isn't stripped, since there's nothing in front of it).
 */
function normalizeRawName(rawName: string): string {
  return rawName.trim().replace(/^(.+?)\s+\d+$/, "$1");
}

function walkDedup(
  node: UINode,
  canonical: Map<string, string>,
  classRenames: Map<string, string>,
): UINode {
  const baseName = normalizeRawName(node.rawName);
  let canonicalName = canonical.get(baseName);
  if (canonicalName === undefined) {
    // Strip a trailing "-N" off the first occurrence's class so the canonical
    // is always the base form even when no un-suffixed variant appears.
    canonicalName = node.name.replace(/-\d+$/, "") || node.name;
    canonical.set(baseName, canonicalName);
  }

  classRenames.set(node.name, canonicalName);

  // Labels reuse the canonical class so multiple text nodes named the same
  // share one USS rule. Their `key` (locked in at traversal) keeps them
  // distinct in .hrstrings.
  if (node.kind === "label") {
    return { ...node, name: canonicalName, classes: [canonicalName] };
  }

  return {
    ...node,
    name: canonicalName,
    classes: [canonicalName],
    children: node.children.map((c) => walkDedup(c, canonical, classRenames)),
  };
}

/**
 * If the root's class ends with "-panel", rename it to end with "-container"
 * AND swap its size/positioning for the screen-anchor convention. The wrapper
 * class (derived from the filename, also "-panel") keeps its shell-layout
 * rule; the container fills the screen width and pins to the bottom.
 *
 * Style mutation: drop `width` and `height` from the designer's resolved
 * styles, then append `width: 100%`, `position: absolute`, `bottom: 0px`.
 * All other styles (flex-direction, padding, fills, etc.) are preserved.
 */
export function renameRootPanelToContainer(root: UINode): UINode {
  if (root.kind !== "element") return root;
  const renamed = renamePanelClass(root.name);
  if (renamed === root.name) return root;

  const newStyle: UIStyle = { ...root.style };
  delete newStyle.width;
  delete newStyle.height;
  newStyle.width = "100%";
  newStyle.position = "absolute";
  newStyle.bottom = "0px";

  return { ...root, name: renamed, classes: [renamed], style: newStyle };
}

function renamePanelClass(name: string): string {
  if (name === "panel") return "container";
  if (name.endsWith("-panel")) {
    return name.slice(0, -"-panel".length) + "-container";
  }
  return name;
}

// ─────────────────────────────────────────────────────────────────────────────
// Design-system patterns
// ─────────────────────────────────────────────────────────────────────────────

export interface PatternResult {
  root: UINode;
  /** Pre-built USS blocks to append at the end of the emitted USS. */
  designSystemBlocks: string[];
}

/**
 * Rewrite known design-system patterns to their standardized markup, and
 * return the USS rule blocks that match each pattern used.
 *
 * Some hardcoded blocks reference vars (--color-catfish, --image-close, etc.)
 * that the per-node walks wouldn't otherwise register. To keep :root complete,
 * this function mutates the colorAliases and imageReferences maps with any
 * vars its emitted blocks depend on.
 */
export function applyDesignSystemPatterns(
  root: UINode,
  colorAliases: Map<string, string>,
  imageReferences: Map<string, string>,
): PatternResult {
  let hasCornerButton = false;

  function walk(node: UINode): UINode {
    if (node.kind === "label") return node;
    const corner = detectCornerButton(node);
    if (corner) {
      hasCornerButton = true;
      return substituteCornerButton(node, corner);
    }
    return { ...node, children: node.children.map(walk) };
  }

  const newRoot = walk(root);
  const blocks: string[] = [];
  if (hasCornerButton) {
    blocks.push(CORNER_BUTTON_USS);
    // CORNER_BUTTON_USS references these vars — declare them in :root so the
    // file is self-contained.
    colorAliases.set("catfish", "fishbase-catfish");
    colorAliases.set("bonito", "fishbase-bonito");
    imageReferences.set("image-close", imageUrl("Close"));
  }

  return { root: newRoot, designSystemBlocks: blocks };
}

/** Return "left"/"right" if the layer name contains the matching corner-button
 *  phrase, or null otherwise. `\s*` allows PascalCase compounds. */
function detectCornerButton(node: UIElement): "left" | "right" | null {
  if (/left\s*corner\s*button/i.test(node.rawName)) return "left";
  if (/right\s*corner\s*button/i.test(node.rawName)) return "right";
  return null;
}

function substituteCornerButton(node: UIElement, side: "left" | "right"): UIElement {
  const iconChild: UIElement = {
    kind: "element",
    id: `${node.id}-icon`,
    rawName: "Close Icon",
    name: "corner-button-icon",
    classes: ["corner-button-icon", "close-icon"],
    style: {},
    children: [],
  };

  return {
    ...node,
    name: "corner-button",
    classes: ["corner-button", `corner-button-${side}`],
    style: {},
    children: [iconChild],
    nameAttr: CLOSE_BUTTON_NAME_ATTR,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Orphaned-asset cleanup
// ─────────────────────────────────────────────────────────────────────────────

export function filterOrphanedAssets(
  root: UINode,
  assetRequests: AssetRequest[],
): AssetRequest[] {
  const used = new Set<string>();
  collectClassNames(root, used);
  return assetRequests.filter((a) => used.has(a.className));
}

function collectClassNames(node: UINode, out: Set<string>): void {
  for (const cls of node.classes) out.add(cls);
  if (node.kind === "element") {
    for (const child of node.children) collectClassNames(child, out);
  }
}
