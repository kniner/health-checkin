import { describe, expect, it } from 'vitest';
import { fisherExact, mannWhitney, mean, welchT } from './stats';

// Expected values come from SciPy 1.18 (ttest_ind equal_var=False, mannwhitneyu
// method="asymptotic", fisher_exact).
const afib = [88, 92, 95, 101, 137, 145, 84, 90, 99, 87];
const noAfib = [64, 70, 66, 68, 72, 61, 65];
const am = [120, 118, 125, 130, 122, 119, 121];
const pm = [123, 126, 124, 129, 127, 125, 128, 122];

describe('stats', () => {
  it('averages', () => {
    expect(mean([1, 2, 3, 4])).toBe(2.5);
  });

  it("matches SciPy's Welch t-test", () => {
    const r = welchT(afib, noAfib);
    expect(r.t).toBeCloseTo(5.096032439581307, 8);
    expect(r.df).toBeCloseTo(9.772708576637088, 8);
    expect(r.p).toBeCloseTo(0.0005015451132826189, 8);
    expect(welchT(am, pm).p).toBeCloseTo(0.0916020578702904, 8);
  });

  it("matches SciPy's Mann-Whitney U (with ties)", () => {
    expect(mannWhitney(afib, noAfib)).toEqual({ u: 70, p: expect.closeTo(0.0007603058428726115, 6) });
    const r = mannWhitney(am, pm);
    expect(r.u).toBe(12);
    expect(r.p).toBeCloseTo(0.0723374897387422, 6);
  });

  it("matches SciPy's Fisher exact test", () => {
    expect(fisherExact(6, 2, 3, 14)).toBeCloseTo(0.009860619929269815, 8);
    expect(fisherExact(2, 3, 4, 5)).toBeCloseTo(1, 8);
  });

  it('copes with groups that never vary', () => {
    expect(welchT([80, 80, 80], [80, 80]).p).toBe(1);
    expect(mannWhitney([80, 80], [80, 80, 80]).p).toBe(1);
  });
});
