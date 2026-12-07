import type { AllowEntry } from './storage';

export const BLOCK_RULE_ID = 1;
export const DOMAINS_RULE_ID = 2;
export const PATH_RULE_START = 3;
export const SHORTS_RULE_ID = 9000;

type Rule = chrome.declarativeNetRequest.Rule;

/** Build dynamic DNR rules for Study Mode (PRD §5). */
export function buildRules(entries: AllowEntry[], systemAllow: string[], extId: string): Rule[] {
  const domains = new Set<string>(systemAllow);
  const paths: string[] = [];
  for (const e of entries) {
    if (e.kind === 'domain') domains.add(e.pattern.replace(/:\d+$/, ''));
    else if (e.kind === 'wildcard') domains.add(e.pattern.slice(2));
    else paths.push(e.pattern);
  }

  const rules: Rule[] = [
    {
      id: BLOCK_RULE_ID,
      priority: 1,
      action: {
        type: 'redirect',
        redirect: { regexSubstitution: `chrome-extension://${extId}/block.html#\\0` },
      },
      condition: { regexFilter: '^https?://.*', resourceTypes: ['main_frame'] },
    } as Rule,
  ];

  if (domains.size) {
    rules.push({
      id: DOMAINS_RULE_ID,
      priority: 2,
      action: { type: 'allow' },
      condition: { requestDomains: [...domains], resourceTypes: ['main_frame'] },
    } as Rule);
  }

  paths.forEach((p, i) =>
    rules.push({
      id: PATH_RULE_START + i,
      priority: 2,
      action: { type: 'allow' },
      condition: { urlFilter: `||${p}`, resourceTypes: ['main_frame'] },
    } as Rule),
  );
  return rules;
}

/** youtube.com/shorts/<id> -> /watch?v=<id> (full page loads). */
export function shortsRedirectRule(): Rule {
  return {
    id: SHORTS_RULE_ID,
    priority: 10,
    action: { type: 'redirect', redirect: { regexSubstitution: 'https://www.youtube.com/watch?v=\\1' } },
    condition: {
      regexFilter: '^https?://(?:www\\.|m\\.)?youtube\\.com/shorts/([\\w-]+)',
      resourceTypes: ['main_frame'],
    },
  } as Rule;
}
