'use client';

import { useEffect, useId, useState } from 'react';
import {
  DiscordWebhookUrlSchema,
  QuestMentionSchema,
  type QuestMention,
  type QuestMentionType,
  type QuestWebhookSettings,
} from '@discord-utils/shared';
import { TriangleAlert } from 'lucide-react';
import { useT } from 'next-i18next/client';
import {
  ApiClientError,
  fetchQuestWebhookSettings,
  removeQuestWebhook,
  saveQuestWebhook,
} from '@/lib/api-client';

type LoadState =
  { status: 'loading' } | { status: 'error' } | { status: 'ready'; settings: QuestWebhookSettings };

interface Notice {
  tone: 'success' | 'error';
  text: string;
}

const MENTION_TYPES: QuestMentionType[] = ['none', 'everyone', 'here', 'user', 'role'];

function isSameMention(left: QuestMention, right: QuestMention): boolean {
  return left.type === right.type && (left.id ?? null) === (right.id ?? null);
}

export function QuestNotificationPanel() {
  const { t } = useT('dashboard');
  const headingId = useId();
  const inputId = useId();
  const hintId = useId();
  const mentionId = useId();
  const mentionValueId = useId();

  const [state, setState] = useState<LoadState>({ status: 'loading' });
  const [reloadKey, setReloadKey] = useState(0);
  const [isEditing, setIsEditing] = useState(false);
  const [draftUrl, setDraftUrl] = useState('');
  const [draftMention, setDraftMention] = useState<QuestMention>({ type: 'none', id: null });
  const [mentionIdDraft, setMentionIdDraft] = useState('');
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [mentionError, setMentionError] = useState<string | null>(null);
  const [pending, setPending] = useState<'save' | 'remove' | 'mention' | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    let cancelled = false;

    async function load(): Promise<void> {
      try {
        const settings = await fetchQuestWebhookSettings(undefined, controller.signal);
        if (!cancelled) {
          setState({ status: 'ready', settings });
        }
      } catch (error: unknown) {
        if (cancelled || (error instanceof DOMException && error.name === 'AbortError')) {
          return;
        }
        setState({ status: 'error' });
      }
    }

    void load();

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [reloadKey]);

  const settings = state.status === 'ready' ? state.settings : null;
  const isConfigured = Boolean(settings?.maskedWebhookUrl);
  const showUrlForm = isEditing || !isConfigured;
  const savedMention: QuestMention = settings?.mention ?? { type: 'none', id: null };
  const mentionDirty = !isSameMention(draftMention, savedMention);

  function applySettings(nextSettings: QuestWebhookSettings): void {
    setState({ status: 'ready', settings: nextSettings });
    setDraftMention(nextSettings.mention);
    setMentionIdDraft(nextSettings.mention.id ?? '');
  }

  async function handleSaveUrl(): Promise<void> {
    const parsedUrl = DiscordWebhookUrlSchema.safeParse(draftUrl);
    if (!parsedUrl.success) {
      setFieldError(t('settings.notifications.invalidUrl'));
      return;
    }

    const parsedMention = QuestMentionSchema.safeParse(draftMention);
    if (!parsedMention.success) {
      setFieldError(t('settings.notifications.mention.idRequired'));
      return;
    }

    setFieldError(null);
    setPending('save');
    setNotice(null);

    try {
      const nextSettings = await saveQuestWebhook(parsedUrl.data, parsedMention.data);
      applySettings(nextSettings);
      setDraftUrl('');
      setIsEditing(false);
      setNotice({ tone: 'success', text: t('settings.notifications.savedNotice') });
    } catch (error: unknown) {
      const message =
        error instanceof ApiClientError ? error.message : t('settings.notifications.saveError');
      setNotice({ tone: 'error', text: message });
    } finally {
      setPending(null);
    }
  }

  async function handleSaveMention(): Promise<void> {
    const parsedMention = QuestMentionSchema.safeParse(draftMention);
    if (!parsedMention.success) {
      setMentionError(t('settings.notifications.mention.idRequired'));
      return;
    }

    setMentionError(null);
    setPending('mention');
    setNotice(null);

    try {
      const nextSettings = await saveQuestWebhook(undefined, parsedMention.data);
      applySettings(nextSettings);
      setNotice({ tone: 'success', text: t('settings.notifications.mention.saved') });
    } catch (error: unknown) {
      const message =
        error instanceof ApiClientError ? error.message : t('settings.notifications.mention.error');
      setNotice({ tone: 'error', text: message });
    } finally {
      setPending(null);
    }
  }

  async function handleRemove(): Promise<void> {
    setPending('remove');
    setNotice(null);

    try {
      const nextSettings = await removeQuestWebhook();
      applySettings(nextSettings);
      setIsEditing(false);
      setDraftUrl('');
      setNotice({ tone: 'success', text: t('settings.notifications.removedNotice') });
    } catch (error: unknown) {
      const message =
        error instanceof ApiClientError ? error.message : t('settings.notifications.removeError');
      setNotice({ tone: 'error', text: message });
    } finally {
      setPending(null);
    }
  }

  function handleMentionTypeChange(nextType: QuestMentionType): void {
    setDraftMention((current) => ({
      type: nextType,
      id: nextType === 'user' || nextType === 'role' ? (current.id ?? null) : null,
    }));
    setMentionError(null);
  }

  const mentionControls = (
    <div className="space-y-2">
      <label htmlFor={mentionId} className="block text-[13px] font-medium text-white">
        {t('settings.notifications.mention.label')}
      </label>
      <div className="flex flex-col gap-2 sm:flex-row">
        <select
          id={mentionId}
          value={draftMention.type}
          onChange={(event) => handleMentionTypeChange(event.target.value as QuestMentionType)}
          className="rounded-lg border border-[#2b2d36] bg-[#0d0e12] px-3 py-2 text-sm text-white focus:border-[#5865f2] focus:outline-none"
        >
          {MENTION_TYPES.map((type) => (
            <option key={type} value={type}>
              {t(`settings.notifications.mention.${type}`)}
            </option>
          ))}
        </select>
        {draftMention.type === 'user' || draftMention.type === 'role' ? (
          <input
            id={mentionValueId}
            type="text"
            inputMode="numeric"
            dir="ltr"
            autoComplete="off"
            value={mentionIdDraft}
            onChange={(event) => {
              setMentionIdDraft(event.target.value);
              setDraftMention((current) => ({ ...current, id: event.target.value.trim() || null }));
              setMentionError(null);
            }}
            placeholder={t('settings.notifications.mention.idPlaceholder')}
            aria-label={t('settings.notifications.mention.idLabel')}
            className="min-w-0 flex-1 rounded-lg border border-[#2b2d36] bg-[#0d0e12] px-3 py-2 text-sm text-white placeholder:text-[#5f5a66] focus:border-[#5865f2] focus:outline-none"
          />
        ) : null}
        {isConfigured && !showUrlForm ? (
          <button
            type="button"
            onClick={() => {
              void handleSaveMention();
            }}
            disabled={pending !== null || !mentionDirty}
            className="rounded-lg bg-[#2b2d36] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#34363f] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {pending === 'mention'
              ? t('settings.notifications.mention.saving')
              : t('settings.notifications.mention.save')}
          </button>
        ) : null}
      </div>
      {mentionError ? (
        <p role="alert" className="text-xs text-[#f5b8b8]">
          {mentionError}
        </p>
      ) : null}
    </div>
  );

  return (
    <section aria-labelledby={headingId} className="rounded-xl bg-[#121318] p-5">
      <h2 id={headingId} className="text-base font-medium text-white">
        {t('settings.notifications.heading')}
      </h2>
      <p className="mt-1 text-sm leading-relaxed text-[#867e8e]">
        {t('settings.notifications.description')}
      </p>

      {state.status === 'loading' ? (
        <p className="mt-4 text-sm text-[#867e8e]">{t('settings.notifications.loading')}</p>
      ) : null}

      {state.status === 'error' ? (
        <div className="mt-4 space-y-3">
          <p role="alert" className="text-sm text-[#f5b8b8]">
            {t('settings.notifications.loadError')}
          </p>
          <button
            type="button"
            onClick={() => {
              setState({ status: 'loading' });
              setReloadKey((key) => key + 1);
            }}
            className="rounded-lg bg-[#2b2d36] px-3 py-1.5 text-sm font-medium text-white transition-colors hover:bg-[#34363f]"
          >
            {t('settings.notifications.retry')}
          </button>
        </div>
      ) : null}

      {settings ? (
        <div className="mt-4 space-y-4">
          {settings.disabledReason ? (
            <div className="flex items-start gap-2.5 rounded-lg bg-[#f0b232]/10 px-3.5 py-2.5 text-[13px] leading-relaxed text-[#f5e6c4]">
              <TriangleAlert
                aria-hidden="true"
                size={16}
                strokeWidth={2}
                className="mt-[3px] shrink-0 text-[#f0b232]"
              />
              <span>{settings.disabledReason}</span>
            </div>
          ) : null}

          {isConfigured ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-[#0d0e12] px-3.5 py-2.5">
              <div className="min-w-0">
                <p className="text-[13px] font-medium text-white">
                  {settings.enabled
                    ? t('settings.notifications.statusOn')
                    : t('settings.notifications.statusOff')}
                </p>
                <p className="mt-0.5 truncate font-mono text-xs text-[#867e8e]">
                  {settings.maskedWebhookUrl}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setIsEditing((value) => !value);
                    setFieldError(null);
                  }}
                  className="rounded-lg bg-[#2b2d36] px-3 py-1.5 text-sm font-medium text-white transition-colors hover:bg-[#34363f]"
                >
                  {isEditing
                    ? t('settings.notifications.cancel')
                    : t('settings.notifications.replace')}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    void handleRemove();
                  }}
                  disabled={pending !== null}
                  className="rounded-lg bg-[#2b2d36] px-3 py-1.5 text-sm font-medium text-[#f5b8b8] transition-colors hover:bg-[#34363f] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {pending === 'remove'
                    ? t('settings.notifications.removing')
                    : t('settings.notifications.remove')}
                </button>
              </div>
            </div>
          ) : null}

          {showUrlForm ? (
            <div className="space-y-2">
              <label htmlFor={inputId} className="block text-[13px] font-medium text-white">
                {t('settings.notifications.urlLabel')}
              </label>
              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  id={inputId}
                  type="url"
                  inputMode="url"
                  dir="ltr"
                  autoComplete="off"
                  spellCheck={false}
                  value={draftUrl}
                  onChange={(event) => {
                    setDraftUrl(event.target.value);
                    setFieldError(null);
                  }}
                  placeholder={t('settings.notifications.urlPlaceholder')}
                  aria-invalid={fieldError !== null}
                  aria-describedby={fieldError ? `${hintId} ${inputId}-error` : hintId}
                  className="min-w-0 flex-1 rounded-lg border border-[#2b2d36] bg-[#0d0e12] px-3 py-2 text-sm text-white placeholder:text-[#5f5a66] focus:border-[#5865f2] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => {
                    void handleSaveUrl();
                  }}
                  disabled={pending !== null || draftUrl.trim().length === 0}
                  className="rounded-lg bg-[#5865f2] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#4752c4] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {pending === 'save'
                    ? t('settings.notifications.saving')
                    : t('settings.notifications.save')}
                </button>
              </div>
              {fieldError ? (
                <p id={`${inputId}-error`} role="alert" className="text-xs text-[#f5b8b8]">
                  {fieldError}
                </p>
              ) : null}
              <p id={hintId} className="text-xs leading-relaxed text-[#867e8e]">
                {t('settings.notifications.hint')}
              </p>
              {mentionControls}
            </div>
          ) : (
            mentionControls
          )}

          {notice ? (
            <p
              role="status"
              aria-live="polite"
              className={`text-[13px] ${notice.tone === 'success' ? 'text-[#57f287]' : 'text-[#f5b8b8]'}`}
            >
              {notice.text}
            </p>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
