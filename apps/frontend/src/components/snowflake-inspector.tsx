'use client';

import { decodeSnowflake, SnowflakeIdSchema, type DecodedSnowflake } from '@discord-utils/shared';
import { useMemo, useState } from 'react';

const EXAMPLE_DISCORD_ID = '175928847299117063';

function formatReadableDate(timestampMs: number): string {
  return new Intl.DateTimeFormat('en-US', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'UTC',
  }).format(new Date(timestampMs));
}

function buildDiscordTimestampTag(timestampMs: number): string {
  return `<t:${Math.floor(timestampMs / 1000)}:F>`;
}

export function SnowflakeInspector() {
  const [input, setInput] = useState(EXAMPLE_DISCORD_ID);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const result = useMemo<{
    decoded: DecodedSnowflake | null;
    error: string | null;
  }>(() => {
    const trimmed = input.trim();
    if (!trimmed) {
      return { decoded: null, error: null };
    }

    const parsed = SnowflakeIdSchema.safeParse(trimmed);
    if (!parsed.success) {
      return {
        decoded: null,
        error: 'Enter a valid 17 to 20 digit Discord ID.',
      };
    }

    return { decoded: decodeSnowflake(parsed.data), error: null };
  }, [input]);

  async function copyValue(key: string, value: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey((current) => (current === key ? null : current)), 1500);
    } catch {
      // Clipboard API may be unavailable in restricted contexts.
    }
  }

  const timestampTag = result.decoded ? buildDiscordTimestampTag(result.decoded.timestampMs) : '';
  const readableDate = result.decoded
    ? `${formatReadableDate(result.decoded.timestampMs)} UTC`
    : '';

  return (
    <div className="rounded-xl bg-[#111111] p-6 sm:p-7">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <label htmlFor="discord-id-input" className="text-sm font-medium text-white">
          Discord ID
        </label>
        <button
          type="button"
          onClick={() => setInput(EXAMPLE_DISCORD_ID)}
          className="rounded-md bg-[#3b3440]/65 px-2.5 py-1 font-mono text-xs text-white transition hover:bg-[#3b3440] active:scale-[0.98]"
        >
          Use example ID
        </button>
      </div>

      <input
        id="discord-id-input"
        type="text"
        inputMode="numeric"
        spellCheck={false}
        value={input}
        onChange={(event) => setInput(event.target.value)}
        placeholder="Paste a user, server, or message ID"
        className="mt-3 h-11 w-full rounded-lg bg-[#19191d] px-4 font-mono text-sm text-white placeholder-[#867e8e] outline-none transition focus:bg-[#1e1e23]"
      />

      {result.error ? (
        <p role="alert" className="mt-2.5 text-xs text-rose-400">
          {result.error}
        </p>
      ) : null}

      {result.decoded ? (
        <div className="mt-5 divide-y divide-[#2e2e32] rounded-lg bg-[#16171d]">
          <ResultRow
            label="Created on"
            value={readableDate}
            copied={copiedKey === 'date'}
            onCopy={() => void copyValue('date', readableDate)}
          />
          <ResultRow
            label="Discord timestamp tag"
            value={timestampTag}
            mono
            copied={copiedKey === 'tag'}
            onCopy={() => void copyValue('tag', timestampTag)}
          />
          <ResultRow
            label="Unix milliseconds"
            value={String(result.decoded.timestampMs)}
            mono
            copied={copiedKey === 'unix'}
            onCopy={() => void copyValue('unix', String(result.decoded?.timestampMs ?? ''))}
          />
        </div>
      ) : null}
    </div>
  );
}

interface ResultRowProps {
  label: string;
  value: string;
  mono?: boolean;
  copied: boolean;
  onCopy: () => void;
}

function ResultRow({ label, value, mono = false, copied, onCopy }: ResultRowProps) {
  return (
    <div className="flex items-center justify-between gap-4 px-4 py-3.5">
      <div className="min-w-0">
        <p className="text-xs text-[#867e8e]">{label}</p>
        <p
          className={`mt-0.5 truncate text-sm text-white ${mono ? 'font-mono' : 'font-medium'}`}
          title={value}
        >
          {value}
        </p>
      </div>

      <button
        type="button"
        onClick={onCopy}
        className="shrink-0 rounded-md px-2.5 py-1 font-mono text-xs text-[#d4d0dc] transition hover:text-white active:scale-[0.98]"
      >
        {copied ? 'Copied' : 'Copy'}
      </button>
    </div>
  );
}
