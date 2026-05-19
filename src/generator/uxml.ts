import {
  CLICK_OFF_NAME,
  UXML_HEADER,
  WRAPPER_ELEMENT,
  WRAPPER_PICKING_MODE,
  isPanelClass,
} from "../config/highrise";
import { xmlAttr } from "../utils/naming";
import type { UINode } from "./model";

const INDENT = "  ";

export interface EmitUxmlOptions {
  /** Class name on the wrapper element — typically kebab(filename). */
  wrapperClass: string;
}

export function emitUxml(root: UINode, options: EmitUxmlOptions): string {
  const inner = renderNode(root, 2);
  const cls = xmlAttr(options.wrapperClass);
  const clickOff = isPanelClass(options.wrapperClass)
    ? `    <VisualElement name="${CLICK_OFF_NAME}" />\n`
    : "";
  return `${UXML_HEADER}\n  <${WRAPPER_ELEMENT} class="${cls}" picking-mode="${WRAPPER_PICKING_MODE}">\n${clickOff}${inner}  </${WRAPPER_ELEMENT}>\n</UXML>\n`;
}

function renderNode(node: UINode, depth: number): string {
  const pad = INDENT.repeat(depth);
  const cls = node.classes.length ? ` class="${xmlAttr(node.classes.join(" "))}"` : "";

  if (node.kind === "label") {
    return `${pad}<hr:UILocalizedLabel${cls} key="${xmlAttr(node.key)}" />\n`;
  }

  const nameAttr = node.nameAttr ? ` name="${xmlAttr(node.nameAttr)}"` : "";

  if (node.children.length === 0) {
    return `${pad}<VisualElement${nameAttr}${cls} />\n`;
  }

  const inner = node.children.map((c) => renderNode(c, depth + 1)).join("");
  return `${pad}<VisualElement${nameAttr}${cls}>\n${inner}${pad}</VisualElement>\n`;
}
