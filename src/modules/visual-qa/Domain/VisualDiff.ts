import type { PixelBuffer, VisualDiffOptions, VisualDiffResult } from "./VisualQaTypes";

export const comparePixelBuffers = (
  baseline: PixelBuffer,
  candidate: PixelBuffer,
  options: VisualDiffOptions = {}
): VisualDiffResult => {
  if (baseline.width !== candidate.width || baseline.height !== candidate.height) {
    throw new Error("Visual snapshots must have the same dimensions.");
  }

  const totalPixels = baseline.width * baseline.height;
  const requiredLength = totalPixels * 4;
  if (baseline.data.length < requiredLength || candidate.data.length < requiredLength) {
    throw new Error("Visual snapshot data must contain RGBA values for every pixel.");
  }

  const pixelThreshold = options.pixelThreshold ?? 0.1;
  const allowedDifferencePercent = options.allowedDifferencePercent ?? 0;
  let differentPixels = 0;
  let totalDelta = 0;
  let maxDelta = 0;

  for (let pixel = 0; pixel < totalPixels; pixel += 1) {
    const offset = pixel * 4;
    const delta =
      (Math.abs(baseline.data[offset] - candidate.data[offset]) +
        Math.abs(baseline.data[offset + 1] - candidate.data[offset + 1]) +
        Math.abs(baseline.data[offset + 2] - candidate.data[offset + 2]) +
        Math.abs(baseline.data[offset + 3] - candidate.data[offset + 3])) /
      (4 * 255);

    totalDelta += delta;
    maxDelta = Math.max(maxDelta, delta);
    if (delta > pixelThreshold) {
      differentPixels += 1;
    }
  }

  const differencePercent = totalPixels === 0 ? 0 : round((differentPixels / totalPixels) * 100);

  return {
    width: baseline.width,
    height: baseline.height,
    totalPixels,
    differentPixels,
    differencePercent,
    averageDelta: totalPixels === 0 ? 0 : round(totalDelta / totalPixels),
    maxDelta: round(maxDelta),
    passes: differencePercent <= allowedDifferencePercent
  };
};

const round = (value: number): number => Math.round(value * 10000) / 10000;
