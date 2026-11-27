'use client';

import { useId, type ReactNode } from 'react';
import { ArrowDown2, ArrowUp2, Gallery, Trash } from 'iconsax-reactjs';
import { Plus } from 'lucide-react';
import { useT } from 'next-i18next/client';
import {
  EMBED_LIMITS,
  MESSAGE_CONTENT_LIMIT,
  type EmbedDraft,
  type EmbedFieldDraft,
} from '@/lib/discord-payloads';
import { PreviewImage } from '@/components/landing/builders/embed-builder-demo';
import { DiscordTextEditor } from '@/components/ui/discord-text-editor';
import { ColorField } from './color-field';
import { ImageField } from './image-field';

const INPUT_CLASS =
  'h-10 w-full min-w-0 rounded-md bg-[#19191d] px-3 text-sm text-white placeholder:text-white/25 transition-colors focus:bg-[#1e1e23]';
const INSET_INPUT_CLASS =
  'w-full min-w-0 rounded-md bg-[#0f1013] px-3 text-sm text-white placeholder:text-white/25 transition-colors focus:bg-[#141519]';
const ICON_BUTTON_CLASS =
  'flex size-8 cursor-pointer items-center justify-center rounded-md text-[#80848e] transition-colors hover:bg-white/[0.06] hover:text-[#f2f3f5] active:scale-95 disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:bg-transparent';

function Section({
  title,
  hint,
  aside,
  children,
}: {
  title: string;
  hint?: string;
  aside?: ReactNode;
  children: ReactNode;
}) {
  const headingId = useId();
  return (
    <section aria-labelledby={headingId} className="space-y-4 px-5 py-5 sm:px-6">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <h3 id={headingId} className="text-sm font-semibold text-[#f2f3f5]">
            {title}
          </h3>
          {hint ? <p className="mt-0.5 text-[12.5px] text-[#80848e]">{hint}</p> : null}
        </div>
        {aside}
      </div>
      {children}
    </section>
  );
}

function FieldLabel({
  htmlFor,
  label,
  count,
}: {
  htmlFor?: string;
  label: string;
  count?: string;
}) {
  return (
    <div className="mb-1.5 flex items-baseline justify-between gap-3">
      {htmlFor ? (
        <label htmlFor={htmlFor} className="text-[12.5px] font-medium text-[#b5bac1]">
          {label}
        </label>
      ) : (
        <span className="text-[12.5px] font-medium text-[#b5bac1]">{label}</span>
      )}
      {count ? (
        <span className="text-[11px] text-white/30 tabular-nums" aria-hidden="true">
          {count}
        </span>
      ) : null}
    </div>
  );
}

function TextField({
  label,
  value,
  onChange,
  limit,
  placeholder,
  ltr = false,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  limit?: number;
  placeholder?: string;
  ltr?: boolean;
}) {
  const id = useId();
  return (
    <div className="min-w-0">
      <FieldLabel
        htmlFor={id}
        label={label}
        count={limit ? `${value.length}/${limit}` : undefined}
      />
      <input
        id={id}
        value={value}
        maxLength={limit}
        placeholder={placeholder}
        dir={ltr ? 'ltr' : 'auto'}
        onChange={(event) => onChange(event.target.value)}
        className={INPUT_CLASS}
      />
    </div>
  );
}

