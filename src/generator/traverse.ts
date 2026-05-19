import {
  applyChildStyle,
  applyContainerStyle,
  isAbsoluteContainer,
  isAutoLayout,
} from "../mapping/layout";
import { registerImageVar } from "../mapping/fills";
import { applyTypography } from "../mapping/typography";
import { applyVisualStyle } from "../mapping/visuals";
import { fileSafe, kebab, snake } from "../utils/naming";
import type {
  AssetRequest,
  MappingContext,
  TraversalResult,
  UIElement,
  UILabel,
  UINode,
  UINodeBase,
  UIStyle,
} from "./model";
import {
  applyDesignSystemPatterns,
  deduplicateByLayerName,
  filterOrphanedAssets,
  flattenPaddingContainers,
  renameRootPanelToContainer,
} from "./transforms";

interface Ctx {
  classCounts: Map<string, number>;
  stemCounts: Map<string, number>;
  warnings: string[];
  /** varName → fileStem, populated by typography mapping. */
  fontReferences: Map<string, string>;
  /** varName → url(...) string, populated by image fills and vector flattens. */
  imageReferences: Map<string, string>;
  /** varName → hex literal, populated by raw-color fallbacks in colorValue. */
  customColors: Map<string, string>;
  /** Palette alias → canonical, populated when a paint hex matches a known token. */
  colorAliases: Map<string, string>;
  assets: AssetRequest[];
  cssVarById: Map<string, string>;
  /** snake_case of the selected (highest) container's Figma name. Prefixed
   *  onto every label key so .hrstrings entries are namespaced by screen. */
  rootSnake: string;
}

export interface TraverseOptions {
  /** Resolved color-variable id → CSS var name. Pre-fetched async by the caller. */
  cssVarById?: Map<string, string>;
}

const VECTOR_TYPES = new Set<NodeType>([
  "VECTOR",
  "BOOLEAN_OPERATION",
  "STAR",
  "POLYGON",
  "LINE",
]);

export function traverse(root: SceneNode, options: TraverseOptions = {}): TraversalResult {
  const ctx: Ctx = {
    classCounts: new Map(),
    stemCounts: new Map(),
    warnings: [],
    fontReferences: new Map(),
    imageReferences: new Map(),
    customColors: new Map(),
    colorAliases: new Map(),
    assets: [],
    cssVarById: options.cssVarById ?? new Map(),
    rootSnake: snake(root.name),
  };
  const raw = convert(root, null, ctx);
  const flattened = flattenPaddingContainers(raw);
  const { root: deduped, assetRequests: dedupedAssets } = deduplicateByLayerName(
    flattened,
    ctx.assets,
  );
  const renamed = renameRootPanelToContainer(deduped);
  const { root: node, designSystemBlocks } = applyDesignSystemPatterns(
    renamed,
    ctx.colorAliases,
    ctx.imageReferences,
  );
  const assetRequests = filterOrphanedAssets(node, dedupedAssets);

  const fileStems = Array.from(new Set(ctx.fontReferences.values())).sort();
  if (fileStems.length > 0) {
    ctx.warnings.unshift(
      `Required FontAssets (import to Assets/UI/Fonts/): ${fileStems.join(", ")}.asset`,
    );
  }

  return {
    root: node,
    warnings: ctx.warnings,
    fontReferences: ctx.fontReferences,
    imageReferences: ctx.imageReferences,
    customColors: ctx.customColors,
    colorAliases: ctx.colorAliases,
    requiredFonts: fileStems,
    assetRequests,
    designSystemBlocks,
  };
}

function convert(node: SceneNode, parent: SceneNode | null, ctx: Ctx): UINode {
  if (node.type === "TEXT") return convertText(node, parent, ctx);
  return convertElement(node, parent, ctx);
}

