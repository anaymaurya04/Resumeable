import { describe, expect, it } from 'vitest';
import { etaSeconds, rateFromTimings } from './rate-meter';

describe('rateFromTimings', () => {
  it('is zero before any part lands', () => {
    expect(rateFromTimings([])).toBe(0);
  });

  it('averages bytes over time', () => {
    expect(
      rateFromTimings([
        { bytes: 5_242_880, ms: 1000 },
        { bytes: 5_242_880, ms: 500 },
      ]),
    ).toBeCloseTo(6_990_506.67, 0);
  });

  it('ignores samples with no duration', () => {
    expect(rateFromTimings([{ bytes: 1024, ms: 0 }])).toBe(0);
  });
});

describe('etaSeconds', () => {
  it('is null when there is no measurable rate', () => {
    expect(etaSeconds(10, 0)).toBeNull();
  });

  it('rounds up to whole seconds', () => {
    expect(etaSeconds(100, 6)).toBe(17);
  });

  it('is zero when nothing remains', () => {
    expect(etaSeconds(0, 6)).toBe(0);
  });
});