function MediaPicker({
  label,
  value,
  onChange,
  compact = false,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  compact?: boolean;
}) {
  const { t } = useT('builders');
  return (
    <ImageField
      label={label}
      value={value}
      onChange={onChange}
      trigger={({ open, toggle, hasImage }) => (
        <button
          type="button"
          onClick={toggle}
          aria-expanded={open}
          className={`group flex w-full cursor-pointer items-center gap-3 rounded-lg text-start transition-colors ${
            compact ? 'p-1.5 pe-3' : 'p-2.5'
          } ${open ? 'bg-[#1e1e23]' : 'bg-[#19191d] hover:bg-[#1e1e23]'}`}
        >
          <span
            className={`relative flex shrink-0 items-center justify-center overflow-hidden rounded-md bg-[#0f1013] text-[#4e5058] ${
              compact ? 'size-7' : 'size-12'
            }`}
          >
            {hasImage ? (
              <PreviewImage src={value} alt="" className="absolute inset-0 size-full" />
            ) : (
              <Gallery size={compact ? 14 : 18} variant="Bulk" aria-hidden="true" />
            )}
          </span>
          <span className="min-w-0">
            <span className="block truncate text-[13px] font-medium text-[#dbdee1]">{label}</span>
            {compact ? null : (
              <span className="block truncate text-[12px] text-[#80848e]">
                {hasImage ? t('embedStudio.changeImage') : t('embedStudio.addImage')}
              </span>
            )}
          </span>
        </button>
      )}
    />
  );
}

function Switch({
  checked,
  onChange,
  labelledBy,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  labelledBy: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-labelledby={labelledBy}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full transition-colors duration-150 active:scale-[0.97] ${
        checked ? 'bg-[#23a55a]' : 'bg-[#2b2d36]'
      }`}
    >
      <span
        aria-hidden="true"
        className={`inline-block size-3.5 rounded-full bg-white shadow-[0_1px_2px_rgba(0,0,0,0.4)] transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
          checked
            ? 'translate-x-[18px] rtl:-translate-x-[18px]'
            : 'translate-x-[3px] rtl:-translate-x-[3px]'
        }`}
      />
    </button>
  );
}

function ColorRow({
  value,
  onChange,
}: {
  value: string | null;
  onChange: (value: string | null) => void;
}) {
  const { t } = useT('builders');
  const id = useId();
  return (
    <div>
      <FieldLabel htmlFor={id} label={t('embedStudio.accentColor')} />
      <div className="flex items-center gap-2 rounded-md bg-[#19191d] p-1.5">
        <ColorField label={t('embedStudio.accentColor')} value={value} onChange={onChange} />
        <input
          id={id}
          dir="ltr"
          value={value ?? ''}
          placeholder={t('embedStudio.noColor')}
          onChange={(event) => {
            const next = event.target.value.trim();
            if (!next) onChange(null);
            else if (/^#?[0-9a-f]{0,6}$/i.test(next)) {
              onChange(`#${next.replace('#', '').toUpperCase()}`);
            }
          }}
          className="h-7 min-w-0 flex-1 bg-transparent font-mono text-[13px] text-white uppercase placeholder:font-sans placeholder:normal-case placeholder:text-white/25"
        />
      </div>
    </div>
  );
}

