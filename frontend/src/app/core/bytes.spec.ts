import { describe, expect, it } from 'vitest';
import { formatBytes, formatDuration, formatRate, shortHash } from './bytes';

describe('formatBytes', () => {
  it('shows raw bytes below one kilobyte', () => {
    expect(formatBytes(320)).toBe('320 B');
  });

  it('shows one decimal for kilobytes', () => {
    expect(formatBytes(1536)).toBe('1.5 KB');
  });

  it('reads the backend chunk size as 5.0 MB', () => {
    expect(formatBytes(5 * 1024 * 1024)).toBe('5.0 MB');
  });

  it('shows gigabytes', () => {
    expect(formatBytes(2.5 * 1024 ** 3)).toBe('2.5 GB');
  });
});

describe('formatRate', () => {
  it('formats megabytes per second', () => {
    expect(formatRate(6.44 * 1024 * 1024)).toBe('6.4 MB/s');
  });

  it('formats kilobytes per second', () => {
    expect(formatRate(512 * 1024)).toBe('512.0 KB/s');
  });
});

describe('formatDuration', () => {
  it('pads minutes and seconds', () => {
    expect(formatDuration(18)).toBe('00:18');
  });

  it('rolls over to hours', () => {
    expect(formatDuration(3661)).toBe('1:01:01');
  });
});

describe('shortHash', () => {
  it('keeps the head and the tail of a digest', () => {
    expect(shortHash('9c41f0e08a1b2c3d')).toBe('9c41f0…c3d');
  });

  it('leaves short strings alone', () => {
    expect(shortHash('abcd')).toBe('abcd');
  });
});
