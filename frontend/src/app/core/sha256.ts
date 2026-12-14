import { sha256 } from 'js-sha256';

const DEFAULT_SLICE = 4 * 1024 * 1024;
const EDGE = 64 * 1024;

export async function hashBlob(blob: Blob): Promise<string> {
  return sha256(new Uint8Array(await blob.arrayBuffer()));
}

export async function hashFile(
  file: Blob,
  onProgress?: (ratio: number) => void,
  sliceSize = DEFAULT_SLICE,
): Promise<string> {
  const hasher = sha256.create();

  if (file.size === 0) {
    onProgress?.(1);
    return hasher.hex();
  }

  for (let offset = 0; offset < file.size; offset += sliceSize) {
    const end = Math.min(offset + sliceSize, file.size);
    hasher.update(new Uint8Array(await file.slice(offset, end).arrayBuffer()));
    onProgress?.(end / file.size);
    await new Promise((resolve) => setTimeout(resolve, 0));
  }

  return hasher.hex();
}

export async function fingerprintFile(file: File): Promise<string> {
  const hasher = sha256.create();
  const headEnd = Math.min(file.size, EDGE);
  hasher.update(new Uint8Array(await file.slice(0, headEnd).arrayBuffer()));

  if (file.size > headEnd) {
    const tailStart = Math.max(headEnd, file.size - EDGE);
    hasher.update(new Uint8Array(await file.slice(tailStart).arrayBuffer()));
  }

  hasher.update(`${file.name}:${file.size}`);
  return hasher.hex();
}
