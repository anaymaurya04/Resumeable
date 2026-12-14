import { describe, expect, it } from 'vitest';
import { matrixColumns, planChunks } from './chunking';

describe('planChunks', () => {
  it('returns no chunks for an empty file', () => {
    expect(planChunks(0, 5)).toEqual([]);
  });

  it('keeps a small file in one chunk', () => {
    expect(planChunks(3, 5)).toEqual([{ index: 0, start: 0, end: 3, size: 3 }]);
  });

  it('splits evenly when the size is a multiple of the chunk size', () => {
    expect(planChunks(10, 5).map((c) => [c.start, c.end])).toEqual([
      [0, 5],
      [5, 10],
    ]);
  });

  it('makes the final chunk short when the size does not divide evenly', () => {
    const chunks = planChunks(11, 5);
    expect(chunks).toHaveLength(3);
    expect(chunks[2]).toEqual({ index: 2, start: 10, end: 11, size: 1 });
  });

  it('rejects a non-positive chunk size', () => {
    expect(() => planChunks(10, 0)).toThrow();
  });
});

describe('matrixColumns', () => {
  it('lays a 26-part transfer out in two rows', () => {
    expect(matrixColumns(26)).toBe(13);
  });

  it('never returns fewer than one column', () => {
    expect(matrixColumns(0)).toBe(1);
  });

  it('caps very large transfers at twelve rows', () => {
    expect(matrixColumns(240)).toBe(20);
  });
});
