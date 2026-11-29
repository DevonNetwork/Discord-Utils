'use client';

import { useId, useMemo, useState } from 'react';
import { Eraser, RotateCcw, TriangleAlert } from 'lucide-react';
import { Danger, TickCircle } from 'iconsax-reactjs';
import { useT } from 'next-i18next/client';
import {
  buildCommandPayload,
  buildRegisterCurl,
  COMMAND_CONTEXTS,
  COMMAND_LIMITS,
  countCommandCharacters,
  createEmptyCommandDraft,
  createExampleCommand,
  INTEGRATION_TYPES,
  sanitizeSlashName,
  validateCommand,
  type CommandDraft,
  type CommandKind,
  type CommandScope,
} from '@/lib/discord-commands';
import { flagValue, PERMISSION_FLAGS } from '@/lib/discord-permissions';
import { CopyButton } from '@/components/landing/discord-chat';
import { CommandPreview } from './command-preview';
import {
  ChipGroup,
  GHOST_BUTTON_CLASS,
  Section,
  SegmentedControl,
  SelectInput,
  SwitchRow,
  TextInput,
} from './form-controls';
import { OptionList } from './option-editor';

type OutputTab = 'json' | 'curl';

const PERMISSION_CHOICES = [
  'MANAGE_GUILD',
  'MANAGE_MESSAGES',
  'MANAGE_ROLES',
  'MANAGE_CHANNELS',
  'KICK_MEMBERS',
  'BAN_MEMBERS',
  'MODERATE_MEMBERS',
] as const;

const EVERYONE = 'everyone';

function permissionValue(key: string): string {
  const flag = PERMISSION_FLAGS.find((item) => item.key === key);
  return flag ? flagValue(flag).toString() : '';
}

function toggle<T>(list: readonly T[], value: T): T[] {
  return list.includes(value) ? list.filter((item) => item !== value) : [...list, value];
}

