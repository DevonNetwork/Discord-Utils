'use client';

import { useId, useMemo, useState, type ReactNode } from 'react';
import { useT } from 'next-i18next/client';
import {
  buildWebhookPayload,
  MESSAGE_CONTENT_LIMIT,
  validateWebhook,
  WEBHOOK_USERNAME_LIMIT,
  type WebhookDraft,
} from '@/lib/discord-payloads';
import { buildWebhookAvatarUrl } from '@/lib/discord-webhook';
import { ChatFrame, ChatMessage, CONTROL_CLASS, useNow } from '@/components/landing/discord-chat';
import { DiscordMarkdown } from '@/components/landing/discord-markdown-view';
import { Field, JsonPanel, ValidationStatus } from '@/components/landing/builders/builder-ui';
import { DiscordTextEditor } from '@/components/ui/discord-text-editor';
import { useWebhookSender, WebhookDestinationField, WebhookSendActions } from './webhook-sender';

const DISCORD_DEFAULT_AVATAR = 'https://cdn.discordapp.com/embed/avatars/0.png';

const INITIAL_DRAFT: WebhookDraft = {
  username: '',
  avatarUrl: '',
  content:
    '**Game night** starts <t:1795633200:R> 🎮\nBring snacks. ||Winner picks the next game.||',
};

function Panel({ title, children }: { title: string; children: ReactNode }) {
  const headingId = useId();
  return (
    <section aria-labelledby={headingId} className="space-y-4 rounded-xl bg-[#121318] p-5">
      <h2 id={headingId} className="text-base font-medium tracking-[-0.01em] text-white">
        {title}
      </h2>
      {children}
    </section>
  );
}

export function WebhooksWorkspace() {
  const { t } = useT('builders');
  const now = useNow();
  const sender = useWebhookSender();
  const [draft, setDraft] = useState<WebhookDraft>(INITIAL_DRAFT);

  const update = (patch: Partial<WebhookDraft>) =>
    setDraft((current) => ({ ...current, ...patch }));

  const issues = useMemo(() => validateWebhook(draft), [draft]);
  const payload = useMemo(() => buildWebhookPayload(draft), [draft]);

  const customAvatar = draft.avatarUrl.trim();
  const webhookAvatar = sender.info ? buildWebhookAvatarUrl(sender.info) : null;
  const previewAvatar =
    customAvatar && /^https?:\/\//i.test(customAvatar)
      ? customAvatar
      : (webhookAvatar ?? DISCORD_DEFAULT_AVATAR);
  const previewName = draft.username.trim() || sender.info?.name || t('webhook.fallbackAuthor');

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <div className="space-y-6">
        <Panel title={t('webhookTool.destinationHeading')}>
          <WebhookDestinationField sender={sender} />
        </Panel>

        <Panel title={t('webhookTool.messageHeading')}>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              id="webhook-username"
              label={t('webhook.username')}
              hint={`${draft.username.trim().length}/${WEBHOOK_USERNAME_LIMIT}`}
            >
              <input
                id="webhook-username"
                value={draft.username}
                placeholder={t('webhookTool.usernamePlaceholder')}
                onChange={(event) => update({ username: event.target.value })}
                className={CONTROL_CLASS}
              />
            </Field>
            <Field id="webhook-avatar" label={t('webhook.avatarUrl')}>
              <input
                id="webhook-avatar"
                dir={draft.avatarUrl ? 'ltr' : undefined}
                type="url"
                placeholder={t('webhookTool.avatarPlaceholder')}
                value={draft.avatarUrl}
                onChange={(event) => update({ avatarUrl: event.target.value })}
                className={CONTROL_CLASS}
              />
            </Field>
          </div>
          <p className="-mt-1 text-[12px] text-white/40">{t('webhookTool.identityHint')}</p>

          <Field
            id="webhook-content"
            label={t('webhook.content')}
            hint={`${draft.content.length}/${MESSAGE_CONTENT_LIMIT}`}
          >
            <DiscordTextEditor
              id="webhook-content"
              label={t('webhook.content')}
              rows={6}
              value={draft.content}
              onChange={(content) => update({ content })}
            />
          </Field>

          <ValidationStatus issues={issues} />
        </Panel>

        <Panel title={t('webhookTool.sendHeading')}>
          <WebhookSendActions sender={sender} message={{ payload, issues }} />
        </Panel>
      </div>

      <div className="space-y-6 lg:sticky lg:top-6">
        <ChatFrame channel="events">
          <ChatMessage
            now={now}
            name={previewName}
            avatar={previewAvatar}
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

        <JsonPanel value={payload} label="webhook.json" collapsible />
      </div>
    </div>
  );
}
