import { describe, expect, it } from 'vitest';
import { fingerprintFile, hashBlob, hashFile } from './sha256';

const ABC_DIGEST = 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad';

describe('hashBlob', () => {
  it('returns lowercase hex sha-256', async () => {
    expect(await hashBlob(new Blob(['abc']))).toBe(ABC_DIGEST);
  });
});

describe('hashFile', () => {
  it('streams input in slices and matches the whole digest', async () => {
    const bytes = new Uint8Array(10_000).map((_, i) => i % 251);
    const blob = new Blob([bytes]);

    expect(await hashFile(blob, undefined, 997)).toBe(await hashBlob(blob));
  });

  it('reports progress ending at one', async () => {
    const ratios: number[] = [];
    await hashFile(new Blob([new Uint8Array(3000)]), (ratio) => ratios.push(ratio), 1000);

    expect(ratios.at(-1)).toBe(1);
    expect(ratios.length).toBe(3);
  });
});

describe('fingerprintFile', () => {
  it('matches identical files', async () => {
    const a = new File([new Uint8Array([1, 2, 3])], 'same.bin');
    const b = new File([new Uint8Array([1, 2, 3])], 'same.bin');

    expect(await fingerprintFile(a)).toBe(await fingerprintFile(b));
  });

  it('changes when the name changes', async () => {
    const a = new File([new Uint8Array([1, 2, 3])], 'a.bin');
    const b = new File([new Uint8Array([1, 2, 3])], 'b.bin');

    expect(await fingerprintFile(a)).not.toBe(await fingerprintFile(b));
  });
});
