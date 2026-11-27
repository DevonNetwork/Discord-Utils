'use client';

import { useId, useMemo, useState, type ReactNode } from 'react';
import { Check, ExternalLink, Search, TriangleAlert } from 'lucide-react';
import { useT } from 'next-i18next/client';
import {
  buildBotInviteUrl,
  computePermissions,
  decodePermissions,
  formatPermissionHex,
  matchesPermissionQuery,
  parsePermissionBitfield,
  PERMISSION_FLAGS,
  PERMISSION_GROUPS,
  PERMISSION_PRESETS,
  type BotInviteScope,
  type PermissionFlag,
} from '@/lib/discord-permissions';
import { CONTROL_CLASS, CopyButton, LABEL_CLASS } from '@/components/landing/discord-chat';

const INITIAL_KEYS = ['VIEW_CHANNEL', 'SEND_MESSAGES', 'EMBED_LINKS', 'READ_MESSAGE_HISTORY'];
const CLIENT_ID_PATTERN = /^\d{17,20}$/;
const ALL_SCOPES: readonly BotInviteScope[] = ['bot', 'applications.commands'];

function Panel({
  title,
  aside,
  children,
}: {
  title: string;
  aside?: ReactNode;
  children: ReactNode;
}) {
  const headingId = useId();
  return (
    <section aria-labelledby={headingId} className="rounded-xl bg-[#121318] p-5">
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2 id={headingId} className="text-base font-medium tracking-[-0.01em] text-white">
          {title}
        </h2>
        {aside}
      </div>
      {children}
    </section>
  );
}

function WarningBar({ children }: { children: ReactNode }) {
  return (
    <p className="flex items-start gap-2.5 rounded-lg bg-[#f0b232]/10 px-3.5 py-2.5 text-[13px] leading-relaxed text-[#f5e6c4]">
      <TriangleAlert aria-hidden="true" size={16} className="mt-[3px] shrink-0 text-[#f0b232]" />
      <span>{children}</span>
    </p>
  );
}

function CheckBox({ checked, dangerous }: { checked: boolean; dangerous: boolean }) {
  const filled = dangerous ? 'bg-[#da373c]' : 'bg-[#5865f2]';
  return (
    <span
      aria-hidden="true"
      className={`mt-0.5 flex size-[18px] shrink-0 items-center justify-center rounded-[5px] transition-colors duration-150 ${
        checked ? `${filled} text-white` : 'bg-[#0d0e12] shadow-[inset_0_0_0_1.5px_#4e5058]'
      }`}
    >
      {checked ? <Check size={13} strokeWidth={3} /> : null}
    </span>
  );
}

