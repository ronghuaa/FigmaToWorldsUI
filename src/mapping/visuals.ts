import type { MappingContext, UIStyle } from "../generator/model";
import { px } from "../utils/units";
import { applyFills, colorValue, solidColorValue } from "./fills";

export function applyVisualStyle(
  node: SceneNode,
  style: UIStyle,
  ctx: MappingContext,
): void {
  // Text nodes use `fills` for text color, not background — typography.ts handles those.
  if (node.type !== "TEXT") {
    applyNodeFills(node, style, ctx);
  }
  applyNodeStrokes(node, style, ctx);
  applyCornerRadius(node, style);
  applyOpacity(node, style);
  applyEffects(node, style, ctx);
  applyRotation(node, ctx);
}

function applyNodeFills(node: SceneNode, style: UIStyle, ctx: MappingContext): void {
  if (!("fills" in node)) return;
  const fills = node.fills as readonly Paint[] | typeof figma.mixed;
  applyFills(fills, style, ctx);
}

function applyNodeStrokes(node: SceneNode, style: UIStyle, ctx: MappingContext): void {
  if (!("strokes" in node)) return;
  const strokes = node.strokes;
  if (!Array.isArray(strokes) || strokes.length === 0) return;

  const top = strokes.find((s) => s.visible !== false);
  if (!top) return;

  if (top.type !== "SOLID") {
    ctx.warnings.push(
      `"${ctx.nodeName}" uses a non-solid stroke (${top.type}) — not supported in USS.`,
    );
    return;
  }

  // Text strokes use Unity's glyph outline properties, not box border properties.
  // Box borders on a Label would draw a rectangle around the label, not the text itself.
  if (node.type === "TEXT") {
    style["-unity-text-outline-color"] = solidColorValue(top, ctx);
    const width = readNumber(node, "strokeWeight");
    if (width !== undefined && width > 0) {
      style["-unity-text-outline-width"] = px(width);
    }
    return;
  }

  style["border-color"] = solidColorValue(top, ctx);

  applyStrokeWidth(node, style);

  if ("strokeAlign" in node && node.strokeAlign !== "INSIDE") {
    ctx.warnings.push(
      `"${ctx.nodeName}" stroke align is ${node.strokeAlign} — USS borders draw inside the box, layout may shift.`,
    );
  }
}

function applyStrokeWidth(node: SceneNode, style: UIStyle): void {
  const top = readNumber(node, "strokeTopWeight");
  const right = readNumber(node, "strokeRightWeight");
  const bottom = readNumber(node, "strokeBottomWeight");
  const left = readNumber(node, "strokeLeftWeight");

  if (
    top !== undefined &&
    right !== undefined &&
    bottom !== undefined &&
    left !== undefined
  ) {
    if (top === right && top === bottom && top === left) {
      if (top > 0) style["border-width"] = px(top);
      return;
    }
    if (top > 0) style["border-top-width"] = px(top);
    if (right > 0) style["border-right-width"] = px(right);
    if (bottom > 0) style["border-bottom-width"] = px(bottom);
    if (left > 0) style["border-left-width"] = px(left);
    return;
  }

  const uniform = readNumber(node, "strokeWeight");
  if (uniform !== undefined && uniform > 0) {
    style["border-width"] = px(uniform);
  }
}

function applyCornerRadius(node: SceneNode, style: UIStyle): void {
  if (!("cornerRadius" in node)) return;
  const radius = node.cornerRadius;

  if (typeof radius === "number") {
    if (radius > 0) style["border-radius"] = px(radius);
    return;
  }

  const tl = readNumber(node, "topLeftRadius") ?? 0;
  const tr = readNumber(node, "topRightRadius") ?? 0;
  const br = readNumber(node, "bottomRightRadius") ?? 0;
  const bl = readNumber(node, "bottomLeftRadius") ?? 0;
  if (tl === 0 && tr === 0 && br === 0 && bl === 0) return;

  if (tl > 0) style["border-top-left-radius"] = px(tl);
  if (tr > 0) style["border-top-right-radius"] = px(tr);
  if (br > 0) style["border-bottom-right-radius"] = px(br);
  if (bl > 0) style["border-bottom-left-radius"] = px(bl);
}

function applyOpacity(node: SceneNode, style: UIStyle): void {
  if (!("opacity" in node)) return;
  const o = node.opacity;
  if (o < 1) style["opacity"] = String(Math.round(o * 100) / 100);
}

function applyEffects(node: SceneNode, style: UIStyle, ctx: MappingContext): void {
  if (!("effects" in node)) return;
  const effects = node.effects;
  if (!Array.isArray(effects) || effects.length === 0) return;

  for (const effect of effects) {
    if (effect.visible === false) continue;

    if (effect.type === "DROP_SHADOW") {
      if (node.type === "TEXT") {
        const { offset, radius, color } = effect;
        const id = (effect as DropShadowEffect & { boundVariables?: { color?: VariableAlias } })
          .boundVariables?.color?.id;
        const c = colorValue(color, color.a, id, ctx);
        style["text-shadow"] = `${px(offset.x)} ${px(offset.y)} ${px(radius)} ${c}`;
      } else {
        ctx.warnings.push(
          `"${ctx.nodeName}" has a drop shadow on a non-text node — Unity 6 USS has no box-shadow; consider a 9-slice background.`,
        );
      }
    } else if (effect.type === "INNER_SHADOW") {
      ctx.warnings.push(
        `"${ctx.nodeName}" has an inner shadow — not supported in USS.`,
      );
    } else if (effect.type === "LAYER_BLUR" || effect.type === "BACKGROUND_BLUR") {
      ctx.warnings.push(`"${ctx.nodeName}" uses blur — not supported in USS.`);
    }
  }
}

function applyRotation(node: SceneNode, ctx: MappingContext): void {
  if (!("rotation" in node)) return;
  if (Math.abs(node.rotation) < 0.01) return;
  ctx.warnings.push(
    `"${ctx.nodeName}" is rotated ${Math.round(node.rotation)}°. Figma stores the rotated bounding box; CSS rotate uses the original. Manual fix-up may be needed.`,
  );
}

function readNumber(node: SceneNode, key: string): number | undefined {
  const v = (node as unknown as Record<string, unknown>)[key];
  if (typeof v === "number") return v;
  return undefined;
}
