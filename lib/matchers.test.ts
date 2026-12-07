import { describe, expect, it } from 'vitest';
import { matches, parsePattern } from './matchers';

describe('parsePattern', () => {
  it('classifies', () => {
    expect(parsePattern('LeetCode.com')).toEqual({ pattern: 'leetcode.com', kind: 'domain' });
    expect(parsePattern('*.google.com')?.kind).toBe('wildcard');
    expect(parsePattern('https://docs.google.com/document/')?.kind).toBe('path');
    expect(parsePattern('not a host')).toBeNull();
  });
});
describe('matches', () => {
  it('handles subdomains and paths', () => {
    expect(matches({ pattern: 'youtube.com', kind: 'domain' }, 'https://www.youtube.com/watch?v=1')).toBe(
      true,
    );
    expect(matches({ pattern: 'instagram.com', kind: 'domain' }, 'https://youtube.com')).toBe(false);
    expect(
      matches({ pattern: 'docs.google.com/document', kind: 'path' }, 'https://docs.google.com/document/d/1'),
    ).toBe(true);
  });
});
