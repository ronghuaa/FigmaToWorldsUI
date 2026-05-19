// Intermediate representation. The traversal builds a UINode tree from
// SceneNodes; the UXML and USS emitters consume it. Style is a loose map
// for now — the visual passes will tighten the schema.

export type UIStyle = Record<string, string>;

export interface UINodeBase {
  /** Unique stable id, derived from the Figma node id. Used for class collision suffixing. */
  id: string;
  /** Original Figma layer name. */
  rawName: string;
  /** Sanitized name used as the UXML `name` attribute. */
  name: string;
  /** CSS class names (without the leading dot). */
  classes: string[];
  /** USS rule body for this node, keyed by property. */
  style: UIStyle;
}

export interface UIElement extends UINodeBase {
  kind: "element";
  children: UINode[];
  /**
   * Optional `name=` attribute on the emitted &lt;VisualElement&gt;. Defaults to omitted.
   * Used by design-system patterns (close button, click_off overlay) that need
   * a stable id for game code to wire up.
   */
  nameAttr?: string;
}

export interface UILabel extends UINodeBase {
  kind: "label";
  text: string;
  /**
   * snake_case key used in .hrstrings and the UXML `key=` attribute. Derived
   * from the label's original unique class at traversal time and preserved
   * through dedup so multiple labels can share one CSS class but still point
   * to distinct &lt;string&gt; entries.
   */
  key: string;
}

export type UINode = UIElement | UILabel;

/** Per-node context passed to the mapping modules. */
export interface MappingContext {
  /** Shared warnings sink for the whole traversal. */
  warnings: string[];
  /** Original Figma layer name for the node currently being mapped — used in warning text. */
  nodeName: string;
  /**
   * Unique font references encountered during traversal.
   * Key   = CSS var name without the leading "--" (e.g. "font-muesou-900").
   * Value = file stem under Assets/UI/Fonts (e.g. "Muesou-Black").
   * The :root block in the emitted USS gets one line per entry.
   */
  fontReferences: Map<string, string>;
  /**
   * Image url() references encountered during traversal.
   * Key   = CSS var name without the leading "--" (e.g. "image-search-icon").
   * Value = the full url(...) string ready to drop into a USS declaration.
   * The :root block gets one line per entry.
   */
  imageReferences: Map<string, string>;
  /**
   * Raw color literals that didn't resolve to a Figma variable or palette token.
   * Key   = CSS var name without the leading "--" (e.g. "color-1a2b3c").
   * Value = the hex literal (e.g. "#1a2b3c" or "#1a2b3c80").
   */
  customColors: Map<string, string>;
  /**
   * Highrise palette tokens that matched a raw hex during traversal.
   * Key   = local alias (e.g. "accent-primary") — emitted in styles as `var(--color-<alias>)`.
   * Value = canonical token name (e.g. "accents-primary") — referenced via `var(--color-<canonical>)`.
   * Each entry becomes a one-line alias declaration in :root.
   */
  colorAliases: Map<string, string>;
  /**
   * If this node will be rasterized to a PNG (image fill or vector), the path
   * the USS should reference. Mappers use this instead of a placeholder.
   */
  imageStem?: string;
  /**
   * Resolved Figma color variable id → CSS var name (e.g. "--color-catfish").
   * Mappers consult this to emit var(...) instead of hex when a paint is bound.
   */
  cssVarById?: Map<string, string>;
}

/**
 * A node that needs to be exported as a PNG. Either the topmost fill is
 * an image (export the source image) or the node itself is a vector shape
 * (rasterize the node visually).
 */
export type AssetRequest =
  | {
      kind: "image";
      stem: string;
      imageHash: string;
      sourceName: string;
      className: string;
    }
  | {
      kind: "vector";
      stem: string;
      node: SceneNode;
      sourceName: string;
      className: string;
    };

export interface TraversalResult {
  root: UINode;
  warnings: string[];
  /** CSS var name → file stem, used by emitUss to populate :root. */
  fontReferences: Map<string, string>;
  /** CSS var name → url() string, used by emitUss to populate :root. */
  imageReferences: Map<string, string>;
  /** CSS var name → hex literal, used by emitUss to populate :root. */
  customColors: Map<string, string>;
  /** Palette alias → canonical, used by emitUss to populate :root. */
  colorAliases: Map<string, string>;
  /** Sorted list of file stems, suitable for README enumeration. */
  requiredFonts: string[];
  assetRequests: AssetRequest[];
  /** Pre-built USS rule blocks contributed by design-system patterns. */
  designSystemBlocks: string[];
}