export function CommandBuilder() {
  const { t } = useT('commands');
  const tabsId = useId();
  const issuesId = useId();

  const [draft, setDraft] = useState<CommandDraft>(() => createExampleCommand('slash'));
  const [tab, setTab] = useState<OutputTab>('json');
  const [scope, setScope] = useState<CommandScope>('guild');
  const [showIssues, setShowIssues] = useState(false);

  const update = (patch: Partial<CommandDraft>) =>
    setDraft((current) => ({ ...current, ...patch }));

  const issues = useMemo(() => validateCommand(draft), [draft]);
  const payload = useMemo(() => buildCommandPayload(draft), [draft]);
  const json = useMemo(() => JSON.stringify(payload, null, 2), [payload]);
  const curl = useMemo(() => buildRegisterCurl(payload, scope), [payload, scope]);
  const characters = countCommandCharacters(draft);
  const valid = issues.length === 0;
  const slash = draft.kind === 'slash';

  const permissionOptions = useMemo(() => {
    const options = [
      { value: EVERYONE, label: t('access.everyone') },
      { value: '0', label: t('access.adminsOnly') },
      ...PERMISSION_CHOICES.map((key) => ({
        value: permissionValue(key),
        label: t(`access.permissions.${key}`),
      })),
    ];
    const current = draft.defaultPermissions;
    if (current !== null && !options.some((option) => option.value === current)) {
      options.push({ value: current, label: t('access.custom', { value: current }) });
    }
    return options;
  }, [draft.defaultPermissions, t]);

  function switchKind(kind: CommandKind) {
    setDraft((current) => ({
      ...current,
      kind,
      name: kind === 'slash' ? sanitizeSlashName(current.name) : current.name,
    }));
    setShowIssues(false);
  }

  const rootIssues = issues.filter((issue) => !issue.path.startsWith('options['));

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-3">
        <SegmentedControl
          label={t('kindAria')}
          value={draft.kind}
          onChange={switchKind}
          options={[
            { value: 'slash', label: t('kinds.slash') },
            { value: 'user', label: t('kinds.user') },
            { value: 'message', label: t('kinds.message') },
          ]}
        />

        {valid ? (
          <span
            role="status"
            className="inline-flex h-8 items-center gap-1.5 rounded-md bg-[#23a55a]/10 px-2.5 text-[12.5px] font-medium text-[#46d984]"
          >
            <TickCircle size={15} variant="Bold" color="#23a55a" aria-hidden="true" />
            {t('ready')}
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
            {t('issues', { count: issues.length })}
          </button>
        )}

        <div className="ms-auto flex flex-wrap items-center gap-1">
          <button
            type="button"
            onClick={() => setDraft(createExampleCommand(draft.kind))}
            className={GHOST_BUTTON_CLASS}
          >
            <RotateCcw aria-hidden="true" size={14} />
            {t('loadExample')}
          </button>
          <button
            type="button"
            onClick={() => setDraft(createEmptyCommandDraft(draft.kind))}
            className={GHOST_BUTTON_CLASS}
          >
            <Eraser aria-hidden="true" size={14} />
            {t('clear')}
          </button>
          <span aria-hidden="true" className="mx-1.5 h-5 w-px bg-white/[0.08]" />
          <CopyButton value={json} label={t('copyJson')} />
        </div>
      </div>

      {!valid && showIssues ? (
        <ul id={issuesId} className="space-y-1.5 rounded-lg bg-[#f23f43]/[0.06] px-4 py-3">
          {issues.map((issue) => (
            <li
              key={`${issue.path}-${issue.message}`}
              className="flex items-start gap-2 text-xs text-[#f27474]"
            >
              <Danger
                size={14}
                variant="Bold"
                color="#f23f43"
                className="mt-px shrink-0"
                aria-hidden="true"
              />
              <span>
                <code dir="ltr" className="font-mono text-[#f8a5a7]">
                  {issue.path}
                </code>{' '}
                {issue.message}
              </span>
            </li>
          ))}
        </ul>
      ) : null}

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
        <div className="min-w-0 divide-y divide-white/[0.05] rounded-xl bg-[#121318]">
          <Section
            title={t('command.heading')}
            hint={slash ? t('command.slashHint') : t('command.contextHint')}
          >
            <div className="space-y-3">
              <TextInput
                label={t('command.name')}
                value={draft.name}
                limit={COMMAND_LIMITS.name}
                placeholder={slash ? 'ping' : t('command.contextPlaceholder')}
                ltr={slash}
                onChange={(name) => update({ name: slash ? sanitizeSlashName(name) : name })}
              />
              {slash ? (
                <TextInput
                  label={t('command.description')}
                  value={draft.description}
                  limit={COMMAND_LIMITS.description}
                  placeholder={t('command.descriptionPlaceholder')}
                  onChange={(description) => update({ description })}
                />
              ) : null}
              {rootIssues
                .filter((issue) => issue.path === 'name' || issue.path === 'description')
                .map((issue) => (
                  <p key={issue.path} className="text-[12px] text-[#f8a5a7]">
                    {issue.message}
                  </p>
                ))}
            </div>
          </Section>

          {slash ? (
            <Section
              title={t('options.heading')}
              hint={t('options.hint', { count: draft.options.length, max: COMMAND_LIMITS.options })}
            >
              {draft.options.length === 0 ? (
                <p className="rounded-lg bg-[#19191d] px-4 py-3.5 text-[12.5px] text-[#949ba4]">
                  {t('options.empty')}
                </p>
              ) : null}
              <OptionList
                options={draft.options}
                level="root"
                path="options"
                issues={issues}
                onChange={(options) => update({ options })}
              />
              {rootIssues
                .filter((issue) => issue.path === 'options')
                .map((issue) => (
                  <p key={issue.message} className="text-[12px] text-[#f8a5a7]">
                    {issue.message}
                  </p>
                ))}
            </Section>
          ) : null}

          <Section title={t('access.heading')} hint={t('access.hint')}>
            <SelectInput
              label={t('access.whoCanUse')}
              value={draft.defaultPermissions ?? EVERYONE}
              options={permissionOptions}
              onChange={(value) =>
                update({ defaultPermissions: value === EVERYONE ? null : value })
              }
            />
            <ChipGroup
              label={t('access.contexts')}
              options={COMMAND_CONTEXTS.map((context) => ({
                value: context,
                label: t(`access.contextLabels.${context}`),
              }))}
              selected={draft.contexts}
              onToggle={(context) => update({ contexts: toggle(draft.contexts, context) })}
            />
            <ChipGroup
              label={t('access.integrations')}
              options={INTEGRATION_TYPES.map((type) => ({
                value: type,
                label: t(`access.integrationLabels.${type}`),
              }))}
              selected={draft.integrations}
              onToggle={(type) => update({ integrations: toggle(draft.integrations, type) })}
            />
            <SwitchRow
              label={t('access.nsfw')}
              hint={t('access.nsfwHint')}
              checked={draft.nsfw}
              onChange={(nsfw) => update({ nsfw })}
            />
          </Section>
        </div>

        <div className="min-w-0 space-y-4 lg:sticky lg:top-6 lg:max-h-[calc(100dvh-3rem)] lg:overflow-y-auto lg:[scrollbar-width:thin]">
          <CommandPreview draft={draft} />

          <div className="rounded-xl bg-[#121318]">
            <div className="flex flex-wrap items-center gap-2 px-3 pt-3">
              <div role="tablist" aria-label={t('output.aria')} className="flex gap-1">
                {(['json', 'curl'] as const).map((value) => {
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
                      className={`h-9 cursor-pointer rounded-md px-3 text-[13px] font-medium transition-colors ${
                        selected
                          ? 'bg-[#24252e] text-white'
                          : 'text-[#949ba4] hover:bg-white/[0.04] hover:text-[#f2f3f5]'
                      }`}
                    >
                      {t(`output.${value}`)}
                    </button>
                  );
                })}
              </div>
              <span
                className={`ms-auto pe-1 text-[11.5px] tabular-nums ${
                  characters > COMMAND_LIMITS.totalCharacters ? 'text-[#f8a5a7]' : 'text-white/35'
                }`}
              >
                {t('output.characters', {
                  used: characters,
                  max: COMMAND_LIMITS.totalCharacters,
                })}
              </span>
            </div>

            <div
              role="tabpanel"
              id={`${tabsId}-${tab}-panel`}
              aria-labelledby={`${tabsId}-${tab}`}
              className="space-y-3 p-4"
            >
              {tab === 'curl' ? (
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <SegmentedControl
                    label={t('output.scopeAria')}
                    value={scope}
                    onChange={setScope}
                    options={[
                      { value: 'guild', label: t('output.guild') },
                      { value: 'global', label: t('output.global') },
                    ]}
                  />
                  <p className="text-[12px] text-[#80848e]">
                    {scope === 'guild' ? t('output.guildHint') : t('output.globalHint')}
                  </p>
                </div>
              ) : null}
              <div className="overflow-hidden rounded-lg bg-[#0f1013]">
                <div className="flex items-center justify-between gap-3 px-4 py-2">
                  <span dir="ltr" className="font-mono text-xs text-white/50">
                    {tab === 'json' ? 'command.json' : 'register.sh'}
                  </span>
                  <CopyButton
                    value={tab === 'json' ? json : curl}
                    label={tab === 'json' ? t('copyJson') : t('output.copyCurl')}
                  />
                </div>
                <pre
                  dir="ltr"
                  className="max-h-[26rem] overflow-auto px-4 pb-4 text-left font-mono text-[12px] leading-relaxed whitespace-pre-wrap break-words text-[#aab1ff]"
                >
                  <code>{tab === 'json' ? json : curl}</code>
                </pre>
              </div>
              {tab === 'curl' ? (
                <p className="text-[12px] text-[#80848e]">{t('output.tokenNote')}</p>
              ) : null}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
