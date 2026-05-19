import type { UINode } from "./model";

export interface LabelEntry {
  /** Unique CSS class assigned to the label, e.g. "title". */
  className: string;
  /** Original Figma layer name, useful when class names get collision-suffixed. */
  rawName: string;
  /** Final rendered text after textCase transformation. */
  text: string;
  /** Resolved font size (e.g. "24px"), or null when the label has mixed sizes. */
  fontSize: string | null;
  /** Per-label hrstring key — preserved through dedup, so it stays distinct
   *  even when multiple labels share a className. */
  key: string;
}

/** Walk the IR and return one entry per UILabel node, in document order. */
export function collectLabels(root: UINode): LabelEntry[] {
  const out: LabelEntry[] = [];
  walk(root, out);
  return out;
}

function walk(node: UINode, out: LabelEntry[]): void {
  if (node.kind === "label") {
    out.push({
      className: node.name,
      rawName: node.rawName,
      text: node.text,
      fontSize: node.style["font-size"] ?? null,
      key: node.key,
    });
    return;
  }
  for (const child of node.children) walk(child, out);
}
