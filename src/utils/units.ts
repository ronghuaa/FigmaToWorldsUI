/** Round a Figma pixel value to a clean string with `px`. Sub-pixel values get rounded to 2dp. */
export function px(n: number): string {
  if (!Number.isFinite(n)) return "0px";
  const r = Math.round(n * 100) / 100;
  return `${r}px`;
}
