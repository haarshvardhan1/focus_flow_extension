import { GraduationCap, Plus, Sparkles, X } from 'lucide-react';
import { useState } from 'react';
import { Seg, SettingRow, Switch, useToast } from '@/components/ui';
import { normalizeChannel } from '@/lib/channels';
import { updateState, type YouTubeSettings } from '@/lib/storage';
import { Sec, syncYouTube, type SectionProps } from '../shared';

type Flag =
  | 'hideShorts'
  | 'hideHomeFeed'
  | 'hideRecommendations'
  | 'hideComments'
  | 'hideEndScreen'
  | 'disableAutoplay'
  | 'hideStats';
const TOGGLES: [Flag, string, string][] = [
  ['hideShorts', 'Hide Shorts', 'Removes the Shorts shelf, tab and results everywhere.'],
  ['hideHomeFeed', 'Hide the home feed', 'Replaces recommendations on the front page with an empty space.'],
  ['hideRecommendations', 'Hide sidebar recommendations', 'Nothing "up next" beside a lecture.'],
  ['hideComments', 'Hide comments', 'Comment sections stay closed.'],
  ['hideEndScreen', 'Hide end-screen cards', 'No suggested videos at the end of a video.'],
  ['disableAutoplay', 'Turn off autoplay', 'The next video never starts by itself.'],
  ['hideStats', 'Hide view counts and likes', 'Also greys out thumbnails, so numbers and colours pull less.'],
];

export function YouTube({ s }: SectionProps) {
  const toast = useToast();
  const y = s.youtube;
  const [channel, setChannel] = useState('');
  const save = async (fn: (y: YouTubeSettings) => void) => {
    await updateState((st) => fn(st.youtube));
    syncYouTube();
  };
  const addChannel = () => {
    const c = channel.trim().replace(/^https?:\/\/(www\.)?youtube\.com\//, '');
    setChannel('');
    if (!c || y.allowedChannels.some((x) => normalizeChannel(x) === normalizeChannel(c))) return;
    return save((y) => {
      y.allowedChannels.push(c);
    });
  };
  const studyPreset = (y: YouTubeSettings) => {
    y.hideShorts =
      y.hideHomeFeed =
      y.hideRecommendations =
      y.hideComments =
      y.hideEndScreen =
      y.disableAutoplay =
        true;
  };

  return (
    <>
      <Sec title="One-click setups">
        <div className="row">
          <button
            className="btn"
            onClick={async () => {
              await save(studyPreset);
              toast('Study YouTube is on');
            }}
          >
            <Sparkles size={16} /> Apply “Study YouTube” preset
          </button>
          <button
            className="btn"
            onClick={async () => {
              await save((y) => {
                studyPreset(y);
                y.channelAllowlistOn = true;
                for (const k of [
                  'hideShorts',
                  'hideHomeFeed',
                  'hideRecommendations',
                  'hideComments',
                  'hideEndScreen',
                ])
                  y.scope[k] = 'studyOnly';
              });
              toast('Lecture-only mode is on');
            }}
          >
            <GraduationCap size={16} /> Lecture-only mode
          </button>
        </div>
        <p className="muted small">
          Lecture-only is the Study YouTube preset plus your channel allowlist, applied only while Study Mode
          is on.
        </p>
      </Sec>

      <Sec title="What to hide">
        <div style={{ borderTop: '1px solid var(--line)' }}>
          {TOGGLES.map(([k, label, desc]) => (
            <SettingRow key={k} title={label} desc={desc}>
              {y[k] && (
                <Seg
                  label={`${label}: when`}
                  value={y.scope[k] === 'studyOnly' ? 'studyOnly' : 'always'}
                  options={[
                    { value: 'always', label: 'Always' },
                    { value: 'studyOnly', label: 'Study Mode only' },
                  ]}
                  onChange={(v) =>
                    save((y) => {
                      y.scope[k] = v;
                    })
                  }
                />
              )}
              <Switch
                label={label}
                checked={y[k]}
                onChange={(v) =>
                  save((y) => {
                    y[k] = v;
                  })
                }
              />
            </SettingRow>
          ))}
          <SettingRow title="When a Shorts link is opened" desc="Links shared from chats and search.">
            <Seg
              label="Shorts link action"
              value={y.shortsLinkAction}
              options={[
                { value: 'redirect', label: 'Play as normal video' },
                { value: 'block', label: 'Block it' },
              ]}
              onChange={(v) =>
                save((y) => {
                  y.shortsLinkAction = v;
                })
              }
            />
          </SettingRow>
        </div>
      </Sec>

      <Sec
        title="Channel allowlist"
        desc="In Study Mode, only videos from these channels play. Everything else shows a stop screen."
      >
        <SettingRow title="Only play videos from channels below">
          <Switch
            label="Channel allowlist"
            checked={y.channelAllowlistOn}
            onChange={(v) =>
              save((y) => {
                y.channelAllowlistOn = v;
              })
            }
          />
        </SettingRow>
        <div className="row grow">
          <input
            className="field"
            aria-label="Channel to allow"
            value={channel}
            placeholder="@handle, channel name or channel ID"
            onChange={(e) => setChannel(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && addChannel()}
          />
          <button className="btn primary" onClick={addChannel}>
            <Plus size={16} /> Add channel
          </button>
        </div>
        {y.allowedChannels.length ? (
          <ul className="list">
            {y.allowedChannels.map((c) => (
              <li key={c}>
                <span className="tile" aria-hidden="true">
                  {normalizeChannel(c)[0]}
                </span>
                <span style={{ flex: 1, fontWeight: 600, overflowWrap: 'anywhere' }}>{c}</span>
                <button
                  className="icon-btn danger"
                  aria-label="Remove"
                  onClick={() =>
                    save((y) => {
                      y.allowedChannels = y.allowedChannels.filter((x) => x !== c);
                    })
                  }
                >
                  <X size={16} />
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="empty">
            No channels yet. With the allowlist switched on, every video would be blocked, so add the channels
            you learn from.
          </p>
        )}
      </Sec>
    </>
  );
}
