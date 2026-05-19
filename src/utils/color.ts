/**
 * Convert a Figma RGB triple (0..1 floats) plus optional alpha (0..1) to a CSS hex color.
 * Returns "#RRGGBB" when alpha is 1, "#RRGGBBAA" otherwise.
 * Unity 6 USS supports both forms.
 */
export function rgbaToHex(r: number, g: number, b: number, a = 1): string {
  const R = clampByte(r);
  const G = clampByte(g);
  const B = clampByte(b);
  if (a >= 0.999) return `#${hex2(R)}${hex2(G)}${hex2(B)}`;
  const A = clampByte(a);
  return `#${hex2(R)}${hex2(G)}${hex2(B)}${hex2(A)}`;
}

function clampByte(v: number): number {
  return Math.max(0, Math.min(255, Math.round(v * 255)));
}

function hex2(n: number): string {
  return n.toString(16).padStart(2, "0");
}
