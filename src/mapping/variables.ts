// Resolve Figma color variables → USS custom properties.
//
// When a designer binds a fill/stroke/gradient-stop/shadow color to a Figma
// variable, the plugin emits `var(--color-<leaf>)` instead of a raw hex. The
// leaf name is the last "/"-separated segment of the variable name, slugified.
//
//   Figma variable "catfish"            → var(--color-catfish)
//   Figma variable "fishbase/catfish"   → var(--color-catfish)
//   Figma variable "Brand / Fish / Tuna"→ var(--color-tuna)

type WithBoundColor = { boundVariables?: { color?: { id: string } } };

/** Walk a tree and collect every variable id bound to a color (paint or effect). */
export function collectColorVariableIds(root: SceneNode): string[] {
  const ids = new Set<string>();
  collect(root, ids);
  return Array.from(ids);
}

function collect(node: SceneNode, ids: Set<string>): void {
  collectFromPaints(readPaints(node, "fills"), ids);
  collectFromPaints(readPaints(node, "strokes"), ids);
  collectFromEffects(readEffects(node), ids);

  if ("children" in node) {
    for (const child of node.children) collect(child, ids);
  }
}

function readPaints(node: SceneNode, key: "fills" | "strokes"): readonly Paint[] | null {
  if (!(key in node)) return null;
  const value = (node as unknown as Record<string, unknown>)[key];
  if (value === figma.mixed || !Array.isArray(value)) return null;
  return value as readonly Paint[];
}

function readEffects(node: SceneNode): readonly Effect[] | null {
  if (!("effects" in node)) return null;
  const value = node.effects;
  if (!Array.isArray(value)) return null;
  return value;
}

function collectFromPaints(paints: readonly Paint[] | null, ids: Set<string>): void {
  if (!paints) return;
  for (const p of paints) {
    addId(ids, (p as WithBoundColor).boundVariables?.color?.id);
    if (
      p.type === "GRADIENT_LINEAR" ||
      p.type === "GRADIENT_RADIAL" ||
      p.type === "GRADIENT_ANGULAR" ||
      p.type === "GRADIENT_DIAMOND"
    ) {
      for (const stop of p.gradientStops) {
        addId(ids, (stop as WithBoundColor).boundVariables?.color?.id);
      }
    }
  }
}

function collectFromEffects(effects: readonly Effect[] | null, ids: Set<string>): void {
  if (!effects) return;
  for (const e of effects) {
    if (e.type === "DROP_SHADOW" || e.type === "INNER_SHADOW") {
      addId(ids, (e as WithBoundColor).boundVariables?.color?.id);
    }
  }
}

function addId(ids: Set<string>, id: string | undefined): void {
  if (id) ids.add(id);
}

/** Resolve all collected ids in parallel and return id → "--color-leaf". */
export async function resolveVariableNames(
  ids: string[],
): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  if (ids.length === 0) return out;

  const variables = await Promise.all(
    ids.map((id) => figma.variables.getVariableByIdAsync(id)),
  );
  for (let i = 0; i < ids.length; i++) {
    const v = variables[i];
    if (v) out.set(ids[i], cssVarFromName(v.name));
  }
  return out;
}

/**
 * "fishbase/catfish" → "--color-catfish". Take the leaf segment, slugify, then
 * strip leading numeric-only segments — design-system variables often carry an
 * ordering prefix like "07-5-eelfish" that we don't want in the CSS var name.
 *   "07-5-eelfish"        → "--color-eelfish"
 *   "colors/07-5-eelfish" → "--color-eelfish"
 *   "dark-blue"           → "--color-dark-blue"   (no leading numeric, kept whole)
 *   "accent-100"          → "--color-accent-100"  (trailing numeric, kept)
 */
export function cssVarFromName(figmaName: string): string {
  const leaf = figmaName.split("/").pop() ?? figmaName;
  const slug = leaf
    .trim()
    .replace(/([a-z0-9])([A-Z])/g, "$1-$2")
    .replace(/[^a-zA-Z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .toLowerCase();

  const parts = slug.split("-").filter(Boolean);
  while (parts.length > 1 && /^\d+$/.test(parts[0])) {
    parts.shift();
  }
  const name = parts.join("-") || "unnamed";
  return `--color-${name}`;
}

/** Read the variable id bound to a paint's color, if any. */
export function paintVariableId(paint: Paint): string | undefined {
  return (paint as WithBoundColor).boundVariables?.color?.id;
}
