import { DEFAULT_TEXT_COLOR, fontBucket } from "../config/highrise";
import type { MappingContext, UIStyle } from "../generator/model";
import { px } from "../utils/units";
import { solidColorValue } from "./fills";

/**
 * Map a Figma TextNode to USS typography properties and return the rendered
 * text (with textCase applied). Caller writes the returned string into the
 * Label's `text` attribute.
 */
export function applyTypography(
  node: TextNode,
  style: UIStyle,
  ctx: MappingContext,
): string {
  applyTextColor(node, style, ctx);
  applyFontSize(node, style, ctx);
  applyFontFace(node, style, ctx);
  applyTextAlign(node, style, ctx);
  applyLetterSpacing(node, style, ctx);
  applyParagraphSpacing(node, style);
  applyOverflow(node, style);
  warnUnsupported(node, ctx);
  return applyTextCase(node, ctx);
}

function applyTextColor(node: TextNode, style: UIStyle, ctx: MappingContext): void {
  const paint = resolveTextPaint(node);
  if (paint?.type === "SOLID") {
    style["color"] = solidColorValue(paint, ctx);
    return;
  }
  if (paint) {
    ctx.warnings.push(
      `"${ctx.nodeName}" text fill is ${paint.type} — falling back to default text color.`,
    );
  }
  // Every text style is guaranteed a color, even when the source is missing
  // or unsupported. Register the alias so :root declares whatever var the
  // default points at.
  ctx.colorAliases.set("whitefish", "fishbase-whitefish");
  style["color"] = DEFAULT_TEXT_COLOR;
}

/** Pick the paint that colors the rendered text. Falls back to the first
 *  character's fill when the node has mixed colors across ranges. */
function resolveTextPaint(node: TextNode): Paint | undefined {
  let fills = node.fills;
  if (fills === figma.mixed) {
    fills = node.getRangeFills(0, 1);
    if (fills === figma.mixed) return undefined;
  }
  if (!Array.isArray(fills) || fills.length === 0) return undefined;
  const visible = fills.filter((p) => p.visible !== false);
  return visible[visible.length - 1];
}

function applyFontSize(node: TextNode, style: UIStyle, ctx: MappingContext): void {
  const size = node.fontSize;
  if (size === figma.mixed) {
    ctx.warnings.push(`"${ctx.nodeName}" has mixed font sizes — using default.`);
    return;
  }
  style["font-size"] = px(size);
}

function applyFontFace(node: TextNode, style: UIStyle, ctx: MappingContext): void {
  const fontName = node.fontName;
  if (fontName === figma.mixed) {
    ctx.warnings.push(`"${ctx.nodeName}" has mixed fonts — using default.`);
    return;
  }

  // Every Figma font gets bucketed into Museo 700 or 900 — the only two font
  // assets the Highrise UI ships. The original family is irrelevant.
  const weight = parseFontWeight(fontName.style.toLowerCase());
  const { varName, fileStem } = fontBucket(weight);
  ctx.fontReferences.set(varName, fileStem);

  // Reference the :root variable instead of inlining the url(). The variable
  // itself is declared once in the :root block emitted by uss.ts.
  style["-unity-font-definition"] = `var(--${varName})`;

  const usFontStyle = mapFontStyle(fontName.style);
  if (usFontStyle !== "normal") {
    style["-unity-font-style"] = usFontStyle;
  }
}

function applyTextAlign(node: TextNode, style: UIStyle, ctx: MappingContext): void {
  const h = node.textAlignHorizontal;
  const v = node.textAlignVertical;

  if (h === "JUSTIFIED") {
    ctx.warnings.push(
      `"${ctx.nodeName}" uses JUSTIFIED text alignment — falling back to left.`,
    );
  }

  const horizontal = h === "CENTER" ? "center" : h === "RIGHT" ? "right" : "left";
  const vertical = v === "CENTER" ? "middle" : v === "BOTTOM" ? "lower" : "upper";

  if (!(horizontal === "left" && vertical === "upper")) {
    style["-unity-text-align"] = `${vertical}-${horizontal}`;
  }
}

