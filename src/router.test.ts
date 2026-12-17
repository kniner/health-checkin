import { describe, expect, it } from 'vitest';
import { href, match } from './router';

describe('router', () => {
  it('matches paths and pulls out params', () => {
    expect(match('/', '/')).toEqual({});
    expect(match('/bp/edit/:id', '/bp/edit/abc-123')).toEqual({ id: 'abc-123' });
    expect(match('/day/:date', '/day/2026-11-27')).toEqual({ date: '2026-11-27' });
    expect(match('/bp', '/stool')).toBeNull();
    expect(match('/bp', '/bp/edit/x')).toBeNull();
  });

  it('builds links with optional query values', () => {
    expect(href('/bp')).toBe('#/bp');
    expect(href('/bp', { date: '2026-11-26', from: undefined })).toBe('#/bp?date=2026-11-26');
  });
});