function FieldCard({
  index,
  total,
  field,
  onChange,
  onMove,
  onRemove,
}: {
  index: number;
  total: number;
  field: EmbedFieldDraft;
  onChange: (patch: Partial<EmbedFieldDraft>) => void;
  onMove: (direction: -1 | 1) => void;
  onRemove: () => void;
}) {
  const { t } = useT('builders');
  const number = index + 1;
  const nameId = useId();
  const valueId = useId();
  const inlineId = useId();

  return (
    <li className="space-y-3 rounded-lg bg-[#19191d] p-3.5">
      <div className="flex items-center gap-2">
        <span className="text-[12.5px] font-semibold text-[#dbdee1]">
          {t('embed.fieldNumber', { number })}
        </span>
        <div className="ms-auto flex items-center gap-3">
          <span className="flex items-center gap-2">
            <span id={inlineId} className="text-[12px] text-[#949ba4]">
              {t('embed.inline')}
            </span>
            <Switch
              checked={field.inline}
              onChange={(inline) => onChange({ inline })}
              labelledBy={inlineId}
            />
          </span>
          <span className="flex items-center">
            <button
              type="button"
              disabled={index === 0}
              onClick={() => onMove(-1)}
              aria-label={t('embed.moveUpAria', { label: t('embed.fieldNumber', { number }) })}
              className={ICON_BUTTON_CLASS}
            >
              <ArrowUp2 size={15} aria-hidden="true" />
            </button>
            <button
              type="button"
              disabled={index === total - 1}
              onClick={() => onMove(1)}
              aria-label={t('embed.moveDownAria', { label: t('embed.fieldNumber', { number }) })}
              className={ICON_BUTTON_CLASS}
            >
              <ArrowDown2 size={15} aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={onRemove}
              aria-label={t('embed.deleteFieldAria', { number })}
              className={`${ICON_BUTTON_CLASS} hover:text-[#f27474]`}
            >
              <Trash size={15} variant="Bulk" aria-hidden="true" />
            </button>
          </span>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)]">
        <div className="min-w-0">
          <FieldLabel
            htmlFor={nameId}
            label={t('embedStudio.fieldName')}
            count={`${field.name.length}/${EMBED_LIMITS.fieldName}`}
          />
          <input
            id={nameId}
            dir="auto"
            value={field.name}
            maxLength={EMBED_LIMITS.fieldName}
            placeholder={t('embed.fieldNamePlaceholder')}
            onChange={(event) => onChange({ name: event.target.value })}
            className={`${INSET_INPUT_CLASS} h-10`}
          />
        </div>
        <div className="min-w-0">
          <FieldLabel
            htmlFor={valueId}
            label={t('embedStudio.fieldValue')}
            count={`${field.value.length}/${EMBED_LIMITS.fieldValue}`}
          />
          <textarea
            id={valueId}
            dir="auto"
            rows={1}
            value={field.value}
            maxLength={EMBED_LIMITS.fieldValue}
            placeholder={t('embed.fieldValuePlaceholder')}
            onChange={(event) => onChange({ value: event.target.value })}
            className={`${INSET_INPUT_CLASS} block min-h-10 resize-none py-2.5 leading-5 [field-sizing:content] [unicode-bidi:plaintext]`}
          />
        </div>
      </div>
    </li>
  );
}

