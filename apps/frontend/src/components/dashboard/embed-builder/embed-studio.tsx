'use client';

import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Eraser, RotateCcw, TriangleAlert } from 'lucide-react';
import { TickCircle } from 'iconsax-reactjs';
import { useT } from 'next-i18next/client';
import {
  buildClassicEmbedPayload,
  buildComponentsV2Payload,
  collectClassicEmbedMedia,
  collectComponentsV2Media,
  createEmptyEmbedDraft,
  hasInteractiveComponents,
  validateClassicEmbed,
  validateComponentsV2,
  type ComponentsV2Draft,
  type EmbedDraft,
} from '@/lib/discord-payloads';
import {
  ClassicEmbedPreview,
  collectEmbedBlobUrls,
  collectV2BlockBlobUrls,
  ComponentsV2Editor,
  ComponentsV2Preview,
  EMPTY_V2,
  INITIAL_EMBED,
  INITIAL_V2,
  revokeBlobUrl,
} from '@/components/landing/builders/embed-builder-demo';
import {
  BOT_AUTHOR,
  SegmentedControl,
  ValidationStatus,
} from '@/components/landing/builders/builder-ui';
import { ChatFrame, ChatMessage, CopyButton, useNow } from '@/components/landing/discord-chat';
import {
  useWebhookSender,
  WebhookDestinationField,
  WebhookSendActions,
} from '@/components/dashboard/webhooks/webhook-sender';
import { ClassicEmbedForm } from './classic-embed-form';

type Mode = 'classic' | 'v2';
type OutputTab = 'send' | 'json';

const GHOST_BUTTON =
  'inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-md px-2.5 text-[13px] font-medium text-[#949ba4] transition-colors hover:bg-white/[0.05] hover:text-[#f2f3f5] active:scale-[0.97]';

