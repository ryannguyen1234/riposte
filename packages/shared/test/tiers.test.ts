import { describe, expect, it } from 'vitest';
import { pointsForZipf, tierForZipf } from '../src/tiers.js';

describe('tierForZipf', () => {
  it('drops common words', () => {
    expect(tierForZipf(3.5)).toBeNull();
    expect(tierForZipf(5.2)).toBeNull();
  });
  it('sorts rarer words into tiers at the band edges', () => {
    expect(tierForZipf(3.49)).toBe('educated');
    expect(tierForZipf(2.8)).toBe('educated');
    expect(tierForZipf(2.79)).toBe('advanced');
    expect(tierForZipf(2.0)).toBe('advanced');
    expect(tierForZipf(1.99)).toBe('obscure');
    expect(tierForZipf(0)).toBe('obscure');
  });
  it('rejects bad input', () => {
    expect(tierForZipf(Number.NaN)).toBeNull();
  });
});

describe('pointsForZipf', () => {
  it('gives rarer words more points', () => {
    expect(pointsForZipf(3.0)).toBe(10);
    expect(pointsForZipf(2.5)).toBe(25);
    expect(pointsForZipf(2.1)).toBe(50);
    expect(pointsForZipf(1.6)).toBe(75);
    expect(pointsForZipf(1.0)).toBe(100);
  });
  it('gives nothing for common words', () => {
    expect(pointsForZipf(4.0)).toBe(0);
  });
});