export function ClassicEmbedForm({
  draft,
  onChange,
}: {
  draft: EmbedDraft;
  onChange: (next: EmbedDraft) => void;
}) {
  const { t } = useT('builders');
  const timestampId = useId();
  const update = <K extends keyof EmbedDraft>(key: K, value: EmbedDraft[K]) =>
    onChange({ ...draft, [key]: value });

  const updateField = (index: number, patch: Partial<EmbedFieldDraft>) =>
    update(
      'fields',
      draft.fields.map((field, fieldIndex) =>
        fieldIndex === index ? { ...field, ...patch } : field,
      ),
    );
  const moveField = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= draft.fields.length) return;
    const next = [...draft.fields];
    const [moved] = next.splice(index, 1);
    if (moved) next.splice(target, 0, moved);
    update('fields', next);
  };
  const canAddField = draft.fields.length < EMBED_LIMITS.fields;

  return (
    <div className="divide-y divide-white/[0.05] rounded-xl bg-[#121318]">
      <Section title={t('embedStudio.messageSection')} hint={t('embedStudio.messageHint')}>
        <DiscordTextEditor
          id="studio-message-content"
          label={t('embed.messageContent')}
          rows={2}
          value={draft.content}
          maxLength={MESSAGE_CONTENT_LIMIT}
          placeholder={t('embedStudio.messagePlaceholder')}
          onChange={(content) => update('content', content)}
        />
      </Section>

      <Section title={t('embedStudio.authorSection')}>
        <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,13rem)] sm:items-end">
          <TextField
            label={t('embedStudio.authorName')}
            value={draft.author}
            onChange={(author) => update('author', author)}
            limit={EMBED_LIMITS.author}
          />
          <MediaPicker
            compact
            label={t('embed.authorIcon')}
            value={draft.authorIconUrl}
            onChange={(authorIconUrl) => update('authorIconUrl', authorIconUrl)}
          />
        </div>
      </Section>

      <Section title={t('embedStudio.bodySection')}>
        <div className="grid gap-3 sm:grid-cols-2">
          <TextField
            label={t('embed.title')}
            value={draft.title}
            onChange={(title) => update('title', title)}
            limit={EMBED_LIMITS.title}
          />
          <TextField
            label={t('embedStudio.titleLink')}
            value={draft.url}
            onChange={(url) => update('url', url)}
            placeholder="https://…"
            ltr
          />
        </div>
        <div>
          <FieldLabel label={t('embed.description')} />
          <DiscordTextEditor
            id="studio-description"
            label={t('embed.description')}
            rows={4}
            value={draft.description}
            maxLength={EMBED_LIMITS.description}
            placeholder={t('embedStudio.descriptionPlaceholder')}
            onChange={(description) => update('description', description)}
          />
        </div>
        <ColorRow value={draft.color} onChange={(color) => update('color', color)} />
      </Section>

      <Section
        title={t('embedStudio.fieldsSection')}
        hint={t('embedStudio.fieldsHint', {
          count: draft.fields.length,
          max: EMBED_LIMITS.fields,
        })}
        aside={
          <button
            type="button"
            disabled={!canAddField}
            onClick={() =>
              update('fields', [...draft.fields, { name: '', value: '', inline: true }])
            }
            className="du-btn du-btn-neutral h-8 shrink-0 px-3 text-[13px]"
          >
            <Plus size={14} aria-hidden="true" />
            {t('embed.addField')}
          </button>
        }
      >
        {draft.fields.length > 0 ? (
          <ol className="space-y-2.5">
            {draft.fields.map((field, index) => (
              <FieldCard
                key={index}
                index={index}
                total={draft.fields.length}
                field={field}
                onChange={(patch) => updateField(index, patch)}
                onMove={(direction) => moveField(index, direction)}
                onRemove={() =>
                  update(
                    'fields',
                    draft.fields.filter((_, fieldIndex) => fieldIndex !== index),
                  )
                }
              />
            ))}
          </ol>
        ) : (
          <p className="rounded-lg bg-[#19191d]/60 px-4 py-5 text-center text-[13px] text-[#80848e]">
            {t('embedStudio.noFields')}
          </p>
        )}
      </Section>

      <Section title={t('embedStudio.imagesSection')} hint={t('embedStudio.imagesHint')}>
        <div className="grid gap-3 sm:grid-cols-2">
          <MediaPicker
            label={t('embed.thumbnail')}
            value={draft.thumbnailUrl}
            onChange={(thumbnailUrl) => update('thumbnailUrl', thumbnailUrl)}
          />
          <MediaPicker
            label={t('embedStudio.largeImage')}
            value={draft.imageUrl}
            onChange={(imageUrl) => update('imageUrl', imageUrl)}
          />
        </div>
      </Section>

      <Section title={t('embed.footer')}>
        <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,13rem)] sm:items-end">
          <TextField
            label={t('embedStudio.footerText')}
            value={draft.footer}
            onChange={(footer) => update('footer', footer)}
            limit={EMBED_LIMITS.footer}
          />
          <MediaPicker
            compact
            label={t('embed.footerIcon')}
            value={draft.footerIconUrl}
            onChange={(footerIconUrl) => update('footerIconUrl', footerIconUrl)}
          />
        </div>
        <div className="flex items-center justify-between gap-4 rounded-md bg-[#19191d] px-3 py-2.5">
          <div>
            <p id={timestampId} className="text-[13px] font-medium text-[#dbdee1]">
              {t('embed.showTimestamp')}
            </p>
            <p className="text-[12px] text-[#80848e]">{t('embedStudio.timestampHint')}</p>
          </div>
          <Switch
            checked={draft.timestamp}
            onChange={(timestamp) => update('timestamp', timestamp)}
            labelledBy={timestampId}
          />
        </div>
      </Section>
    </div>
  );
}
