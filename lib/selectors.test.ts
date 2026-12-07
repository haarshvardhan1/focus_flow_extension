import { describe, expect, it } from 'vitest';
import { FEATURE_CLASS, SELECTORS, buildCss, shortsVideoId } from './selectors';

describe('buildCss', () => {
  const css = buildCss();
  it('scopes every selector under its feature class', () => {
    for (const [f, sels] of Object.entries(SELECTORS)) {
      for (const s of sels) expect(css).toContain(`.${FEATURE_CLASS[f as keyof typeof FEATURE_CLASS]} ${s}`);
    }
  });
  it('hides with !important and has no unscoped rules', () => {
    expect(css).toContain('display: none !important');
    expect(css.split('\n').every((l) => !l.trim() || l.startsWith('.ff-') || l.startsWith(' '))).toBe(true);
  });
  it('covers shelves, guide entry, tab and link-bearing items for Shorts', () => {
    expect(css).toContain('ytd-reel-shelf-renderer');
    expect(css).toContain("a[href^='/shorts']");
    expect(css).toContain("yt-tab-shape[tab-title='Shorts']");
    expect(css).toContain("ytd-video-renderer:has(a[href*='/shorts/'])");
  });
});

describe('shortsVideoId', () => {
  it('extracts ids from paths and full urls', () => {
    expect(shortsVideoId('/shorts/abc_-123')).toBe('abc_-123');
    expect(shortsVideoId('https://www.youtube.com/shorts/xyz?feature=share')).toBe('xyz');
  });
  it('ignores everything else', () => {
    expect(shortsVideoId('/watch?v=abc')).toBeNull();
    expect(shortsVideoId('/results?search_query=shorts')).toBeNull();
    expect(shortsVideoId(null)).toBeNull();
  });
});