function applyLetterSpacing(node: TextNode, style: UIStyle, ctx: MappingContext): void {
  const ls = node.letterSpacing;
  if (ls === figma.mixed) {
    ctx.warnings.push(`"${ctx.nodeName}" has mixed letter spacing — using default.`);
    return;
  }
  if (ls.value === 0) return;

  const fontSize = node.fontSize;
  if (ls.unit === "PIXELS") {
    style["letter-spacing"] = px(ls.value);
  } else if (ls.unit === "PERCENT" && typeof fontSize === "number") {
    style["letter-spacing"] = px((ls.value / 100) * fontSize);
  }
}

function applyParagraphSpacing(node: TextNode, style: UIStyle): void {
  const ps = node.paragraphSpacing;
  if (typeof ps === "number" && ps > 0) {
    style["-unity-paragraph-spacing"] = px(ps);
  }
}

function applyOverflow(node: TextNode, style: UIStyle): void {
  switch (node.textAutoResize) {
    case "NONE":
      style["white-space"] = "normal";
      break;
    case "HEIGHT":
      style["white-space"] = "normal";
      break;
    case "WIDTH_AND_HEIGHT":
      style["white-space"] = "nowrap";
      break;
    case "TRUNCATE":
      style["white-space"] = "nowrap";
      style["overflow"] = "hidden";
      style["text-overflow"] = "ellipsis";
      break;
  }
}

function warnUnsupported(node: TextNode, ctx: MappingContext): void {
  const lh = node.lineHeight;
  if (lh !== figma.mixed && lh.unit !== "AUTO") {
    ctx.warnings.push(
      `"${ctx.nodeName}" sets line-height — Unity 6 USS has no line-height property; manual fix-up needed.`,
    );
  }

  if (node.textDecoration === "UNDERLINE" || node.textDecoration === "STRIKETHROUGH") {
    ctx.warnings.push(
      `"${ctx.nodeName}" uses ${node.textDecoration.toLowerCase()} — USS has no text-decoration; use TextMeshPro rich-text tags inline if needed.`,
    );
  }

  if (node.textCase === "SMALL_CAPS" || node.textCase === "SMALL_CAPS_FORCED") {
    ctx.warnings.push(`"${ctx.nodeName}" uses small caps — not supported; rendering as original case.`);
  }
}

function applyTextCase(node: TextNode, ctx: MappingContext): string {
  const text = typeof node.characters === "string" ? node.characters : "";
  switch (node.textCase) {
    case "UPPER":
      return text.toUpperCase();
    case "LOWER":
      return text.toLowerCase();
    case "TITLE":
      return text.replace(/\w\S*/g, (w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase());
    default:
      return text;
  }
  void ctx;
}

/** Reduce a Figma font style label to its closest 100..900 weight. */
function parseFontWeight(lowerLabel: string): number {
  // Order matters: more specific labels first to avoid "extralight"→"light" misfires.
  if (lowerLabel.includes("extralight") || lowerLabel.includes("ultralight")) return 200;
  if (lowerLabel.includes("extrabold") || lowerLabel.includes("ultrabold")) return 800;
  if (lowerLabel.includes("semibold") || lowerLabel.includes("demibold")) return 600;
  if (lowerLabel.includes("hairline") || lowerLabel.includes("thin")) return 100;
  if (lowerLabel.includes("light")) return 300;
  if (lowerLabel.includes("medium")) return 500;
  if (lowerLabel.includes("black") || lowerLabel.includes("heavy")) return 900;
  if (lowerLabel.includes("bold")) return 700;
  return 400;
}

function mapFontStyle(label: string): "normal" | "italic" | "bold" | "bold-and-italic" {
  const l = label.toLowerCase();
  const italic = l.includes("italic") || l.includes("oblique");
  const bold = l.includes("bold") || l.includes("black") || l.includes("heavy");
  if (bold && italic) return "bold-and-italic";
  if (bold) return "bold";
  if (italic) return "italic";
  return "normal";
}
