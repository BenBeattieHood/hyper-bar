import { describe, expect, it } from 'vitest';
import { demoFaviconSource } from './favicon';

describe('demoFaviconSource', () => {
  it('uses each mocked site’s own root favicon', () => {
    expect(demoFaviconSource('https://mail.google.com/mail/u/0/'))
      .toBe('https://mail.google.com/favicon.ico');
    expect(demoFaviconSource('https://github.com/org/repo'))
      .toBe('https://github.com/favicon.ico');
  });

  it('does not request favicons for non-web pages or invalid URLs', () => {
    expect(demoFaviconSource('chrome://newtab/')).toBeUndefined();
    expect(demoFaviconSource('not a URL')).toBeUndefined();
  });
});