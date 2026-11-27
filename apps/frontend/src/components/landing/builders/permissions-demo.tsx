'use client';

import { useMemo, useState } from 'react';
import { useT } from 'next-i18next/client';
import {
  buildBotInviteUrl,
  computePermissions,
  decodePermissions,
  parsePermissionBitfield,
  PERMISSION_FLAGS,
  PERMISSION_GROUPS,
} from '@/lib/discord-permissions';
import {
  ChatFrame,
  ChatMessage,
  CONTROL_CLASS,
  CopyButton,
  useNow,
} from '@/components/landing/discord-chat';
import { DiscordMarkdown } from '@/components/landing/discord-markdown-view';
import { BOT_AUTHOR, Field } from '@/components/landing/builders/builder-ui';

const INITIAL_KEYS = ['VIEW_CHANNEL', 'SEND_MESSAGES', 'EMBED_LINKS', 'READ_MESSAGE_HISTORY'];
const CLIENT_ID_PATTERN = /^\d{17,20}$/;
const FEATURED_KEYS = new Set([
  'ADMINISTRATOR',
  'VIEW_CHANNEL',
  'MANAGE_CHANNELS',
  'MANAGE_GUILD',
  'MANAGE_ROLES',
  'MANAGE_WEBHOOKS',
  'VIEW_AUDIT_LOG',
  'KICK_MEMBERS',
  'BAN_MEMBERS',
  'MODERATE_MEMBERS',
  'MANAGE_MESSAGES',
  'SEND_MESSAGES',
  'EMBED_LINKS',
  'ATTACH_FILES',
  'READ_MESSAGE_HISTORY',
  'MENTION_EVERYONE',
  'ADD_REACTIONS',
  'USE_APPLICATION_COMMANDS',
  'CONNECT',
  'SPEAK',
  'MUTE_MEMBERS',
  'MOVE_MEMBERS',
]);
const FEATURED_FLAGS = PERMISSION_FLAGS.filter((flag) => FEATURED_KEYS.has(flag.key));
const FEATURED_GROUPS = PERMISSION_GROUPS.filter((group) =>
  FEATURED_FLAGS.some((flag) => flag.group === group),
);

