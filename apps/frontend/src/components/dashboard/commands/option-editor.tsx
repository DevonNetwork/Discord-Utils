'use client';

import { useId, useState } from 'react';
import { ArrowDown2, ArrowUp2, Danger, Trash } from 'iconsax-reactjs';
import { ChevronRight, Plus, X } from 'lucide-react';
import { useT } from 'next-i18next/client';
import type { ValidationIssue } from '@/lib/discord-payloads';
import {
  CHANNEL_TYPES,
  COMMAND_LIMITS,
  createChoiceDraft,
  createOptionDraft,
  isContainerKind,
  sanitizeSlashName,
  supportsChoices,
  VALUE_OPTION_KINDS,
  type ChoiceDraft,
  type OptionDraft,
  type OptionKind,
} from '@/lib/discord-commands';
import {
  ChipGroup,
  ICON_BUTTON_CLASS,
  INSET_INPUT_CLASS,
  SelectInput,
  SwitchRow,
  TextInput,
} from './form-controls';

export type OptionLevel = 'root' | 'group' | 'subcommand';

function issuesFor(issues: readonly ValidationIssue[], path: string): ValidationIssue[] {
  return issues.filter(
    (issue) =>
      (issue.path === path ||
        issue.path.startsWith(`${path}.`) ||
        issue.path.startsWith(`${path}[`)) &&
      !issue.path.startsWith(`${path}.options`),
  );
}

function hasNestedIssue(issues: readonly ValidationIssue[], path: string): boolean {
  return issues.some(
    (issue) =>
      issue.path === path || issue.path.startsWith(`${path}.`) || issue.path.startsWith(`${path}[`),
  );
}