export function EmbedStudio() {
  const { t } = useT('builders');
  const now = useNow();
  const sender = useWebhookSender();
  const tabsId = useId();
  const issuesId = useId();

  const [mode, setMode] = useState<Mode>('classic');
  const [embed, setEmbed] = useState<EmbedDraft>(INITIAL_EMBED);
  const [v2, setV2] = useState<ComponentsV2Draft>(INITIAL_V2);
  const [tab, setTab] = useState<OutputTab>('send');
  const [showIssues, setShowIssues] = useState(false);
  const latestDraftsRef = useRef({ embed, v2 });

  useEffect(() => {
    latestDraftsRef.current = { embed, v2 };
  }, [embed, v2]);

  useEffect(() => {
    return () => {
      const { embed: lastEmbed, v2: lastV2 } = latestDraftsRef.current;
      collectEmbedBlobUrls(lastEmbed).forEach(revokeBlobUrl);
      lastV2.blocks.flatMap(collectV2BlockBlobUrls).forEach(revokeBlobUrl);
    };
  }, []);

  function replaceDraft(example: boolean): void {
    if (mode === 'classic') {
      collectEmbedBlobUrls(embed).forEach(revokeBlobUrl);
      setEmbed(example ? INITIAL_EMBED : createEmptyEmbedDraft());
    } else {
      v2.blocks.flatMap(collectV2BlockBlobUrls).forEach(revokeBlobUrl);
      setV2(example ? INITIAL_V2 : EMPTY_V2);
    }
  }

  const issues = useMemo(
    () => (mode === 'classic' ? validateClassicEmbed(embed) : validateComponentsV2(v2)),
    [embed, v2, mode],
  );
  const timestampIso =
    mode === 'classic' && embed.timestamp ? new Date(now ?? 0).toISOString() : '';
  const payload = useMemo(
    () =>
      mode === 'classic'
        ? buildClassicEmbedPayload(embed, timestampIso)
        : buildComponentsV2Payload(v2),
    [embed, v2, mode, timestampIso],
  );
  const json = useMemo(() => JSON.stringify(payload, null, 2), [payload]);
  const media = mode === 'classic' ? collectClassicEmbedMedia(embed) : collectComponentsV2Media(v2);
  const interactive = mode === 'v2' && hasInteractiveComponents(v2);
  const fileName = mode === 'classic' ? 'embed.json' : 'components-v2.json';
  const valid = issues.length === 0;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-3">
        <SegmentedControl
          label={t('embed.messageFormatAria')}
          value={mode}
          onChange={(next) => {
            setMode(next);
            setShowIssues(false);
          }}
          options={[
            { value: 'classic', label: t('embed.classicEmbed') },
            { value: 'v2', label: t('embed.componentsV2') },
          ]}
        />

        {valid ? (
          <span
            role="status"
            className="inline-flex h-8 items-center gap-1.5 rounded-md bg-[#23a55a]/10 px-2.5 text-[12.5px] font-medium text-[#46d984]"
          >
            <TickCircle size={15} variant="Bold" color="#23a55a" aria-hidden="true" />
            {t('embedStudio.ready')}
          </span>
        ) : (
          <button
            type="button"
            aria-expanded={showIssues}
            aria-controls={issuesId}
            onClick={() => setShowIssues((current) => !current)}
            className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-md bg-[#f23f43]/12 px-2.5 text-[12.5px] font-medium text-[#f8a5a7] transition-colors hover:bg-[#f23f43]/20"
          >
            <TriangleAlert size={14} aria-hidden="true" />
            {t('embedStudio.issues', { count: issues.length })}
          </button>
        )}

        <div className="ms-auto flex flex-wrap items-center gap-1">
          <button type="button" onClick={() => replaceDraft(true)} className={GHOST_BUTTON}>
            <RotateCcw aria-hidden="true" size={14} />
            {t('embedTool.loadExample')}
          </button>
          <button type="button" onClick={() => replaceDraft(false)} className={GHOST_BUTTON}>
            <Eraser aria-hidden="true" size={14} />
            {t('embedTool.clear')}
          </button>
          <span aria-hidden="true" className="mx-1.5 h-5 w-px bg-white/[0.08]" />
          <CopyButton
            value={json}
            label={t('embedStudio.copyJson')}
            text={t('embedStudio.copyJson')}
          />
        </div>
      </div>

      {!valid && showIssues ? (
        <div id={issuesId} className="rounded-lg bg-[#f23f43]/[0.06] px-4 py-3">
          <ValidationStatus issues={issues} />
        </div>
      ) : null}

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] 2xl:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
        <div className="min-w-0">
          {mode === 'classic' ? (
            <ClassicEmbedForm draft={embed} onChange={setEmbed} />
          ) : (
            <div className="rounded-xl bg-[#121318] p-5 sm:p-6">
              <ComponentsV2Editor draft={v2} onChange={setV2} />
            </div>
          )}
        </div>

        <div className="min-w-0 space-y-4 lg:sticky lg:top-6 lg:max-h-[calc(100dvh-3rem)] lg:overflow-y-auto lg:[scrollbar-width:thin]">
          <ChatFrame channel="announcements">
            <ChatMessage
              now={now}
              name={BOT_AUTHOR.name}
              avatar={BOT_AUTHOR.avatar}
              nameColor="#ffffff"
              badge="APP"
            >
              {mode === 'classic' ? (
                <ClassicEmbedPreview draft={embed} now={now} />
              ) : (
                <ComponentsV2Preview draft={v2} now={now} />
              )}
            </ChatMessage>
          </ChatFrame>

          <div className="rounded-xl bg-[#121318]">
            <div
              role="tablist"
              aria-label={t('embedStudio.outputAria')}
              className="flex gap-1 px-3 pt-3"
            >
              {(['send', 'json'] as const).map((value) => {
                const selected = tab === value;
                return (
                  <button
                    key={value}
                    type="button"
                    role="tab"
                    id={`${tabsId}-${value}`}
                    aria-selected={selected}
                    aria-controls={`${tabsId}-${value}-panel`}
                    onClick={() => setTab(value)}
                    className={`relative h-9 cursor-pointer rounded-md px-3 text-[13px] font-medium transition-colors ${
                      selected
                        ? 'bg-[#24252e] text-white'
                        : 'text-[#949ba4] hover:bg-white/[0.04] hover:text-[#f2f3f5]'
                    }`}
                  >
                    {value === 'send' ? t('embedStudio.sendTab') : t('embedStudio.jsonTab')}
                  </button>
                );
              })}
            </div>

            <div
              role="tabpanel"
              id={`${tabsId}-${tab}-panel`}
              aria-labelledby={`${tabsId}-${tab}`}
              className="p-5"
            >
              {tab === 'send' ? (
                <div className="space-y-5">
                  <WebhookDestinationField sender={sender} />
                  <WebhookSendActions
                    sender={sender}
                    message={{ payload, issues, media, interactive }}
                  />
                </div>
              ) : (
                <div className="overflow-hidden rounded-lg bg-[#0f1013]">
                  <div className="flex items-center justify-between gap-3 px-4 py-2.5">
                    <span dir="ltr" className="font-mono text-xs text-white/50">
                      {fileName}
                    </span>
                    <span className="text-[11px] text-white/35 tabular-nums">
                      {t('jsonPanel.lines', { count: json.split('\n').length })}
                    </span>
                  </div>
                  <pre
                    dir="ltr"
                    className="max-h-[26rem] overflow-auto px-4 pb-4 text-left font-mono text-[12px] leading-relaxed whitespace-pre-wrap break-words text-[#aab1ff]"
                  >
                    <code>{json}</code>
                  </pre>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
