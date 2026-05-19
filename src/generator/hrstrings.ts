import { xmlAttr, xmlText } from "../utils/naming";
import type { UINode } from "./model";

export interface HrString {
  /** snake_case identifier used as the `name` attribute. */
  id: string;
  /** Final rendered text (textCase already applied by typography pass). */
  text: string;
}

/**
 * Collect every non-empty Label in the tree as a HrString. Class names are
 * already collision-suffixed by the traversal, so converting them to
 * snake_case yields unique ids without further work here.
 */
export function collectHrStrings(root: UINode): HrString[] {
  const out: HrString[] = [];
  walk(root, out);
  return out;
}

function walk(node: UINode, out: HrString[]): void {
  if (node.kind === "label") {
    if (node.text.length > 0) {
      out.push({ id: node.key, text: node.text });
    }
    return;
  }
  for (const child of node.children) walk(child, out);
}

/** Render a Highrise strings file: <?xml ...?><resources><string ...>…</string></resources>. */
export function emitHrStrings(root: UINode): string {
  const strings = collectHrStrings(root);
  if (strings.length === 0) {
    return `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n</resources>\n`;
  }
  const body = strings
    .map((s) => `  <string name="${xmlAttr(s.id)}">${xmlText(s.text)}</string>`)
    .join("\n");
  return `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n${body}\n</resources>\n`;
}
