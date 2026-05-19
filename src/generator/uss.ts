import {
  CLICK_OFF_RULE,
  WRAPPER_STYLE,
  fontDefinitionUrl,
  isPanelClass,
  landscapeOverrideRule,
} from "../config/highrise";
import { colorAliasLines } from "../mapping/known-colors";
import type { UINode, UIStyle } from "./model";

export interface EmitUssOptions {
  /** Class assigned to the wrapper element. Receives the shell-layout rule. */
  wrapperClass: string;
  /**
   * varName (without leading "--") → file stem under the Fonts directory.
   * Each entry becomes a `--<varName>: url(...)` line in :root.
   */
  fontReferences: Map<string, string>;
  /** varName (without "--") → url(...) string. Each becomes a :root line. */
  imageReferences: Map<string, string>;
  /** varName (without "--") → hex literal. Each becomes a :root line. */
  customColors: Map<string, string>;
  /** Local palette alias → canonical token. Each becomes a `--color-<alias>: var(--color-<canonical>);` line. */
  colorAliases: Map<string, string>;
  /** Pre-built USS blocks appended at the end (design-system patterns). */
  trailingBlocks?: string[];
}

export function emitUss(root: UINode, options: EmitUssOptions): string {
  // The hardcoded Highrise shell style only applies to Panel screens. For
  // anything else, the wrapper class is treated like any other element — its
  // styles come from the Figma root (via the normal collect walk).
  const isPanel = isPanelClass(options.wrapperClass);
  const seen = new Set<string>();
  let wrapperRule = "";
  if (isPanel) {
    wrapperRule = formatRule(`.${options.wrapperClass}`, WRAPPER_STYLE);
    seen.add(options.wrapperClass);
  }

  const designRules: string[] = [];
  collect(root, designRules, seen);

  // Panel- and Toast-rooted screens both get the landscape override targeting
  // their container. Inject the rule directly after the container's own rule
  // so related styles stay adjacent in the file.
  const needsLandscape =
    root.kind === "element" && /(panel|toast)$/i.test(root.rawName.trim());
  if (needsLandscape) {
    const landscape = landscapeOverrideRule(root.name);
    const containerSelector = `.${root.name} {`;
    const idx = designRules.findIndex((r) => r.startsWith(containerSelector));
    if (idx !== -1) {
      designRules.splice(idx + 1, 0, landscape);
    } else {
      designRules.push(landscape);
    }
  }

  const tokens = buildRootBlock(
    options.fontReferences,
    options.imageReferences,
    options.customColors,
    options.colorAliases,
  );
  const clickOff = isPanel ? CLICK_OFF_RULE : "";
  const designSection = designRules.length > 0 ? designRules.join("\n\n") : "";
  const trailing =
    options.trailingBlocks && options.trailingBlocks.length > 0
      ? options.trailingBlocks.join("\n\n")
      : "";

  const sections = [tokens, wrapperRule, clickOff, designSection, trailing].filter(
    Boolean,
  );
  return `${sections.join("\n\n")}\n`;
}

function buildRootBlock(
  fontReferences: Map<string, string>,
  imageReferences: Map<string, string>,
  customColors: Map<string, string>,
  colorAliases: Map<string, string>,
): string {
  const lines: string[] = [];

  // Palette aliases first — local short names pointing at canonical Highrise
  // tokens. Only the aliases actually used in this file are emitted.
  lines.push(...colorAliasLines(colorAliases));

  // Custom colors — raw hex values that didn't match the palette.
  for (const [varName, hex] of sortEntries(customColors)) {
    lines.push(`    --${varName}: ${hex};`);
  }

  for (const [varName, fileStem] of sortEntries(fontReferences)) {
    lines.push(`    --${varName}: ${fontDefinitionUrl(fileStem)};`);
  }

  for (const [varName, url] of sortEntries(imageReferences)) {
    lines.push(`    --${varName}: ${url};`);
  }

  if (lines.length === 0) return ":root {\n}";
  return `:root {\n${lines.join("\n")}\n}`;
}

function sortEntries(map: Map<string, string>): [string, string][] {
  return Array.from(map.entries()).sort(([a], [b]) => a.localeCompare(b));
}

function collect(node: UINode, rules: string[], seen: Set<string>): void {
  const hasStyle = Object.keys(node.style).length > 0;
  for (let i = 0; i < node.classes.length; i++) {
    const cls = node.classes[i];
    if (seen.has(cls)) continue;
    seen.add(cls);
    if (i === 0 && hasStyle) {
      rules.push(formatRule(`.${cls}`, node.style));
    }
  }
  if (node.kind === "element") {
    for (const child of node.children) collect(child, rules, seen);
  }
}

function formatRule(selector: string, style: UIStyle): string {
  const props = Object.entries(style);
  if (props.length === 0) return `${selector} {\n}`;
  const body = props.map(([k, v]) => `    ${k}: ${v};`).join("\n");
  return `${selector} {\n${body}\n}`;
}
