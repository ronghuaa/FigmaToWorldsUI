import {
  customColorVarName,
  imageUrl,
  imageVarName,
} from "../config/highrise";
import type { MappingContext, UIStyle } from "../generator/model";
import { rgbaToHex } from "../utils/color";
import { lookupKnownColor } from "./known-colors";
import { paintVariableId } from "./variables";

/**
 * Map a Figma Paint[] to CSS background-color / background-image styles.
 *
 * Strategy:
 *  - If the topmost visible paint is solid → background-color.
 *  - If the topmost visible paint is a linear/radial gradient → background-image.
 *  - Image fills emit a placeholder url; asset export wires up the real path in step 6.
 *  - Multi-fill stacks aren't supported (USS background-image doesn't layer cleanly); warn.
 */
export function applyFills(
  fills: readonly Paint[] | typeof figma.mixed,
  style: UIStyle,
  ctx: MappingContext,
): void {
  if (fills === figma.mixed) {
    ctx.warnings.push(`"${ctx.nodeName}" has mixed fills across ranges — using none.`);
    return;
  }
  const visible = fills.filter((p) => p.visible !== false);
  if (visible.length === 0) return;

  if (visible.length > 1) {
    ctx.warnings.push(
      `"${ctx.nodeName}" has ${visible.length} stacked fills — only the topmost is emitted.`,
    );
  }

  const top = visible[visible.length - 1];
  applyPaint(top, style, ctx);
}

function applyPaint(paint: Paint, style: UIStyle, ctx: MappingContext): void {
  switch (paint.type) {
    case "SOLID": {
      style["background-color"] = solidColorValue(paint, ctx);
      return;
    }
    case "GRADIENT_LINEAR": {
      style["background-image"] = linearGradient(paint, ctx);
      return;
    }
    case "GRADIENT_RADIAL": {
      style["background-image"] = radialGradient(paint, ctx);
      return;
    }
    case "GRADIENT_ANGULAR":
    case "GRADIENT_DIAMOND": {
      ctx.warnings.push(
        `"${ctx.nodeName}" uses an angular/diamond gradient (not supported in USS) — falling back to linear.`,
      );
      style["background-image"] = linearGradient(
        { ...paint, type: "GRADIENT_LINEAR" } as GradientPaint,
        ctx,
      );
      return;
    }
    case "IMAGE": {
      const stem = ctx.imageStem ?? slug(ctx.nodeName);
      style["background-image"] = registerImageVar(stem, ctx);
      if (paint.scaleMode === "FILL") style["background-size"] = "cover";
      else if (paint.scaleMode === "FIT") style["background-size"] = "contain";
      return;
    }
    case "VIDEO": {
      ctx.warnings.push(`"${ctx.nodeName}" has a video fill — not supported in USS.`);
      return;
    }
  }
}

/**
 * Render any color (rgb floats + alpha + optional bound-variable id) as a
 * var(...) reference. Resolution order:
 *   1. Figma variable binding (most reliable).
 *   2. Raw-hex match against the project palette.
 *   3. Auto-register the hex as a custom color in :root and emit a var.
 * Translucent colors skip step 2 — alpha-variants of a token aren't tokenized.
 */
export function colorValue(
  rgb: { r: number; g: number; b: number },
  alpha: number,
  variableId: string | undefined,
  ctx: MappingContext,
): string {
  const cssVar = variableId ? ctx.cssVarById?.get(variableId) : undefined;
  if (cssVar) return `var(${cssVar})`;

  const hex = rgbaToHex(rgb.r, rgb.g, rgb.b, alpha);
  if (alpha >= 0.999) {
    const token = lookupKnownColor(hex);
    if (token) {
      // Register the alias→canonical mapping so :root can emit the local alias.
      ctx.colorAliases.set(token.alias, token.canonical);
      return `var(--color-${token.alias})`;
    }
  }

  const varName = customColorVarName(hex);
  ctx.customColors.set(varName, hex);
  return `var(--${varName})`;
}

/** Register an image asset in the :root and return its var() reference. */
export function registerImageVar(stem: string, ctx: MappingContext): string {
  const varName = imageVarName(stem);
  ctx.imageReferences.set(varName, imageUrl(stem));
  return `var(--${varName})`;
}

/** Convenience wrapper for SolidPaint — extracts color, alpha, bound id. */
export function solidColorValue(paint: SolidPaint, ctx: MappingContext): string {
  return colorValue(paint.color, paint.opacity ?? 1, paintVariableId(paint), ctx);
}

function gradientAngleDeg(transform: Transform): number {
  const m00 = transform[0][0];
  const m10 = transform[1][0];
  const radians = Math.atan2(m10, m00);
  const cssDegrees = 90 - (radians * 180) / Math.PI;
  return ((cssDegrees % 360) + 360) % 360;
}

function linearGradient(paint: GradientPaint, ctx: MappingContext): string {
  const angle = gradientAngleDeg(paint.gradientTransform);
  const stops = paint.gradientStops.map((s) => stopToCss(s, ctx)).join(", ");
  return `linear-gradient(${formatAngle(angle)}, ${stops})`;
}

function radialGradient(paint: GradientPaint, ctx: MappingContext): string {
  const stops = paint.gradientStops.map((s) => stopToCss(s, ctx)).join(", ");
  return `radial-gradient(circle, ${stops})`;
}

function stopToCss(stop: ColorStop, ctx: MappingContext): string {
  const id = (stop as ColorStop & { boundVariables?: { color?: VariableAlias } })
    .boundVariables?.color?.id;
  const value = colorValue(stop.color, stop.color.a, id, ctx);
  const pct = Math.round(stop.position * 100);
  return `${value} ${pct}%`;
}

function formatAngle(deg: number): string {
  const r = Math.round(deg * 10) / 10;
  return `${r}deg`;
}

function slug(name: string): string {
  return name.replace(/[^a-zA-Z0-9]+/g, "_").replace(/^_+|_+$/g, "") || "image";
}
