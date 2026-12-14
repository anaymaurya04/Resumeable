export interface PartTiming {
  bytes: number;
  ms: number;
}

export function rateFromTimings(timings: readonly PartTiming[]): number {
  let bytes = 0;
  let ms = 0;

  for (const timing of timings) {
    if (timing.bytes > 0 && timing.ms > 0) {
      bytes += timing.bytes;
      ms += timing.ms;
    }
  }

  return ms > 0 ? (bytes / ms) * 1000 : 0;
}

export function etaSeconds(remainingBytes: number, bytesPerSecond: number): number | null {
  if (remainingBytes <= 0) {
    return 0;
  }
  if (bytesPerSecond <= 0) {
    return null;
  }
  return Math.ceil(remainingBytes / bytesPerSecond);
}
