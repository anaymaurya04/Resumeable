export interface Chunk {
  index: number;
  start: number;
  end: number;
  size: number;
}

export function planChunks(fileSize: number, chunkSize: number): Chunk[] {
  if (chunkSize <= 0) {
    throw new RangeError('chunk size must be positive');
  }
  if (fileSize <= 0) {
    return [];
  }

  const total = Math.ceil(fileSize / chunkSize);
  return Array.from({ length: total }, (_, index) => {
    const start = index * chunkSize;
    const end = Math.min(start + chunkSize, fileSize);
    return { index, start, end, size: end - start };
  });
}

export function matrixColumns(partCount: number): number {
  if (partCount <= 0) {
    return 1;
  }
  const rows = Math.min(12, Math.max(2, Math.ceil(partCount / 20)));
  return Math.ceil(partCount / rows);
}