export function PermissionsWorkspace() {
  const { t } = useT('builders');
  const valueInputId = useId();
  const searchInputId = useId();
  const clientInputId = useId();

  const [selected, setSelected] = useState<ReadonlySet<string>>(() => new Set(INITIAL_KEYS));
  const [rawBitfield, setRawBitfield] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [clientId, setClientId] = useState('');
  const [scopes, setScopes] = useState<readonly BotInviteScope[]>(ALL_SCOPES);

  const computed = useMemo(() => computePermissions(selected), [selected]);
  const typedValue = rawBitfield === null ? null : parsePermissionBitfield(rawBitfield);
  const value = typedValue ?? computed;
  const bitfieldError = rawBitfield !== null && rawBitfield.trim() !== '' && typedValue === null;
  const decoded = useMemo(() => decodePermissions(value), [value]);
  const activeKeys = useMemo(() => new Set(decoded.flags.map((flag) => flag.key)), [decoded]);

  const flagLabel = (flag: PermissionFlag) =>
    t(`permissions.flags.${flag.key}.label`, { defaultValue: flag.label });
  const flagDescription = (flag: PermissionFlag) =>
    t(`permissions.flags.${flag.key}.description`, { defaultValue: flag.description });

  function replaceSelection(keys: Iterable<string>): void {
    setRawBitfield(null);
    setSelected(new Set(keys));
  }

  function toggle(key: string): void {
    const next = new Set(activeKeys);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    replaceSelection(next);
  }

  function setGroup(flags: readonly PermissionFlag[], on: boolean): void {
    const next = new Set(activeKeys);
    flags.forEach((flag) => (on ? next.add(flag.key) : next.delete(flag.key)));
    replaceSelection(next);
  }

  function onBitfieldChange(input: string): void {
    const digits = input.replace(/[^\d]/g, '');
    setRawBitfield(digits);
    const parsed = parsePermissionBitfield(digits);
    if (parsed !== null) {
      setSelected(new Set(decodePermissions(parsed).flags.map((flag) => flag.key)));
    }
  }

  function toggleScope(scope: BotInviteScope): void {
    setScopes((current) =>
      current.includes(scope) ? current.filter((item) => item !== scope) : [...current, scope],
    );
  }

  const visibleGroups = PERMISSION_GROUPS.map((group) => ({
    group,
    all: PERMISSION_FLAGS.filter((flag) => flag.group === group),
    shown: PERMISSION_FLAGS.filter(
      (flag) => flag.group === group && matchesPermissionQuery(flag, query, flagLabel(flag)),
    ),
  })).filter((entry) => entry.shown.length > 0);

  const sensitiveCount = decoded.flags.filter((flag) => flag.dangerous).length;
  const isAdmin = activeKeys.has('ADMINISTRATOR');
  const clientIdValid = CLIENT_ID_PATTERN.test(clientId);
  const inviteUrl =
    clientIdValid && scopes.length > 0 ? buildBotInviteUrl(clientId, value, scopes) : null;

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(20rem,24rem)]">
      <div className="min-w-0 space-y-6">
        <section className="space-y-5 rounded-xl bg-[#121318] p-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <div className="min-w-0 flex-1">
              <label htmlFor={valueInputId} className={LABEL_CLASS}>
                {t('permissionsTool.valueLabel')}
              </label>
              <input
                id={valueInputId}
                dir="ltr"
                inputMode="numeric"
                autoComplete="off"
                value={rawBitfield ?? computed.toString()}
                onChange={(event) => onBitfieldChange(event.target.value)}
                aria-invalid={bitfieldError}
                className={`${CONTROL_CLASS} mt-1.5 font-mono tabular-nums`}
              />
            </div>
            <div className="flex items-center gap-2">
              <span
                dir="ltr"
                className="flex h-11 items-center rounded-md bg-[#0d0e12] px-3 font-mono text-[13px] text-[#aab1ff] tabular-nums"
                title={t('permissionsTool.hexLabel')}
              >
                {formatPermissionHex(value)}
              </span>
              <CopyButton value={value.toString()} label={t('permissionsTool.copyValue')} />
            </div>
          </div>
          {bitfieldError ? (
            <p className="-mt-2 text-xs text-[#f27474]">{t('permissions.bitfieldError')}</p>
          ) : null}

          <div>
            <p className={LABEL_CLASS}>{t('permissionsTool.presetsLabel')}</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {PERMISSION_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => replaceSelection(preset.keys)}
                  className="du-btn du-btn-neutral h-8 px-3 text-[13px]"
                >
                  {t(`permissionsTool.presets.${preset.id}`)}
                </button>
              ))}
              <button
                type="button"
                onClick={() => replaceSelection([])}
                className="h-8 cursor-pointer rounded-md px-3 text-[13px] font-medium text-[#949ba4] transition-colors hover:bg-white/[0.05] hover:text-[#f2f3f5] active:scale-[0.97]"
              >
                {t('permissionsTool.clearAll')}
              </button>
            </div>
          </div>
        </section>

        <div className="relative">
          <label htmlFor={searchInputId} className="sr-only">
            {t('permissionsTool.searchLabel')}
          </label>
          <Search
            aria-hidden="true"
            size={16}
            className="pointer-events-none absolute inset-y-0 start-3.5 my-auto text-[#80848e]"
          />
          <input
            id={searchInputId}
            type="search"
            autoComplete="off"
            placeholder={t('permissionsTool.searchPlaceholder')}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            className={`${CONTROL_CLASS} ps-10`}
          />
        </div>

        {visibleGroups.length === 0 ? (
          <p className="rounded-xl bg-[#121318] px-5 py-8 text-center text-sm text-[#949ba4]">
            {t('permissionsTool.noResults', { query: query.trim() })}
          </p>
        ) : null}

        {visibleGroups.map(({ group, all, shown }) => {
          const selectedInGroup = all.filter((flag) => activeKeys.has(flag.key)).length;
          const allOn = selectedInGroup === all.length;
          return (
            <Panel
              key={group}
              title={t(`permissions.groups.${group}`, { defaultValue: group })}
              aside={
                <div className="flex items-center gap-3">
                  <span className="text-xs text-[#80848e] tabular-nums">
                    {t('permissionsTool.groupCount', {
                      selected: selectedInGroup,
                      total: all.length,
                    })}
                  </span>
                  <button
                    type="button"
                    onClick={() => setGroup(all, !allOn)}
                    className="cursor-pointer rounded-md px-2 py-1 text-xs font-medium text-[#949cf7] transition-colors hover:bg-[#5865f2]/10 hover:text-[#c9cdfb]"
                  >
                    {allOn ? t('permissionsTool.clearGroup') : t('permissionsTool.selectAll')}
                  </button>
                </div>
              }
            >
              <div className="@container -mx-2">
                <div className="grid gap-0.5 @md:grid-cols-2 @xl:grid-cols-3">
                  {shown.map((flag) => {
                    const on = activeKeys.has(flag.key);
                    return (
                      <button
                        key={flag.key}
                        type="button"
                        role="checkbox"
                        aria-checked={on}
                        onClick={() => toggle(flag.key)}
                        title={t('permissionsTool.bit', { bit: flag.bit })}
                        className="flex cursor-pointer items-start gap-3 rounded-lg px-2 py-2.5 text-start transition-colors duration-150 hover:bg-white/[0.035] active:scale-[0.995]"
                      >
                        <CheckBox checked={on} dangerous={Boolean(flag.dangerous)} />
                        <span className="min-w-0 flex-1">
                          <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                            <span className="text-sm font-medium text-[#f2f3f5]">
                              {flagLabel(flag)}
                            </span>
                            {flag.dangerous ? (
                              <span className="rounded-[4px] bg-[#f23f43]/15 px-1.5 text-[10.5px] leading-[18px] font-semibold tracking-[0.02em] text-[#f8a5a7] uppercase">
                                {t('permissionsTool.sensitive')}
                              </span>
                            ) : null}
                          </span>
                          <span className="mt-0.5 block text-[12.5px] leading-snug text-[#949ba4]">
                            {flagDescription(flag)}
                          </span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </Panel>
          );
        })}
      </div>

      <aside className="space-y-6 lg:sticky lg:top-6">
        <Panel title={t('permissionsTool.summaryHeading')}>
          <div className="space-y-3">
            <p className="text-sm text-[#dbdee1]">
              {decoded.flags.length === 0
                ? t('permissionsTool.noneSelected')
                : t('permissionsTool.selected', { count: decoded.flags.length })}
            </p>
            {isAdmin ? <WarningBar>{t('permissionsTool.adminNotice')}</WarningBar> : null}
            {!isAdmin && sensitiveCount > 0 ? (
              <WarningBar>
                {t('permissionsTool.sensitiveNotice', { count: sensitiveCount })}
              </WarningBar>
            ) : null}
            {decoded.unknownBits !== 0n ? (
              <p className="text-[12.5px] text-[#f27474]">
                {t('permissionsTool.unknownBits', { bits: decoded.unknownBits.toString() })}
              </p>
            ) : null}
            {decoded.flags.length > 0 ? (
              <ul className="flex max-h-56 flex-wrap gap-1.5 overflow-y-auto">
                {decoded.flags.map((flag) => (
                  <li
                    key={flag.key}
                    className={`rounded-md px-2 py-1 text-xs ${
                      flag.dangerous
                        ? 'bg-[#f23f43]/12 text-[#f8a5a7]'
                        : 'bg-[#5865f2]/15 text-[#c9cdfb]'
                    }`}
                  >
                    {flagLabel(flag)}
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        </Panel>

        <Panel title={t('permissionsTool.inviteHeading')}>
          <div className="space-y-4">
            <div>
              <label htmlFor={clientInputId} className={LABEL_CLASS}>
                {t('permissionsTool.clientIdLabel')}
              </label>
              <input
                id={clientInputId}
                dir="ltr"
                inputMode="numeric"
                autoComplete="off"
                placeholder="123456789012345678"
                value={clientId}
                onChange={(event) => setClientId(event.target.value.replace(/[^\d]/g, ''))}
                aria-invalid={clientId !== '' && !clientIdValid}
                className={`${CONTROL_CLASS} mt-1.5 font-mono tabular-nums`}
              />
              <p
                className={`mt-1.5 text-[12px] ${
                  clientId !== '' && !clientIdValid ? 'text-[#f27474]' : 'text-white/40'
                }`}
              >
                {clientId !== '' && !clientIdValid
                  ? t('permissionsTool.clientIdInvalid')
                  : t('permissionsTool.clientIdHint')}
              </p>
            </div>

            <fieldset>
              <legend className={LABEL_CLASS}>{t('permissionsTool.scopesLabel')}</legend>
              <div className="mt-1.5 space-y-0.5">
                {ALL_SCOPES.map((scope) => {
                  const on = scopes.includes(scope);
                  const key = scope === 'bot' ? 'scopeBot' : 'scopeCommands';
                  return (
                    <button
                      key={scope}
                      type="button"
                      role="checkbox"
                      aria-checked={on}
                      onClick={() => toggleScope(scope)}
                      className="-mx-2 flex w-[calc(100%+1rem)] cursor-pointer items-start gap-3 rounded-lg px-2 py-2 text-start transition-colors hover:bg-white/[0.035]"
                    >
                      <CheckBox checked={on} dangerous={false} />
                      <span>
                        <span className="block text-sm font-medium text-[#f2f3f5]">
                          {t(`permissionsTool.${key}`)}
                        </span>
                        <span className="block text-[12px] text-[#949ba4]">
                          {t(`permissionsTool.${key}Hint`)}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
              {scopes.length === 0 ? (
                <p className="mt-1 text-[12px] text-[#f27474]">
                  {t('permissionsTool.scopesRequired')}
                </p>
              ) : null}
            </fieldset>

            {inviteUrl ? (
              <div className="space-y-2.5">
                <code
                  dir="ltr"
                  className="block rounded-md bg-[#0d0e12] px-3 py-2.5 font-mono text-[12px] leading-relaxed break-all text-[#aab1ff]"
                >
                  {inviteUrl}
                </code>
                <div className="flex gap-2">
                  <CopyButton value={inviteUrl} label={t('permissionsTool.copyInvite')} />
                  <a
                    href={inviteUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="du-btn du-btn-primary h-8 px-3 text-[13px]"
                  >
                    {t('permissionsTool.openInvite')}
                    <ExternalLink aria-hidden="true" size={14} className="rtl:-scale-x-100" />
                  </a>
                </div>
              </div>
            ) : (
              <p className="text-[12.5px] text-[#80848e]">{t('permissionsTool.inviteEmpty')}</p>
            )}
          </div>
        </Panel>
      </aside>
    </div>
  );
}
