'use client';

import { useMemo, useState } from 'react';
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

function describePermissions(value: bigint): string {
  const decoded = decodePermissions(value);
  if (decoded.value === 0n) {
    return 'Bitfield `0` grants **no permissions**. The bot can only see what @everyone can.';
  }

  const isAdmin = decoded.flags.some((flag) => flag.key === 'ADMINISTRATOR');
  const lines = [
    `**Bitfield** \`${decoded.value.toString()}\` grants ${decoded.flags.length} permission${decoded.flags.length === 1 ? '' : 's'}:`,
    ...decoded.flags.map(
      (flag) => `- ${flag.dangerous ? '⚠️' : '✅'} **${flag.label}**: ${flag.description}`,
    ),
  ];
  if (decoded.unknownBits !== 0n) {
    lines.push(`-# Also sets bits outside this list: \`${decoded.unknownBits.toString()}\``);
  }
  if (isAdmin) {
    lines.push(
      '> ⚠️ **Administrator** overrides everything above. Only give it to bots you fully trust.',
    );
  }
  return lines.join('\n');
}

export function PermissionsDemo() {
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

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)]">
      <div className="space-y-5">
        <Field id="permissions-bitfield" label="Bitfield">
          <input
            id="permissions-bitfield"
            inputMode="numeric"
            autoComplete="off"
            value={rawBitfield ?? computed.toString()}
            onChange={(event) => onBitfieldChange(event.target.value)}
            aria-invalid={bitfieldError}
            className={`${CONTROL_CLASS} font-mono`}
          />
        </Field>
        {bitfieldError ? (
          <p className="-mt-3 text-xs text-[#f27474]">Use a whole number that fits in 64 bits.</p>
        ) : null}

        {PERMISSION_GROUPS.map((group) => (
          <fieldset key={group}>
            <legend className="text-xs font-medium text-white/50">{group}</legend>
            <div className="mt-2 flex flex-wrap gap-2">
              {PERMISSION_FLAGS.filter((flag) => flag.group === group).map((flag) => {
                const on = activeKeys.has(flag.key);
                return (
                  <button
                    key={flag.key}
                    type="button"
                    aria-pressed={on}
                    title={flag.description}
                    onClick={() => toggle(flag.key)}
                    className={`flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs transition-colors outline-none ${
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
                    {flag.label}
                  </button>
                );
              })}
            </div>
          </fieldset>
        ))}
        <p className="flex items-center gap-1.5 text-[11px] text-white/40">
          <span aria-hidden="true" className="size-1.5 rounded-full bg-[#f23f43]" />
          Sensitive permission. Give it only to bots and roles you trust.
        </p>

        <Field id="permissions-client-id" label="Bot client ID (optional, for an invite link)">
          <input
            id="permissions-client-id"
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
            <code className="truncate font-mono text-xs text-[#aab1ff]">{inviteUrl}</code>
            <CopyButton value={inviteUrl} label="Copy invite link" />
          </div>
        ) : null}
      </div>

      <ChatFrame channel="bot-commands" className="h-full">
        <ChatMessage now={now}>
          <DiscordMarkdown source={`/permissions value:${value.toString()}`} now={now} />
        </ChatMessage>
        <ChatMessage
          now={now}
          name={BOT_AUTHOR.name}
          avatar={BOT_AUTHOR.avatar}
          nameColor="#ffffff"
          badge="APP"
        >
          <DiscordMarkdown source={describePermissions(value)} now={now} />
        </ChatMessage>
      </ChatFrame>
    </div>
  );
}
