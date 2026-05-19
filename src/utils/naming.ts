// Layer-name → identifier helpers.

/** Convert "Foo Bar/Baz_Qux" → "foo-bar-baz-qux". Safe for USS class names and UXML name attrs. */
export function kebab(name: string): string {
  return (
    name
      .replace(/([a-z0-9])([A-Z])/g, "$1-$2")
      .replace(/[^a-zA-Z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .toLowerCase() || "node"
  );
}

/** Sanitize a string for use as a filename. Keeps original casing so PascalCase layer names survive. */
export function fileSafe(name: string): string {
  return name.replace(/[^A-Za-z0-9_-]+/g, "_").replace(/^_+|_+$/g, "") || "Export";
}

/** "Boost Rocket Fuel" → "boost_rocket_fuel". Same normalization as kebab(), but underscore-separated. */
export function snake(name: string): string {
  return kebab(name).replace(/-/g, "_");
}

/** Escape XML attribute values. */
export function xmlAttr(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** Escape XML text content. */
export function xmlText(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
