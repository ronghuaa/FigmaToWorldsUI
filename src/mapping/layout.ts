import type { UIStyle } from "../generator/model";
import { px } from "../utils/units";

/**
 * A node has Auto Layout when its layoutMode is HORIZONTAL or VERTICAL.
 * Frames, components, and instances support layout; groups and shapes do not.
 */
export function isAutoLayout(node: SceneNode): node is SceneNode & BaseFrameMixin {
  return "layoutMode" in node && node.layoutMode !== "NONE";
}

/** Children of these container types must be absolute-positioned. */
export function isAbsoluteContainer(node: SceneNode): boolean {
  if (!("children" in node)) return false;
  if (node.type === "GROUP") return true;
  if ("layoutMode" in node && node.layoutMode === "NONE") return true;
  return false;
}

/** Apply container layout style (flex container properties) to its own rule. */
export function applyContainerStyle(
  node: SceneNode,
  style: UIStyle,
  isRoot: boolean,
): void {
  if (isAutoLayout(node)) {
    style["flex-direction"] = node.layoutMode === "HORIZONTAL" ? "row" : "column";
    applyPadding(node, style);
    style["justify-content"] = mapPrimaryAxis(node.primaryAxisAlignItems);
    style["align-items"] = mapCounterAxis(node.counterAxisAlignItems);
    if (node.layoutWrap === "WRAP") style["flex-wrap"] = "wrap";
  }

  // Always size the root explicitly so the screen has known dimensions.
  if (isRoot) {
    style["width"] = px(node.width);
    style["height"] = px(node.height);
  }
}

/**
 * Apply child-of-parent layout style. Driven by the parent's layout mode:
 *  - Auto Layout parent + AUTO child → flex sizing (flex-grow / align-self / explicit dims).
 *  - Otherwise → absolute positioning at the child's (x, y) with explicit size.
 */
export function applyChildStyle(
  node: SceneNode,
  parent: SceneNode,
  style: UIStyle,
): void {
  const isAbsoluteChild =
    "layoutPositioning" in node && node.layoutPositioning === "ABSOLUTE";

  if (isAutoLayout(parent) && !isAbsoluteChild) {
    applyAutoLayoutChildStyle(node, parent, style);
    return;
  }

  applyAbsoluteStyle(node, style);
}

function applyAutoLayoutChildStyle(
  node: SceneNode,
  parent: SceneNode & BaseFrameMixin,
  style: UIStyle,
): void {
  const isHorizontal = parent.layoutMode === "HORIZONTAL";

  const hSizing = "layoutSizingHorizontal" in node ? node.layoutSizingHorizontal : undefined;
  const vSizing = "layoutSizingVertical" in node ? node.layoutSizingVertical : undefined;

  // Main-axis = horizontal? then horizontal-sizing controls flex-grow vs fixed.
  applyAxisSizing(style, isHorizontal, hSizing, node.width, "width");
  applyAxisSizing(style, !isHorizontal, vSizing, node.height, "height");

  // layoutAlign overrides cross-axis alignment for this child specifically.
  if ("layoutAlign" in node) {
    const a = node.layoutAlign;
    if (a === "MIN") style["align-self"] = "flex-start";
    else if (a === "CENTER") style["align-self"] = "center";
    else if (a === "MAX") style["align-self"] = "flex-end";
    else if (a === "STRETCH") style["align-self"] = "stretch";
  }

  // layoutGrow takes precedence over FILL → explicit flex-grow.
  if ("layoutGrow" in node && node.layoutGrow > 0) {
    style["flex-grow"] = String(node.layoutGrow);
  }
}

function applyAxisSizing(
  style: UIStyle,
  isMainAxis: boolean,
  sizing: "FIXED" | "HUG" | "FILL" | undefined,
  size: number,
  prop: "width" | "height",
): void {
  if (sizing === "FIXED") {
    style[prop] = px(size);
    return;
  }
  if (sizing === "FILL") {
    if (isMainAxis) style["flex-grow"] = "1";
    else style["align-self"] = "stretch";
    return;
  }
  // HUG (or undefined for nodes without sizing modes) → leave dimension auto.
}

function applyAbsoluteStyle(node: SceneNode, style: UIStyle): void {
  style["position"] = "absolute";
  if ("x" in node) style["left"] = px(node.x);
  if ("y" in node) style["top"] = px(node.y);
  style["width"] = px(node.width);
  style["height"] = px(node.height);
}

function applyPadding(node: BaseFrameMixin, style: UIStyle): void {
  const { paddingTop, paddingRight, paddingBottom, paddingLeft } = node;
  // Collapse to shorthand when all four are equal.
  if (
    paddingTop === paddingRight &&
    paddingTop === paddingBottom &&
    paddingTop === paddingLeft
  ) {
    if (paddingTop) style["padding"] = px(paddingTop);
    return;
  }
  if (paddingTop) style["padding-top"] = px(paddingTop);
  if (paddingRight) style["padding-right"] = px(paddingRight);
  if (paddingBottom) style["padding-bottom"] = px(paddingBottom);
  if (paddingLeft) style["padding-left"] = px(paddingLeft);
}

function mapPrimaryAxis(value: BaseFrameMixin["primaryAxisAlignItems"]): string {
  switch (value) {
    case "MIN":
      return "flex-start";
    case "CENTER":
      return "center";
    case "MAX":
      return "flex-end";
    case "SPACE_BETWEEN":
      return "space-between";
    default:
      return "flex-start";
  }
}

function mapCounterAxis(value: BaseFrameMixin["counterAxisAlignItems"]): string {
  switch (value) {
    case "MIN":
      return "flex-start";
    case "CENTER":
      return "center";
    case "MAX":
      return "flex-end";
    case "BASELINE":
      return "flex-start"; // Unity USS has no baseline alignment; closest fallback.
    default:
      return "flex-start";
  }
}