export function PermissionsDemo() {
  const { t } = useT('builders');
  const now = useNow();
  const [selected, setSelected] = useState<ReadonlySet<string>>(() => new Set(INITIAL_KEYS));
  const [rawBitfield, setRawBitfield] = useState<string | null>(null);
  const [clientId, setClientId] = useState('');

  const computed = useMemo(() => computePermissions(selected), [selected]);
  const typedValue = rawBitfield === null ? null : parsePermissionBitfield(rawBitfield);
  const value = rawBitfield === null ? computed : (typedValue ?? computed);
  const bitfieldError = rawBitfield !== null && rawBitfield.trim() !== '' && typedValue === null;

  const toggle = (key: string) => {
    setRawBitfield(null);
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const onBitfieldChange = (input: string) => {
    const digits = input.replace(/[^\d]/g, '');
    setRawBitfield(digits);
    const parsed = parsePermissionBitfield(digits);
    if (parsed !== null) {
      setSelected(new Set(decodePermissions(parsed).flags.map((flag) => flag.key)));
    }
  };

  const inviteUrl = CLIENT_ID_PATTERN.test(clientId) ? buildBotInviteUrl(clientId, value) : null;
  const activeKeys = new Set(decodePermissions(value).flags.map((flag) => flag.key));

  const permissionSummary = useMemo(() => {
    const decoded = decodePermissions(value);
    if (decoded.value === 0n) {
      return t('permissions.zeroSummary');
    }

    const isAdmin = decoded.flags.some((flag) => flag.key === 'ADMINISTRATOR');
    const lines = [
      t('permissions.summaryHeader', {
        value: decoded.value.toString(),
        count: decoded.flags.length,
      }),
      ...decoded.flags.map((flag) => {
        const flagLabel = t(`permissions.flags.${flag.key}.label`, { defaultValue: flag.label });
        const flagDescription = t(`permissions.flags.${flag.key}.description`, {
          defaultValue: flag.description,
        });
        return `- ${flag.dangerous ? '⚠️' : '✅'} **${flagLabel}**: ${flagDescription}`;
      }),
    ];
    if (decoded.unknownBits !== 0n) {
      lines.push(t('permissions.unknownBitsNote', { bits: decoded.unknownBits.toString() }));
    }
    if (isAdmin) {
      lines.push(t('permissions.adminWarning'));
    }
    return lines.join('\n');
  }, [t, value]);

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)]">
      <div className="space-y-5">
        <Field id="permissions-bitfield" label={t('permissions.bitfield')}>
          <input
            id="permissions-bitfield"
            dir="ltr"
            inputMode="numeric"
            autoComplete="off"
            value={rawBitfield ?? computed.toString()}
            onChange={(event) => onBitfieldChange(event.target.value)}
            aria-invalid={bitfieldError}
            className={`${CONTROL_CLASS} font-mono`}
          />
        </Field>
        {bitfieldError ? (
          <p className="-mt-3 text-xs text-[#f27474]">{t('permissions.bitfieldError')}</p>
        ) : null}

        {FEATURED_GROUPS.map((group) => (
          <fieldset key={group}>
            <legend className="text-xs font-medium text-white/50">
              {t(`permissions.groups.${group}`, { defaultValue: group })}
            </legend>
            <div className="mt-2 flex flex-wrap gap-2">
              {FEATURED_FLAGS.filter((flag) => flag.group === group).map((flag) => {
                const on = activeKeys.has(flag.key);
                const flagLabel = t(`permissions.flags.${flag.key}.label`, {
                  defaultValue: flag.label,
                });
                const flagDescription = t(`permissions.flags.${flag.key}.description`, {
                  defaultValue: flag.description,
                });
                return (
                  <button
                    key={flag.key}
                    type="button"
                    aria-pressed={on}
                    title={flagDescription}
                    onClick={() => toggle(flag.key)}
                    className={`flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs transition-colors ${
                      on
                        ? flag.dangerous
                          ? 'bg-[#f23f43]/15 text-[#f8a5a7]'
                          : 'bg-[#5865f2]/20 text-[#aab1ff]'
                        : 'bg-[#19191d] text-white/60 hover:bg-[#222228] hover:text-white'
                    }`}
                  >
                    {flag.dangerous ? (
                      <span aria-hidden="true" className="size-1.5 rounded-full bg-[#f23f43]" />
                    ) : null}
                    {flagLabel}
                  </button>
                );
              })}
            </div>
          </fieldset>
        ))}
        <p className="flex items-center gap-1.5 text-[11px] text-white/40">
          <span aria-hidden="true" className="size-1.5 rounded-full bg-[#f23f43]" />
          {t('permissions.sensitiveHint')}
        </p>

        <Field id="permissions-client-id" label={t('permissions.clientIdLabel')}>
          <input
            id="permissions-client-id"
            dir="ltr"
            inputMode="numeric"
            autoComplete="off"
            placeholder="123456789012345678"
            value={clientId}
            onChange={(event) => setClientId(event.target.value.replace(/[^\d]/g, ''))}
            className={`${CONTROL_CLASS} font-mono`}
          />
        </Field>
        {inviteUrl ? (
          <div className="flex items-center justify-between gap-3 rounded-md bg-[#19191d] px-3.5 py-2.5">
            <code dir="ltr" className="truncate font-mono text-xs text-[#aab1ff]">
              {inviteUrl}
            </code>
            <CopyButton value={inviteUrl} label={t('permissions.copyInviteLink')} />
          </div>
        ) : null}
      </div>

      <ChatFrame channel="bot-commands" className="h-full">
        <ChatMessage now={now}>
          <div dir="ltr" className="text-start">
            <DiscordMarkdown source={`/permissions value:${value.toString()}`} now={now} />
          </div>
        </ChatMessage>
        <ChatMessage
          now={now}
          name={BOT_AUTHOR.name}
          avatar={BOT_AUTHOR.avatar}
          nameColor="#ffffff"
          badge="APP"
        >
          <DiscordMarkdown source={permissionSummary} now={now} />
        </ChatMessage>
      </ChatFrame>
    </div>
  );
}
