'use client';

import { useEffect, useId, useState } from 'react';
import Image from 'next/image';
import type { DiscordWebhookInfo } from '@discord-utils/shared';
import { Send2 } from 'iconsax-reactjs';
import { Eye, EyeOff, Trash2, TriangleAlert } from 'lucide-react';
import { useT } from 'next-i18next/client';
import type { LocalMediaReference, ValidationIssue } from '@/lib/discord-payloads';
import {
  buildWebhookAvatarUrl,
  deleteWebhookMessage,
  executeWebhook,
  fetchWebhookInfo,
  normalizeWebhookUrl,
  WebhookRequestError,
  type WebhookAttachment,
} from '@/lib/discord-webhook';
import { CONTROL_CLASS, LABEL_CLASS } from '@/components/landing/discord-chat';

const LOOKUP_DEBOUNCE_MS = 350;

type LookupStatus = 'idle' | 'invalid' | 'checking' | 'found' | 'not_found' | 'error';

interface LookupResult {
  url: string;
  status: 'found' | 'not_found' | 'error';
  info: DiscordWebhookInfo | null;
}

type SendState =
  | { status: 'idle' }
  | { status: 'sending' }
  | { status: 'sent'; messageId: string }
  | { status: 'deleting'; messageId: string }
  | { status: 'deleted' }
  | { status: 'error'; message: string; messageId: string | null };

export interface WebhookMessageInput {
  payload: Record<string, unknown>;
  issues: readonly ValidationIssue[];
  media?: readonly LocalMediaReference[];
  interactive?: boolean;
}

export function useWebhookSender() {
  const { t } = useT('builders');
  const [rawUrl, setRawUrl] = useState('');
  const [lookup, setLookup] = useState<LookupResult | null>(null);
  const [silent, setSilent] = useState(false);
  const [send, setSend] = useState<SendState>({ status: 'idle' });

  const url = normalizeWebhookUrl(rawUrl);
  let lookupStatus: LookupStatus;
  if (!rawUrl.trim()) lookupStatus = 'idle';
  else if (!url) lookupStatus = 'invalid';
  else if (lookup?.url === url) lookupStatus = lookup.status;
  else lookupStatus = 'checking';
  const info = lookupStatus === 'found' ? (lookup?.info ?? null) : null;

  useEffect(() => {
    if (!url) return;
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      fetchWebhookInfo(url, controller.signal)
        .then((found) => setLookup({ url, status: 'found', info: found }))
        .catch((caught: unknown) => {
          if (controller.signal.aborted) return;
          const notFound = caught instanceof WebhookRequestError && caught.kind === 'not_found';
          setLookup({ url, status: notFound ? 'not_found' : 'error', info: null });
        });
    }, LOOKUP_DEBOUNCE_MS);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [url]);

  function describeError(caught: unknown): string {
    if (!(caught instanceof WebhookRequestError)) return t('sender.networkError');
    switch (caught.kind) {
      case 'not_found':
        return t('sender.notFound');
      case 'rate_limited':
        return caught.retryAfterSeconds !== null
          ? t('sender.rateLimited', { seconds: caught.retryAfterSeconds })
          : t('sender.rateLimitedShort');
      case 'rejected':
        return t('sender.rejected', { status: caught.status ?? 400 });
      case 'network':
        return t('sender.networkError');
    }
  }

  async function sendMessage(input: WebhookMessageInput): Promise<void> {
    if (!url || input.issues.length > 0) return;
    setSend({ status: 'sending' });
    try {
      const attachments: WebhookAttachment[] = await Promise.all(
        (input.media ?? []).map(async (item) => ({
          filename: item.filename,
          blob: await (await fetch(item.url)).blob(),
        })),
      );
      const message = await executeWebhook(url, input.payload, { attachments, silent });
      setSend({ status: 'sent', messageId: message.id });
    } catch (caught: unknown) {
      setSend({ status: 'error', message: describeError(caught), messageId: null });
    }
  }

  async function deleteSentMessage(): Promise<void> {
    if (!url || send.status !== 'sent') return;
    const { messageId } = send;
    setSend({ status: 'deleting', messageId });
    try {
      await deleteWebhookMessage(url, messageId);
      setSend({ status: 'deleted' });
    } catch {
      setSend({ status: 'error', message: t('sender.deleteFailed'), messageId });
    }
  }

  function changeUrl(next: string): void {
    setRawUrl(next);
    setSend({ status: 'idle' });
  }

  return {
    rawUrl,
    changeUrl,
    url,
    lookupStatus,
    info,
    silent,
    setSilent,
    send,
    sendMessage,
    deleteSentMessage,
  };
}

