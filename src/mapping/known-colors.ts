// Highrise Studio color tokens — every base color the design system ships.
//
// Hex values from Library/PackageCache/com.pz.studio@.../Assets/Game/Palettes/.
// Themed tokens (accents-primary, basic-white, rarities-*) have a dark and a
// light hex; the table lists each hex separately pointing at the same token
// so a raw color match resolves correctly regardless of source theme.
//
// `canonical` is the full Highrise token name (e.g. "accents-primary").
// `alias` is the local short form emitted in :root so styles can reference
// `var(--color-<alias>)` without typing the full canonical chain. Naming rule:
//   fishbase-X       → X            (drop category entirely)
//   accents-X        → accent-X     (singular)
//   rarities-X       → rarity-X     (singular)
//   missions-X       → mission-X    (singular)
//   basic-X / tertiary-X → unchanged (already singular & idiomatic)

export interface ColorToken {
  /** Lowercase 6-char hex with "#", matched against rgbaToHex output. */
  hex: string;
  /** Highrise token name without the "--color-" prefix. */
  canonical: string;
  /** Local alias name without the "--color-" prefix. Styles emit `var(--color-<alias>)`. */
  alias: string;
}

export const COLOR_TOKENS: readonly ColorToken[] = [
  // ── Fishbase (neutral grayscale) ────────────────────────────────────────
  { hex: "#efedff", canonical: "fishbase-whitefish", alias: "whitefish" },
  { hex: "#cccada", canonical: "fishbase-bonito", alias: "bonito" },
  { hex: "#a8a7b5", canonical: "fishbase-mackerel", alias: "mackerel" },
  { hex: "#7d7c88", canonical: "fishbase-anchovy", alias: "anchovy" },
  { hex: "#575660", canonical: "fishbase-salmon", alias: "salmon" },
  { hex: "#3f3e46", canonical: "fishbase-tuna", alias: "tuna" },
  { hex: "#28272d", canonical: "fishbase-catfish", alias: "catfish" },
  { hex: "#1b191f", canonical: "fishbase-eelfish", alias: "eelfish" },
  { hex: "#141317", canonical: "fishbase-eel", alias: "eel" },

  // ── Accents (themed: dark + light hexes both map to the token) ──────────
  { hex: "#51ffa5", canonical: "accents-primary", alias: "accent-primary" },
  { hex: "#8561ff", canonical: "accents-secondary", alias: "accent-secondary" },

  // ── Basic ───────────────────────────────────────────────────────────────
  { hex: "#000000", canonical: "basic-black", alias: "basic-black" },
  { hex: "#d5d5d5", canonical: "basic-grey", alias: "basic-grey" },
  { hex: "#ff5b95", canonical: "basic-alert", alias: "basic-alert" },
  { hex: "#64f2a9", canonical: "basic-online", alias: "basic-online" },
  { hex: "#ec3326", canonical: "basic-destructive", alias: "basic-destructive" },
  { hex: "#be2827", canonical: "basic-red", alias: "basic-red" },
  { hex: "#e9a944", canonical: "basic-orange", alias: "basic-orange" },
  { hex: "#f5e752", canonical: "basic-yellow", alias: "basic-yellow" },
  { hex: "#92d048", canonical: "basic-green", alias: "basic-green" },
  { hex: "#5b8edb", canonical: "basic-blue", alias: "basic-blue" },
  { hex: "#8d4fd2", canonical: "basic-purple", alias: "basic-purple" },
  { hex: "#ed75aa", canonical: "basic-pink", alias: "basic-pink" },
  { hex: "#835932", canonical: "basic-brown", alias: "basic-brown" },
  { hex: "#ddad5d", canonical: "basic-premium", alias: "basic-premium" },
  { hex: "#e52770", canonical: "basic-live", alias: "basic-live" },

  // ── Tertiary (fruit accents) ────────────────────────────────────────────
  // tertiary-dragonfruit (#FF5B95) intentionally not listed — collides with
  // basic-alert; basic wins by priority of declaration.
  { hex: "#f26a67", canonical: "tertiary-strawberry", alias: "tertiary-strawberry" },
  { hex: "#ff9900", canonical: "tertiary-tangerine", alias: "tertiary-tangerine" },
  { hex: "#fff95f", canonical: "tertiary-banana", alias: "tertiary-banana" },
  { hex: "#0a9aeb", canonical: "tertiary-blueberry", alias: "tertiary-blueberry" },

  // ── Rarities ────────────────────────────────────────────────────────────
  { hex: "#615f71", canonical: "rarities-common", alias: "rarity-common" },
  { hex: "#00b072", canonical: "rarities-uncommon", alias: "rarity-uncommon" },
  { hex: "#9374fd", canonical: "rarities-epic", alias: "rarity-epic" },
  { hex: "#fcbe23", canonical: "rarities-legendary", alias: "rarity-legendary" },

  // ── Missions ────────────────────────────────────────────────────────────
  { hex: "#86e907", canonical: "missions-chartreuse", alias: "mission-chartreuse" },
  { hex: "#59cb0c", canonical: "missions-lima", alias: "mission-lima" },
  { hex: "#49a30a", canonical: "missions-christi", alias: "mission-christi" },
  { hex: "#8950ff", canonical: "missions-electric-violet", alias: "mission-electric-violet" },
  { hex: "#773bf4", canonical: "missions-electric-violet-dark", alias: "mission-electric-violet-dark" },
  { hex: "#6a27d6", canonical: "missions-purple-heart", alias: "mission-purple-heart" },
  { hex: "#8558e2", canonical: "missions-medium-purple", alias: "mission-medium-purple" },
  { hex: "#4d279c", canonical: "missions-daisy-bush", alias: "mission-daisy-bush" },
  { hex: "#35137b", canonical: "missions-persian-indigo", alias: "mission-persian-indigo" },
  { hex: "#9a94d1", canonical: "missions-blue-bell", alias: "mission-blue-bell" },
  { hex: "#e2e8e8", canonical: "missions-porcelain", alias: "mission-porcelain" },
  { hex: "#e9e7e3", canonical: "missions-cararra", alias: "mission-cararra" },
  { hex: "#b2b2b2", canonical: "missions-silver-chalice", alias: "mission-silver-chalice" },
  { hex: "#3f3c53", canonical: "missions-gun-powder", alias: "mission-gun-powder" },
  { hex: "#2c293c", canonical: "missions-steel-gray", alias: "mission-steel-gray" },
  { hex: "#ff9c27", canonical: "missions-sunshade", alias: "mission-sunshade" },
  { hex: "#ffe348", canonical: "missions-gorse", alias: "mission-gorse" },
  { hex: "#ffc978", canonical: "missions-macaroni-and-cheese", alias: "mission-macaroni-and-cheese" },
];

const HEX_TO_TOKEN = new Map<string, ColorToken>();
for (const t of COLOR_TOKENS) {
  // First-wins for hex collisions (e.g. #FF5B95 → basic-alert beats tertiary-dragonfruit).
  if (!HEX_TO_TOKEN.has(t.hex)) HEX_TO_TOKEN.set(t.hex, t);
}

/** Returns the matching token (canonical + alias) for a hex literal, or undefined. */
export function lookupKnownColor(hex: string): ColorToken | undefined {
  return HEX_TO_TOKEN.get(hex.toLowerCase());
}

/**
 * Build the :root lines for the color aliases that actually got used in this
 * file. Each entry becomes `--color-<alias>: var(--color-<canonical>);`.
 */
export function colorAliasLines(colorAliases: Map<string, string>): string[] {
  return Array.from(colorAliases.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([alias, canonical]) => `    --color-${alias}: var(--color-${canonical});`);
}
