'use client';

import { useMemo, useState } from 'react';
import { Send2 } from 'iconsax-reactjs';
import { useT } from 'next-i18next/client';
import {
  buildWebhookPayload,
  isDiscordWebhookUrl,
  MESSAGE_CONTENT_LIMIT,
  validateWebhook,
  WEBHOOK_USERNAME_LIMIT,
  type WebhookDraft,
} from '@/lib/discord-payloads';
import {
  ChatFrame,
  ChatMessage,
  CONTROL_CLASS,
  DEFAULT_AUTHOR,
  useNow,
} from '@/components/landing/discord-chat';
import { DiscordMarkdown } from '@/components/landing/discord-markdown-view';
import { Field, JsonPanel, ValidationStatus } from '@/components/landing/builders/builder-ui';
import { DiscordTextEditor } from '@/components/ui/discord-text-editor';

type SendState =
  | { status: 'idle' }
  | { status: 'sending' }
  | { status: 'sent' }
  | { status: 'error'; message: string };

const INITIAL_DRAFT: WebhookDraft = {
  username: 'Mommy Meer',
  avatarUrl: '',
  content:
    '**Game night** starts <t:1795633200:R> 🎮\nBring snacks. ||Winner picks the next game.||',
};

export function WebhookDemo() {
  const { t } = useT('builders');
  const now = useNow();
  const [draft, setDraft] = useState<WebhookDraft>(INITIAL_DRAFT);
  const [webhookUrl, setWebhookUrl] = useState('');
  const [send, setSend] = useState<SendState>({ status: 'idle' });

  const update = (patch: Partial<WebhookDraft>) => {
    setDraft((current) => ({ ...current, ...patch }));
    setSend({ status: 'idle' });
  };

  const issues = useMemo(() => validateWebhook(draft), [draft]);
  const payload = useMemo(() => buildWebhookPayload(draft), [draft]);
  const urlValid = isDiscordWebhookUrl(webhookUrl);
  const urlError = webhookUrl.trim() !== '' && !urlValid;

  async function sendTest() {
    if (!urlValid || issues.length) return;
    setSend({ status: 'sending' });
    try {
      const response = await fetch(webhookUrl.trim(), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      setSend(
        response.ok
          ? { status: 'sent' }
          : { status: 'error', message: t('webhook.statusError', { status: response.status }) },
      );
    } catch {
      setSend({
        status: 'error',
        message: t('webhook.networkError'),
      });
    }
  }

  const avatarUrl = draft.avatarUrl.trim();
  const avatar = avatarUrl && /^https?:\/\//i.test(avatarUrl) ? avatarUrl : DEFAULT_AUTHOR.avatar;

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)]">
      <div className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            id="webhook-username"
            label={t('webhook.username')}
            hint={`${draft.username.trim().length}/${WEBHOOK_USERNAME_LIMIT}`}
          >
            <input
              id="webhook-username"
              value={draft.username}
              onChange={(event) => update({ username: event.target.value })}
              className={CONTROL_CLASS}
            />
          </Field>
          <Field id="webhook-avatar" label={t('webhook.avatarUrl')}>
            <input
              id="webhook-avatar"
              dir="ltr"
              type="url"
              placeholder="https://…"
              value={draft.avatarUrl}
              onChange={(event) => update({ avatarUrl: event.target.value })}
              className={CONTROL_CLASS}
            />
          </Field>
        </div>

        <Field
          id="webhook-content"
          label={t('webhook.content')}
          hint={`${draft.content.length}/${MESSAGE_CONTENT_LIMIT}`}
        >
          <DiscordTextEditor
            id="webhook-content"
            label={t('webhook.content')}
            rows={5}
            value={draft.content}
            onChange={(content) => update({ content })}
          />
        </Field>

        <ValidationStatus issues={issues} />

        <div className="space-y-2 pt-2">
          <Field id="webhook-url" label={t('webhook.webhookUrlLabel')}>
            <input
              id="webhook-url"
              dir="ltr"
              type="password"
              autoComplete="off"
              spellCheck={false}
              placeholder="https://discord.com/api/webhooks/…"
              value={webhookUrl}
              onChange={(event) => {
                setWebhookUrl(event.target.value);
                setSend({ status: 'idle' });
              }}
              aria-invalid={urlError}
              className={`${CONTROL_CLASS} font-mono text-sm`}
            />
          </Field>
          <p className="text-[11px] leading-relaxed text-white/40">
            {t('webhook.webhookPrivacyNote')}
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={sendTest}
              disabled={!urlValid || issues.length > 0 || send.status === 'sending'}
              className="du-btn du-btn-primary disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Send2 size={16} variant="Bold" aria-hidden="true" className="rtl:scale-x-[-1]" />
              {send.status === 'sending' ? t('webhook.sending') : t('webhook.sendTest')}
            </button>
            <p role="status" className="text-xs">
              {urlError ? (
                <span className="text-[#f27474]">{t('webhook.invalidUrl')}</span>
              ) : send.status === 'sent' ? (
                <span className="text-[#46d984]">{t('webhook.delivered')}</span>
              ) : send.status === 'error' ? (
                <span className="text-[#f27474]">{send.message}</span>
              ) : null}
            </p>
          </div>
        </div>
      </div>

      <div className="space-y-4">
        <ChatFrame channel="events">
          <ChatMessage
            now={now}
            name={draft.username.trim() || t('webhook.fallbackAuthor')}
            avatar={avatar}
            nameColor="#ffffff"
            badge="APP"
          >
            {draft.content.trim() ? (
              <DiscordMarkdown source={draft.content} now={now} />
            ) : (
              <p className="text-sm text-white/35">{t('webhook.nothingToSend')}</p>
            )}
          </ChatMessage>
        </ChatFrame>
        <JsonPanel value={payload} label="webhook.json" />
      </div>
    </div>
  );
}