export type WebhookSender = ReturnType<typeof useWebhookSender>;

export function WebhookDestinationField({ sender }: { sender: WebhookSender }) {
  const { t } = useT('builders');
  const inputId = useId();
  const noteId = useId();
  const [revealed, setRevealed] = useState(false);

  return (
    <div className="space-y-2">
      <label htmlFor={inputId} className={LABEL_CLASS}>
        {t('sender.urlLabel')}
      </label>
      <div dir="ltr" className="relative">
        <input
          id={inputId}
          dir="ltr"
          type={revealed ? 'text' : 'password'}
          autoComplete="off"
          spellCheck={false}
          placeholder={t('sender.urlPlaceholder')}
          value={sender.rawUrl}
          onChange={(event) => sender.changeUrl(event.target.value)}
          aria-invalid={sender.lookupStatus === 'invalid' || sender.lookupStatus === 'not_found'}
          aria-describedby={noteId}
          className={`${CONTROL_CLASS} pe-11 font-mono text-sm`}
        />
        <button
          type="button"
          onClick={() => setRevealed((current) => !current)}
          aria-label={revealed ? t('sender.hideUrl') : t('sender.showUrl')}
          aria-pressed={revealed}
          className="absolute inset-y-0 end-0 flex w-11 cursor-pointer items-center justify-center rounded-e-md text-[#80848e] transition-colors hover:text-[#f2f3f5]"
        >
          {revealed ? (
            <EyeOff aria-hidden="true" size={16} />
          ) : (
            <Eye aria-hidden="true" size={16} />
          )}
        </button>
      </div>

      <WebhookIdentity sender={sender} />

      <p id={noteId} className="text-[11.5px] leading-relaxed text-white/40">
        {t('sender.privacyNote')}
      </p>
    </div>
  );
}

function WebhookIdentity({ sender }: { sender: WebhookSender }) {
  const { t } = useT('builders');
  const { lookupStatus, info } = sender;

  if (lookupStatus === 'idle') return null;

  if (lookupStatus === 'found' && info) {
    const avatar = buildWebhookAvatarUrl(info);
    return (
      <div role="status" className="flex items-center gap-3 rounded-lg bg-[#19191d] px-3 py-2.5">
        {avatar ? (
          <Image
            src={avatar}
            alt=""
            width={32}
            height={32}
            unoptimized
            className="size-8 shrink-0 rounded-full"
          />
        ) : (
          <span
            aria-hidden="true"
            className="flex size-8 shrink-0 items-center justify-center rounded-full bg-[#5865f2] text-xs font-semibold text-white"
          >
            {(info.name ?? '?').slice(0, 1).toUpperCase()}
          </span>
        )}
        <div className="min-w-0">
          <p className="truncate text-sm font-medium text-[#f2f3f5]">
            {t('sender.postsAs', { name: info.name ?? t('sender.unnamed') })}
          </p>
          {info.channel_id ? (
            <p dir="ltr" className="truncate font-mono text-[11.5px] text-[#949ba4] rtl:text-end">
              {t('sender.channel', { id: info.channel_id })}
            </p>
          ) : null}
        </div>
      </div>
    );
  }

  const tone = lookupStatus === 'checking' ? 'text-[#949ba4]' : 'text-[#f27474]';
  const text = {
    checking: t('sender.checking'),
    invalid: t('sender.invalidUrl'),
    not_found: t('sender.notFound'),
    error: t('sender.lookupFailed'),
    found: '',
  }[lookupStatus];

  return (
    <p role="status" className={`text-xs ${tone}`}>
      {text}
    </p>
  );
}

