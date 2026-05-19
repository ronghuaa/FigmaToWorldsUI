import type { AssetRequest } from "./model";

export interface ExportedAsset {
  /** Path inside the zip, relative to the export root. */
  path: string;
  bytes: Uint8Array;
}

/**
 * Resolve each AssetRequest to its PNG bytes.
 *  - Image fills → fetch the source bitmap by hash (preserves source resolution).
 *  - Vector shapes → exportAsync at 2× scale to retain crispness on hi-DPI screens.
 */
export async function exportAssets(requests: AssetRequest[]): Promise<ExportedAsset[]> {
  const out: ExportedAsset[] = [];

  for (const req of requests) {
    try {
      const bytes = await exportOne(req);
      if (!bytes) continue;
      out.push({ path: `Images/${req.stem}.png`, bytes });
    } catch (err) {
      console.error(`asset export failed for ${req.sourceName}:`, err);
    }
  }

  return out;
}

async function exportOne(req: AssetRequest): Promise<Uint8Array | null> {
  if (req.kind === "image") {
    const image = figma.getImageByHash(req.imageHash);
    if (!image) return null;
    return await image.getBytesAsync();
  }
  return await req.node.exportAsync({
    format: "PNG",
    constraint: { type: "SCALE", value: 2 },
  });
}
