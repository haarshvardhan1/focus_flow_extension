export type ChannelInfo = { handle?: string; id?: string; name?: string };

export function normalizeChannel(s: string): string {
  return s.trim().toLowerCase().replace(/^@/, '');
}

/** "/@mkbhd", "/channel/UCxxxx", "/c/name", "/user/name" (optionally a full URL) -> identifiers. */
export function parseChannelHref(href: string | null | undefined): Pick<ChannelInfo, 'handle' | 'id'> {
  if (!href) return {};
  const path = href.replace(/^https?:\/\/[^/]+/, '');
  let m = path.match(/^\/@([^/?#]+)/);
  if (m) return { handle: decodeURIComponent(m[1]!) };
  m = path.match(/^\/channel\/([^/?#]+)/);
  if (m) return { id: m[1]! };
  m = path.match(/^\/(?:c|user)\/([^/?#]+)/);
  if (m) return { handle: decodeURIComponent(m[1]!) };
  return {};
}

/** Allowed if any identifier of the channel matches an entry (handle, channel id or display name). */
export function channelAllowed(allowed: string[], info: ChannelInfo): boolean {
  const set = new Set(allowed.map(normalizeChannel).filter(Boolean));
  return [info.handle, info.id, info.name].some((v) => !!v && set.has(normalizeChannel(v)));
}