export function WebhookSendActions({
  sender,
  message,
}: {
  sender: WebhookSender;
  message: WebhookMessageInput;
}) {
  const { t } = useT('builders');
  const silentId = useId();
  const { send, lookupStatus } = sender;
  const mediaCount = message.media?.length ?? 0;
  const blocked = message.issues.length > 0;
  const canSend =
    sender.url !== null &&
    lookupStatus !== 'not_found' &&
    lookupStatus !== 'invalid' &&
    !blocked &&
    send.status !== 'sending' &&
    send.status !== 'deleting';

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-4">
        <div className="min-w-0">
          <p id={silentId} className="text-sm font-medium text-[#f2f3f5]">
            {t('sender.silent')}
          </p>
          <p className="text-[12.5px] text-[#867e8e]">{t('sender.silentHint')}</p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={sender.silent}
          aria-labelledby={silentId}
          onClick={() => sender.setSilent(!sender.silent)}
          className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors duration-150 active:scale-[0.97] ${
            sender.silent ? 'bg-[#23a55a]' : 'bg-[#2b2d36]'
          }`}
        >
          <span
            aria-hidden="true"
            className={`inline-block size-4 rounded-full bg-white shadow-[0_1px_2px_rgba(0,0,0,0.4)] transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
              sender.silent
                ? 'translate-x-6 rtl:-translate-x-6'
                : 'translate-x-1 rtl:-translate-x-1'
            }`}
          />
        </button>
      </div>

      {message.interactive ? (
        <p className="flex items-start gap-2.5 rounded-lg bg-[#f0b232]/10 px-3.5 py-2.5 text-[13px] leading-relaxed text-[#f5e6c4]">
          <TriangleAlert
            aria-hidden="true"
            size={16}
            className="mt-[3px] shrink-0 text-[#f0b232]"
          />
          <span>{t('sender.interactiveWarning')}</span>
        </p>
      ) : null}

      {mediaCount > 0 ? (
        <p className="text-[12.5px] text-[#949ba4]">
          {t('sender.attachments', { count: mediaCount })}
        </p>
      ) : null}

      <div className="flex flex-wrap items-center gap-2.5">
        <button
          type="button"
          onClick={() => void sender.sendMessage(message)}
          disabled={!canSend}
          className="du-btn du-btn-primary du-btn-lg"
        >
          <Send2 size={16} variant="Bold" aria-hidden="true" className="rtl:scale-x-[-1]" />
          {send.status === 'sending' ? t('sender.sending') : t('sender.send')}
        </button>

        {send.status === 'sent' || send.status === 'deleting' ? (
          <button
            type="button"
            onClick={() => void sender.deleteSentMessage()}
            disabled={send.status === 'deleting'}
            className="du-btn du-btn-neutral du-btn-lg"
          >
            <Trash2 size={15} aria-hidden="true" />
            {send.status === 'deleting' ? t('sender.deleting') : t('sender.deleteSent')}
          </button>
        ) : null}
      </div>

      <p role="status" aria-live="polite" className="text-[13px] empty:hidden">
        {blocked && sender.url ? (
          <span className="text-[#949ba4]">{t('sender.fixIssues')}</span>
        ) : send.status === 'sent' ? (
          <span className="text-[#46d984]">{t('sender.sent')}</span>
        ) : send.status === 'deleted' ? (
          <span className="text-[#46d984]">{t('sender.deleted')}</span>
        ) : send.status === 'error' ? (
          <span className="text-[#f27474]">{send.message}</span>
        ) : null}
      </p>
    </div>
  );
}

export function WebhookSenderPanel(message: WebhookMessageInput) {
  const { t } = useT('builders');
  const sender = useWebhookSender();
  const headingId = useId();

  return (
    <section aria-labelledby={headingId} className="space-y-4 rounded-xl bg-[#121318] p-5">
      <h2 id={headingId} className="text-base font-medium tracking-[-0.01em] text-white">
        {t('sender.heading')}
      </h2>
      <WebhookDestinationField sender={sender} />
      <WebhookSendActions sender={sender} message={message} />
    </section>
  );
}
