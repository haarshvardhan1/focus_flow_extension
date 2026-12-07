# FocusFlow

Study Mode for Chrome (Manifest V3): while it is on, only allowlisted sites open, and YouTube is stripped of distractions.

## Features

- **Study Mode** — allowlist blocking (domains, `*.wildcards`, path prefixes) with timed or open-ended sessions, presets, a block page with a countdown ring and delayed "Request access".
- **Commitment lock** — end early only by typing a phrase or waiting out a cooldown.
- **Schedules** — weekly windows (overnight supported) start Study Mode automatically.
- **Pomodoro** — focus/break cycles; breaks pause blocking, work phases resume it.
- **YouTube** — no Shorts (CSS + redirect), optional hiding of home feed, recommendations, comments, end-screens, view counts; **channel allowlist** / lecture-only mode.
- **Stats** — study minutes, blocked domains, and a log of sessions aborted by disabling the extension.
- Private: everything lives in `chrome.storage.local`; no network calls, no accounts.

## Develop

```bash
pnpm install
pnpm dev            # dev Chrome with HMR
pnpm build          # -> .output/chrome-mv3 (load unpacked at chrome://extensions)
pnpm check          # lint + typecheck + unit tests
pnpm test:e2e       # build + Playwright (extension in Chromium)
pnpm test:smoke     # live-YouTube canary (needs internet)
pnpm zip            # Web Store package
```

All YouTube selectors live in `lib/selectors.ts`.