function convertElement(node: SceneNode, parent: SceneNode | null, ctx: Ctx): UIElement {
  const base = baseFields(node, ctx);
  const isRoot = parent === null;
  const assetKind = detectAssetKind(node);
  let imageStem: string | undefined;

  if (assetKind === "image") {
    const hash = topImageHash(node);
    if (hash) {
      imageStem = uniqueStem(base.rawName, ctx);
      ctx.assets.push({
        kind: "image",
        stem: imageStem,
        imageHash: hash,
        sourceName: base.rawName,
        className: base.name,
      });
    }
  } else if (assetKind === "vector") {
    imageStem = uniqueStem(base.rawName, ctx);
    ctx.assets.push({
      kind: "vector",
      stem: imageStem,
      node,
      sourceName: base.rawName,
      className: base.name,
    });
  }

  const mapCtx = mapContext(base.rawName, ctx, imageStem);

  applyContainerStyle(node, base.style, isRoot);
  if (parent) applyChildStyle(node, parent, base.style);
  applyVisualStyle(node, base.style, mapCtx);

  if (assetKind === "vector") {
    // Vectors are rasterized — emit as a leaf VisualElement with the PNG as background.
    base.style["background-image"] = registerImageVar(imageStem as string, mapCtx);
    base.style["background-size"] = "contain";
    return { kind: "element", ...base, children: [] };
  }

  const children: UINode[] = [];
  if ("children" in node) {
    for (const child of node.children) {
      if ("visible" in child && child.visible === false) continue;
      if (child.type === "TEXT" && isEmptyText(child)) continue;
      children.push(convert(child, node, ctx));
    }
  }

  if (
    !isRoot &&
    "children" in node &&
    node.children.length > 0 &&
    isAbsoluteContainer(node) &&
    !isAutoLayout(node)
  ) {
    ctx.warnings.push(
      `"${node.name}" has no Auto Layout — its children use absolute positioning and won't reflow.`,
    );
  }

  return { kind: "element", ...base, children };
}

function convertText(node: TextNode, parent: SceneNode | null, ctx: Ctx): UILabel {
  const base = baseFields(node, ctx);
  const mapCtx = mapContext(base.rawName, ctx);

  // Every label gets a margin/padding reset emitted before its other styles.
  // Subsequent passes (typography, padding-wrapper migration) add new keys
  // at the end of the insertion order, so any designer-set padding-top or
  // margin-* lands after the reset and overrides it via the CSS cascade.
  base.style["margin"] = "0px";
  base.style["padding"] = "0px";

  if (parent) applyChildStyle(node, parent, base.style);
  applyVisualStyle(node, base.style, mapCtx);
  const text = applyTypography(node, base.style, mapCtx);

  // Lock in the hrstring key from the label's unique pre-dedup class, prefixed
  // by the root container's snake name so every screen's strings live in their
  // own namespace. After dedup may rename the CSS class, the key stays
  // distinct so each label still gets its own <string name="..."> entry.
  return {
    kind: "label",
    ...base,
    text,
    key: `${ctx.rootSnake}_${snake(base.name)}`,
  };
}

function isEmptyText(node: TextNode): boolean {
  return typeof node.characters !== "string" || node.characters.trim().length === 0;
}

function detectAssetKind(node: SceneNode): "image" | "vector" | null {
  if (VECTOR_TYPES.has(node.type)) return "vector";

  // Convention: a container whose layer name ends with "Image" is treated as
  // a single rasterized graphic. Designers use this to wrap compound art
  // (icons made of multiple vectors) so the plugin should flatten the whole
  // subtree into one VisualElement and export it as a PNG.
  if (
    "children" in node &&
    node.children.length > 0 &&
    /image$/i.test(node.name.trim())
  ) {
    return "vector";
  }

  if ("fills" in node) {
    const fills = node.fills;
    if (fills !== figma.mixed && Array.isArray(fills)) {
      const visible = fills.filter((p) => p.visible !== false);
      const top = visible[visible.length - 1];
      if (top?.type === "IMAGE") return "image";
    }
  }
  return null;
}

function topImageHash(node: SceneNode): string | null {
  if (!("fills" in node)) return null;
  const fills = node.fills;
  if (fills === figma.mixed || !Array.isArray(fills)) return null;
  const visible = fills.filter((p) => p.visible !== false);
  const top = visible[visible.length - 1];
  if (top?.type !== "IMAGE") return null;
  return top.imageHash ?? null;
}

function baseFields(node: SceneNode, ctx: Ctx): UINodeBase {
  const rawName = node.name || node.type.toLowerCase();
  const baseClass = kebab(rawName);
  const className = uniqueClass(baseClass, ctx);
  const style: UIStyle = {};
  return {
    id: node.id,
    rawName,
    name: className,
    classes: [className],
    style,
  };
}

function uniqueClass(base: string, ctx: Ctx): string {
  const count = ctx.classCounts.get(base) ?? 0;
  ctx.classCounts.set(base, count + 1);
  return count === 0 ? base : `${base}-${count + 1}`;
}

function uniqueStem(rawName: string, ctx: Ctx): string {
  const base = fileSafe(rawName);
  const count = ctx.stemCounts.get(base) ?? 0;
  ctx.stemCounts.set(base, count + 1);
  return count === 0 ? base : `${base}_${count + 1}`;
}

function mapContext(nodeName: string, ctx: Ctx, imageStem?: string): MappingContext {
  return {
    warnings: ctx.warnings,
    nodeName,
    fontReferences: ctx.fontReferences,
    imageReferences: ctx.imageReferences,
    customColors: ctx.customColors,
    colorAliases: ctx.colorAliases,
    imageStem,
    cssVarById: ctx.cssVarById,
  };
}