function ChoicesEditor({
  kind,
  choices,
  onChange,
}: {
  kind: OptionKind;
  choices: ChoiceDraft[];
  onChange: (choices: ChoiceDraft[]) => void;
}) {
  const { t } = useT('commands');
  const headingId = useId();
  const update = (id: string, patch: Partial<ChoiceDraft>) =>
    onChange(choices.map((item) => (item.id === id ? { ...item, ...patch } : item)));

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-3">
        <p id={headingId} className="text-[12.5px] font-medium text-[#b5bac1]">
          {t('option.choices')}
          <span className="ms-2 text-[11px] font-normal text-white/30 tabular-nums">
            {choices.length}/{COMMAND_LIMITS.choices}
          </span>
        </p>
        <button
          type="button"
          disabled={choices.length >= COMMAND_LIMITS.choices}
          onClick={() => onChange([...choices, createChoiceDraft()])}
          className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-md px-2 text-[12.5px] font-medium text-[#c9cdff] transition-colors hover:bg-[#5865f2]/15 disabled:cursor-not-allowed disabled:opacity-40"
        >
          <Plus size={13} aria-hidden="true" />
          {t('option.addChoice')}
        </button>
      </div>
      {choices.length === 0 ? (
        <p className="text-[12px] text-[#80848e]">{t('option.choicesEmpty')}</p>
      ) : (
        <ul aria-labelledby={headingId} className="space-y-1.5">
          {choices.map((item, index) => (
            <li key={item.id} className="flex items-center gap-1.5">
              <input
                aria-label={t('option.choiceNameAria', { number: index + 1 })}
                value={item.name}
                dir="auto"
                maxLength={COMMAND_LIMITS.choiceName}
                placeholder={t('option.choiceNamePlaceholder')}
                onChange={(event) => update(item.id, { name: event.target.value })}
                className={`${INSET_INPUT_CLASS} flex-[1.3]`}
              />
              <input
                aria-label={t('option.choiceValueAria', { number: index + 1 })}
                value={item.value}
                dir="ltr"
                inputMode={
                  kind === 'string' ? undefined : kind === 'integer' ? 'numeric' : 'decimal'
                }
                maxLength={COMMAND_LIMITS.choiceValue}
                placeholder={t('option.choiceValuePlaceholder')}
                onChange={(event) => update(item.id, { value: event.target.value })}
                className={`${INSET_INPUT_CLASS} flex-1 font-mono text-[13px]`}
              />
              <button
                type="button"
                aria-label={t('option.removeChoiceAria', { number: index + 1 })}
                onClick={() => onChange(choices.filter((choice) => choice.id !== item.id))}
                className={`${ICON_BUTTON_CLASS} shrink-0 hover:text-[#f27474]`}
              >
                <X size={15} aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function ValueSettings({
  option,
  onChange,
}: {
  option: OptionDraft;
  onChange: (patch: Partial<OptionDraft>) => void;
}) {
  const { t } = useT('commands');
  const isString = option.kind === 'string';
  const numeric = option.kind === 'integer' || option.kind === 'number';

  return (
    <>
      <SwitchRow
        label={t('option.required')}
        hint={t('option.requiredHint')}
        checked={option.required}
        onChange={(required) => onChange({ required })}
      />

      {isString || numeric ? (
        <div className="grid grid-cols-2 gap-3">
          <TextInput
            inset
            ltr
            inputMode={option.kind === 'number' ? 'decimal' : 'numeric'}
            label={isString ? t('option.minLength') : t('option.minValue')}
            value={option.min}
            placeholder={isString ? '0' : t('option.noLimit')}
            onChange={(min) => onChange({ min })}
          />
          <TextInput
            inset
            ltr
            inputMode={option.kind === 'number' ? 'decimal' : 'numeric'}
            label={isString ? t('option.maxLength') : t('option.maxValue')}
            value={option.max}
            placeholder={isString ? '6000' : t('option.noLimit')}
            onChange={(max) => onChange({ max })}
          />
        </div>
      ) : null}

      {supportsChoices(option.kind) ? (
        <>
          <SwitchRow
            label={t('option.autocomplete')}
            hint={t('option.autocompleteHint')}
            checked={option.autocomplete}
            onChange={(autocomplete) =>
              onChange(autocomplete ? { autocomplete, choices: [] } : { autocomplete })
            }
          />
          {option.autocomplete ? null : (
            <ChoicesEditor
              kind={option.kind}
              choices={option.choices}
              onChange={(choices) => onChange({ choices })}
            />
          )}
        </>
      ) : null}

      {option.kind === 'channel' ? (
        <ChipGroup
          label={t('option.channelTypes')}
          options={CHANNEL_TYPES.map((type) => ({
            value: type.id,
            label: t(`channelTypes.${type.key}`),
          }))}
          selected={option.channelTypes}
          onToggle={(id) =>
            onChange({
              channelTypes: option.channelTypes.includes(id)
                ? option.channelTypes.filter((value) => value !== id)
                : [...option.channelTypes, id],
            })
          }
        />
      ) : null}
    </>
  );
}

function OptionCard({
  option,
  index,
  total,
  level,
  path,
  issues,
  onChange,
  onMove,
  onRemove,
}: {
  option: OptionDraft;
  index: number;
  total: number;
  level: OptionLevel;
  path: string;
  issues: readonly ValidationIssue[];
  onChange: (next: OptionDraft) => void;
  onMove: (direction: -1 | 1) => void;
  onRemove: () => void;
}) {
  const { t } = useT('commands');
  const [open, setOpen] = useState(() => !option.name || level === 'root');
  const bodyId = useId();
  const patch = (next: Partial<OptionDraft>) => onChange({ ...option, ...next });
  const container = isContainerKind(option.kind);
  const ownIssues = issuesFor(issues, path);
  const flagged = hasNestedIssue(issues, path);
  const displayName = option.name || t('option.untitled');

  const changeKind = (kind: OptionKind) =>
    patch({
      kind,
      choices: supportsChoices(kind) && kind === option.kind ? option.choices : [],
      autocomplete: false,
      min: '',
      max: '',
      channelTypes: [],
    });

  return (
    <li className={`rounded-lg ${container ? 'bg-[#17181c]' : 'bg-[#19191d]'}`}>
      <div className="flex items-center gap-1 p-1.5 ps-2">
        <button
          type="button"
          aria-expanded={open}
          aria-controls={bodyId}
          onClick={() => setOpen((current) => !current)}
          className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5 rounded-md px-1.5 py-1.5 text-start transition-colors hover:bg-white/[0.03]"
        >
          <ChevronRight
            size={15}
            aria-hidden="true"
            className={`shrink-0 text-[#80848e] transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none rtl:-scale-x-100 ${
              open ? 'rotate-90 rtl:-rotate-90' : ''
            }`}
          />
          <span
            className={`shrink-0 rounded px-1.5 py-0.5 text-[11px] font-semibold ${
              container ? 'bg-[#5865f2]/18 text-[#c9cdff]' : 'bg-white/[0.06] text-[#b5bac1]'
            }`}
          >
            {t(`types.${option.kind}`)}
          </span>
          <span
            dir="auto"
            className={`truncate text-[13.5px] font-medium ${option.name ? 'text-[#f2f3f5]' : 'text-[#80848e] italic'}`}
          >
            {displayName}
          </span>
          {option.required && !container ? (
            <span className="shrink-0 text-[11px] font-medium text-[#f0b232]">
              {t('option.requiredBadge')}
            </span>
          ) : null}
          {container && option.options.length > 0 ? (
            <span className="shrink-0 text-[11.5px] text-[#80848e] tabular-nums">
              {t('option.childCount', { count: option.options.length })}
            </span>
          ) : null}
          {flagged ? (
            <Danger
              size={14}
              variant="Bold"
              color="#f23f43"
              className="ms-auto shrink-0"
              aria-label={t('option.hasIssues')}
            />
          ) : null}
        </button>
        <span className="flex shrink-0 items-center">
          <button
            type="button"
            disabled={index === 0}
            onClick={() => onMove(-1)}
            aria-label={t('option.moveUpAria', { name: displayName })}
            className={ICON_BUTTON_CLASS}
          >
            <ArrowUp2 size={15} aria-hidden="true" />
          </button>
          <button
            type="button"
            disabled={index === total - 1}
            onClick={() => onMove(1)}
            aria-label={t('option.moveDownAria', { name: displayName })}
            className={ICON_BUTTON_CLASS}
          >
            <ArrowDown2 size={15} aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={onRemove}
            aria-label={t('option.removeAria', { name: displayName })}
            className={`${ICON_BUTTON_CLASS} hover:text-[#f27474]`}
          >
            <Trash size={15} variant="Bulk" aria-hidden="true" />
          </button>
        </span>
      </div>

      {open ? (
        <div id={bodyId} className="space-y-4 px-3.5 pt-1 pb-4">
          <div
            className={`grid gap-3 ${container ? '' : 'sm:grid-cols-[minmax(0,1fr)_minmax(0,11rem)]'}`}
          >
            <TextInput
              inset
              label={t('option.name')}
              value={option.name}
              limit={COMMAND_LIMITS.name}
              placeholder={container ? 'settings' : 'member'}
              onChange={(name) => patch({ name: sanitizeSlashName(name) })}
            />
            {container ? null : (
              <SelectInput
                inset
                label={t('option.type')}
                value={option.kind}
                options={VALUE_OPTION_KINDS.map((kind) => ({
                  value: kind,
                  label: t(`types.${kind}`),
                }))}
                onChange={changeKind}
              />
            )}
          </div>
          <TextInput
            inset
            label={t('option.description')}
            value={option.description}
            limit={COMMAND_LIMITS.description}
            placeholder={t('option.descriptionPlaceholder')}
            onChange={(description) => patch({ description })}
          />

          {container ? null : <ValueSettings option={option} onChange={patch} />}

          {ownIssues.length > 0 ? (
            <ul className="space-y-1">
              {ownIssues.map((issue) => (
                <li
                  key={`${issue.path}-${issue.message}`}
                  className="flex items-start gap-1.5 text-[12px] text-[#f8a5a7]"
                >
                  <Danger
                    size={13}
                    variant="Bold"
                    color="#f23f43"
                    className="mt-0.5 shrink-0"
                    aria-hidden="true"
                  />
                  {issue.message}
                </li>
              ))}
            </ul>
          ) : null}

          {container ? (
            <div className="border-s-2 border-white/[0.06] ps-3">
              <OptionList
                options={option.options}
                level={option.kind === 'group' ? 'group' : 'subcommand'}
                path={`${path}.options`}
                issues={issues}
                onChange={(options) => patch({ options })}
              />
            </div>
          ) : null}
        </div>
      ) : null}
    </li>
  );
}

function addableKinds(level: OptionLevel, options: readonly OptionDraft[]): OptionKind[] {
  if (level === 'group') return ['subcommand'];
  if (level === 'subcommand') return ['string'];
  if (options.length === 0) return ['string', 'subcommand', 'group'];
  return options.some((option) => isContainerKind(option.kind))
    ? ['subcommand', 'group']
    : ['string'];
}

export function OptionList({
  options,
  level,
  path,
  issues,
  onChange,
}: {
  options: OptionDraft[];
  level: OptionLevel;
  path: string;
  issues: readonly ValidationIssue[];
  onChange: (options: OptionDraft[]) => void;
}) {
  const { t } = useT('commands');
  const full = options.length >= COMMAND_LIMITS.options;

  const move = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= options.length) return;
    const next = [...options];
    const [moved] = next.splice(index, 1);
    if (moved) next.splice(target, 0, moved);
    onChange(next);
  };

  return (
    <div className="space-y-2">
      {options.length === 0 && level !== 'root' ? (
        <p className="text-[12px] text-[#80848e]">
          {level === 'group' ? t('option.groupEmpty') : t('option.subcommandEmpty')}
        </p>
      ) : null}
      {options.length > 0 ? (
        <ul className="space-y-2">
          {options.map((option, index) => (
            <OptionCard
              key={option.id}
              option={option}
              index={index}
              total={options.length}
              level={level}
              path={`${path}[${index}]`}
              issues={issues}
              onChange={(next) =>
                onChange(options.map((item) => (item.id === option.id ? next : item)))
              }
              onMove={(direction) => move(index, direction)}
              onRemove={() => onChange(options.filter((item) => item.id !== option.id))}
            />
          ))}
        </ul>
      ) : null}
      <div className="flex flex-wrap gap-1.5">
        {addableKinds(level, options).map((kind) => (
          <button
            key={kind}
            type="button"
            disabled={full}
            onClick={() => onChange([...options, createOptionDraft(kind)])}
            className="du-btn du-btn-neutral h-8 px-3 text-[13px]"
          >
            <Plus size={14} aria-hidden="true" />
            {t(`add.${kind === 'string' ? 'option' : kind}`)}
          </button>
        ))}
      </div>
    </div>
  );
}
