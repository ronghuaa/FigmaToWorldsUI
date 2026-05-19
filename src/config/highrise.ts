// Single source of truth for everything Highrise-specific in the emitted
// output. Anything here would need to change to retarget the plugin to a
// different Unity UI framework or game project.

import type { UIStyle } from "../generator/model";

// ─── UXML header ───────────────────────────────────────────────────────────

export const UXML_HEADER = `<?xml version="1.0" encoding="utf-8"?>
<UXML
    xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
    xmlns="UnityEngine.UIElements"
    xmlns:hr="Highrise.UI"
    xmlns:editor="UnityEditor.UIElements"
    xsi:noNamespaceSchemaLocation="../../../UIElementsSchema/UIElements.xsd"
>`;

/** Tag name of the outermost element each UXML file wraps its content in. */
export const WRAPPER_ELEMENT = "hr:UILuaView";

/** Value of the `picking-mode` attribute on the wrapper element. */
export const WRAPPER_PICKING_MODE = "Ignore";

// ─── Wrapper shell ─────────────────────────────────────────────────────────

/** USS rule body applied to the wrapper class. Fills the screen and stacks
 *  content top-to-bottom, centered horizontally. */
export const WRAPPER_STYLE: UIStyle = {
  position: "absolute",
  "flex-direction": "column",
  "align-items": "center",
  width: "100%",
  height: "100%",
};

// ─── Panel convention ───────────────────────────────────────────────────────

/** True when a wrapper class identifies a Panel screen — `panel` itself or
 *  any `*-panel`. Panel screens get the click-off overlay treatment. */
export function isPanelClass(wrapperClass: string): boolean {
  return wrapperClass === "panel" || wrapperClass.endsWith("-panel");
}

/** UXML `name=` attribute on the click-off overlay element. */
export const CLICK_OFF_NAME = "click_off";

/** USS rule for the click-off overlay (#click_off). */
export const CLICK_OFF_RULE = `#${CLICK_OFF_NAME} {
    position: absolute;
    width: 200%;
    height: 200%;
    translate: 0 -25%;
    background-color: rgba(0, 0, 0, 0.25);
}`;

// ─── Corner-button pattern ─────────────────────────────────────────────────

/** UXML `name=` attribute on the substituted corner-button element. */
export const CLOSE_BUTTON_NAME_ATTR = "_closeButton";

/** Pre-built USS rules for the corner-button design system. Appended to the
 *  end of any USS file that contains at least one corner button. */
export const CORNER_BUTTON_USS = `.corner-button {
    position: absolute;
    width: 35px;
    height: 35px;
    margin: 4px;
    background-color: var(--color-catfish);
    border-radius: 12px;
    align-items: center;
    justify-content: center;
}

.corner-button-left {
    left: 8px;
    top: 8px;
}

.corner-button-right {
    right: 8px;
    top: 8px;
}

.corner-button-icon {
    width: 24px;
    height: 24px;
    background-color: var(--color-catfish);
    border-radius: 12px;
    align-items: center;
    justify-content: center;
}

.close-icon {
    background-image: var(--image-close);
    -unity-background-scale-mode: scale-to-fit;
    -unity-background-image-tint-color: var(--color-bonito);
}`;

// ─── Asset paths ───────────────────────────────────────────────────────────

/** Unity project path where exported PNGs land. */
export const ASSETS_IMAGES_ROOT = "project://database/Assets/UI/Images";

/** Unity project path where referenced FontAssets are expected to live. */
export const ASSETS_FONTS_ROOT = "project://database/Assets/UI/Fonts";

/** Build a `url(...)` for an exported image at the standard Unity path. */
export function imageUrl(stem: string): string {
  return `url("${ASSETS_IMAGES_ROOT}/${stem}.png")`;
}

/** Build a `url(...)` for a font definition at the standard Unity path. */
export function fontDefinitionUrl(stem: string): string {
  return `url("${ASSETS_FONTS_ROOT}/${stem}.asset")`;
}

/** CSS variable name (without leading "--") for a Figma-exported image asset. */
export function imageVarName(stem: string): string {
  return `image-${stem
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")}`;
}

/** CSS variable name (without leading "--") for an un-tokenized raw color. */
export function customColorVarName(hex: string): string {
  return `color-${hex.replace(/^#/, "")}`;
}

// ─── Defaults ──────────────────────────────────────────────────────────────

/** Color emitted on text styles that can't be resolved from the Figma fills
 *  (no fills, non-solid paint, etc.). Every text style is guaranteed a color. */
export const DEFAULT_TEXT_COLOR = "var(--color-whitefish)";

// ─── Font system ───────────────────────────────────────────────────────────

/**
 * Highrise's UI uses one family (Museo) at exactly two weights (Bold = 700,
 * Black = 900). All Figma fonts get bucketed into one of these two regardless
 * of what the designer picked: weights ≥ 800 round to 900, the rest to 700.
 *
 * Returns the CSS var name (without `--`) and the FontAsset file stem.
 */
export function fontBucket(weight: number): {
  varName: string;
  fileStem: string;
} {
  const bucket = weight >= 800 ? 900 : 700;
  return {
    varName: `font-museo-${bucket}`,
    fileStem: bucket === 900 ? "Museo-Black" : "Museo-Bold",
  };
}

// ─── Responsive variants ───────────────────────────────────────────────────

/** USS landscape-orientation override for the root container. Emitted for
 *  Panel- and Toast-rooted screens — width/height get pinned so the floating
 *  modal stays a fixed size in landscape. */
export function landscapeOverrideRule(containerClass: string): string {
  return `.landscape .${containerClass} {
    width: 500px;
    max-height: 600px;
}`;
}
