'use client';

import { useEffect, useMemo, useRef, useState, type ComponentType, type ReactNode } from 'react';
import Image from 'next/image';
import {
  Add,
  ArrowDown2,
  ArrowUp2,
  Clock,
  DocumentUpload,
  ExportSquare,
  Gallery,
  Link21,
  Minus,
  MouseSquare,
  SidebarRight,
  Text,
  Trash,
  type IconProps,
} from 'iconsax-reactjs';
import { LANGUAGE_METADATA } from '@discord-utils/shared';
import { useT } from 'next-i18next/client';
import { useAppLanguage } from '@/components/i18n/localized-link';
import {
  ACTION_ROW_BUTTON_LIMIT,
  buildClassicEmbedPayload,
  buildComponentsV2Payload,
  COMPONENTS_V2_MAX_COMPONENTS,
  countV2Components,
  createEmptyEmbedDraft,
  createEmptyLinkButton,
  EMBED_LIMITS,
  isHttpUrl,
  isMediaUrl,
  MEDIA_GALLERY_ITEM_LIMIT,
  MESSAGE_CONTENT_LIMIT,
  validateClassicEmbed,
  validateComponentsV2,
  type ComponentsV2Draft,
  type EmbedDraft,
  type EmbedFieldDraft,
  type LinkButtonDraft,
  type V2Block,
} from '@/lib/discord-payloads';
import { ChatFrame, ChatMessage, useNow } from '@/components/landing/discord-chat';
import { DiscordMarkdown } from '@/components/landing/discord-markdown-view';
import { DiscordTextEditor } from '@/components/ui/discord-text-editor';
import {
  BOT_AUTHOR,
  JsonPanel,
  SegmentedControl,
  ToggleChip,
  ValidationStatus,
} from '@/components/landing/builders/builder-ui';
import { ColorField } from '@/components/dashboard/embed-builder/color-field';
import { DiscordEmojiPreview, EmojiField } from '@/components/dashboard/embed-builder/emoji-field';
import { ImageField } from '@/components/dashboard/embed-builder/image-field';

type EmbedMode = 'classic' | 'v2';

const ROW = 'rounded-md bg-[#19191d]';
const BARE_INPUT = 'w-full min-w-0 bg-transparent text-xs text-white placeholder:text-white/30';
const COUNTER = 'shrink-0 text-[10px] tabular-nums text-white/35';
const ICON_BUTTON =
  'flex size-7 shrink-0 items-center justify-center rounded-md text-white/45 transition-colors hover:bg-white/[0.06] hover:text-white';

const ACTION_BUTTON_STYLE_CLASS: Record<Extract<V2Block, { type: 'action' }>['style'], string> = {
  Primary: 'bg-[#5865f2] text-white',
  Secondary: 'bg-[#4e5058] text-white',
  Success: 'bg-[#248046] text-white',
  Danger: 'bg-[#da373c] text-white',
  Link: 'bg-[#4e5058] text-white',
};

export function revokeBlobUrl(url: string) {
  if (url.startsWith('blob:')) {
    URL.revokeObjectURL(url);
  }
}

export function collectEmbedBlobUrls(draft: EmbedDraft): string[] {
  return [draft.authorIconUrl, draft.thumbnailUrl, draft.imageUrl, draft.footerIconUrl].filter(
    (url) => url.startsWith('blob:'),
  );
}

export function collectV2BlockBlobUrls(block: V2Block): string[] {
  switch (block.type) {
    case 'section':
      return block.thumbnailUrl.startsWith('blob:') ? [block.thumbnailUrl] : [];
    case 'media':
      return block.items.map((item) => item.url).filter((url) => url.startsWith('blob:'));
    case 'action':
      return collectEmbedBlobUrls(block.responseEmbed);
    default:
      return [];
  }
}

export const INITIAL_EMBED: EmbedDraft = {
  content: 'Patch notes are live 🎉',
  color: '#5865F2',
  url: 'https://discord.com',
  author: 'Discord Utils',
  authorIconUrl: '',
  title: 'Server update 1.4',
  description: 'New **Quest tracker**, faster timestamps and a cleaner dashboard.',
  thumbnailUrl: '',
  imageUrl: '',
  fields: [
    { name: 'Added', value: 'Local Mode for Quests', inline: true },
    { name: 'Fixed', value: 'Expired Quests hidden', inline: true },
  ],
  footer: 'Discord Utils · Patch notes',
  footerIconUrl: '',
  timestamp: true,
};

let blockCounter = 0;
function newId(): string {
  blockCounter += 1;
  return `block-${blockCounter}`;
}

export const INITIAL_V2: ComponentsV2Draft = {
  accentColor: '#5865F2',
  blocks: [
    {
      id: 'intro',
      type: 'section',
      content: '-# Discord Utils\n## Server update 1.4',
      accessoryType: 'button',
      button: { label: 'Read more', url: 'https://discord.com', emoji: null },
      thumbnailUrl: '',
    },
    { id: 'divider', type: 'separator', divider: true, large: false },
    {
      id: 'body',
      type: 'text',
      content:
        'New **Quest tracker**, faster timestamps and a cleaner dashboard.\n\n**Added**\nLocal Mode for Quests',
    },
    {
      id: 'links',
      type: 'buttons',
      buttons: [
        { label: 'Changelog', url: 'https://discord.com', emoji: '📜' },
        { label: 'Support', url: 'https://discord.com', emoji: null },
      ],
    },
  ],
};

function useDismiss(open: boolean, onClose: () => void) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: Event) => {
      if (ref.current && !ref.current.contains(event.target as Node)) onClose();
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('mousedown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);

  return ref;
}

function UrlPopover({
  label,
  value,
  onSave,
  trigger,
  align = 'start',
}: {
  label: string;
  value: string;
  onSave: (value: string) => void;
  trigger: (props: { open: boolean; toggle: () => void }) => ReactNode;
  align?: 'start' | 'end';
}) {
  const { t } = useT('common');
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(value);
  const ref = useDismiss(open, () => setOpen(false));

  const save = (next: string) => {
    onSave(next.trim());
    setOpen(false);
  };

  return (
    <div ref={ref} className="relative shrink-0">
      {trigger({
        open,
        toggle: () => {
          setDraft(value);
          setOpen((current) => !current);
        },
      })}
      {open ? (
        <div
          className={`absolute top-full z-40 mt-2 w-64 rounded-[10px] bg-[#18181b] p-3 shadow-2xl ${
            align === 'end' ? 'end-0' : 'start-0'
          }`}
        >
          <input
            autoFocus
            dir="ltr"
            aria-label={label}
            value={draft}
            placeholder="https://…"
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') save(draft);
            }}
            className="h-10 w-full rounded-md bg-[#111116] px-3 text-xs text-white placeholder:text-white/30"
          />
          <div className="mt-2 flex justify-end gap-2">
            {value ? (
              <button
                type="button"
                onClick={() => save('')}
                className="rounded-md bg-[#f23f43]/10 px-3 py-2 text-xs text-[#f27474]"
              >
                {t('actions.remove')}
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => save(draft)}
              className="rounded-md bg-[#5865f2] px-3 py-2 text-xs font-medium text-white"
            >
              {t('actions.save')}
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

export function PreviewImage({
  src,
  alt,
  className,
}: {
  src: string;
  alt: string;
  className: string;
}) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  if (!isMediaUrl(src) || failedSrc === src) return null;

  if (src.startsWith('blob:') || src.startsWith('data:')) {
    return (
      <div className={`relative overflow-hidden rounded ${className}`}>
        {/* blob/data previews are local only */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={src} alt={alt} className="absolute inset-0 size-full object-cover" />
      </div>
    );
  }

  return (
    <div className={`relative overflow-hidden rounded ${className}`}>
      <Image
        src={src}
        alt={alt}
        fill
        unoptimized
        sizes="400px"
        onError={() => setFailedSrc(src)}
        className="object-cover"
      />
    </div>
  );
}

function NestedEmbedEditor({
  draft,
  onChange,
}: {
  draft: EmbedDraft;
  onChange: (next: EmbedDraft) => void;
}) {
  const { t } = useT('builders');
  const update = <K extends keyof EmbedDraft>(key: K, value: EmbedDraft[K]) =>
    onChange({ ...draft, [key]: value });

  return (
    <div className="space-y-2 rounded-lg border border-white/[0.06] bg-[#0f0f12] p-3">
      <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-white/40">
        {t('embed.nestedHeading')}
      </p>
      <div className="flex items-center gap-2">
        <ColorField
          label={t('embed.nestedColor')}
          value={draft.color}
          onChange={(color) => update('color', color)}
        />
        <input
          aria-label={t('embed.nestedAuthor')}
          value={draft.author}
          placeholder={t('embed.author')}
          onChange={(event) => update('author', event.target.value)}
          className={`${BARE_INPUT} rounded-md bg-[#19191d] px-3 py-2`}
        />
      </div>
      <input
        aria-label={t('embed.nestedTitle')}
        value={draft.title}
        placeholder={t('embed.title')}
        onChange={(event) => update('title', event.target.value)}
        className={`${BARE_INPUT} rounded-md bg-[#19191d] px-3 py-2 font-semibold`}
      />
      <textarea
        aria-label={t('embed.nestedDescription')}
        rows={3}
        value={draft.description}
        placeholder={t('embed.description')}
        onChange={(event) => update('description', event.target.value)}
        className={`${BARE_INPUT} resize-y rounded-md bg-[#19191d] px-3 py-2 text-white/80`}
      />
      <div className="grid grid-cols-2 gap-2">
        <ImageField
          label={t('embed.nestedThumbnail')}
          value={draft.thumbnailUrl}
          onChange={(thumbnailUrl) => update('thumbnailUrl', thumbnailUrl)}
          trigger={({ toggle, hasImage }) => (
            <button
              type="button"
              onClick={toggle}
              className={`${ROW} flex h-16 w-full items-center justify-center overflow-hidden text-white/45 hover:text-white`}
            >
              {hasImage ? (
                <PreviewImage src={draft.thumbnailUrl} alt="" className="size-full" />
              ) : (
                <Gallery size={16} variant="Bulk" aria-hidden="true" />
              )}
            </button>
          )}
        />
        <ImageField
          label={t('embed.nestedImage')}
          value={draft.imageUrl}
          onChange={(imageUrl) => update('imageUrl', imageUrl)}
          trigger={({ toggle, hasImage }) => (
            <button
              type="button"
              onClick={toggle}
              className={`${ROW} flex h-16 w-full items-center justify-center overflow-hidden text-white/45 hover:text-white`}
            >
              {hasImage ? (
                <PreviewImage src={draft.imageUrl} alt="" className="size-full" />
              ) : (
                <DocumentUpload size={16} aria-hidden="true" />
              )}
            </button>
          )}
        />
      </div>
      <input
        aria-label={t('embed.nestedFooter')}
        value={draft.footer}
        placeholder={t('embed.footer')}
        onChange={(event) => update('footer', event.target.value)}
        className={`${BARE_INPUT} rounded-md bg-[#19191d] px-3 py-2 text-white/60`}
      />
    </div>
  );
}

function ClassicEditor({
  draft,
  onChange,
}: {
  draft: EmbedDraft;
  onChange: (next: EmbedDraft) => void;
}) {
  const { t } = useT('builders');
  const [openField, setOpenField] = useState<number | null>(null);
  const update = <K extends keyof EmbedDraft>(key: K, value: EmbedDraft[K]) =>
    onChange({ ...draft, [key]: value });
  const updateField = (index: number, patch: Partial<EmbedFieldDraft>) =>
    update(
      'fields',
      draft.fields.map((field, fieldIndex) =>
        fieldIndex === index ? { ...field, ...patch } : field,
      ),
    );

  return (
    <div className="space-y-3">
      <div>
        <DiscordTextEditor
          id="embed-message-content"
          label={t('embed.messageContent')}
          rows={2}
          value={draft.content}
          maxLength={MESSAGE_CONTENT_LIMIT}
          placeholder={t('embed.messageContent')}
          onChange={(content) => update('content', content)}
        />
      </div>

      <div className="flex rounded-[10px] bg-[#111116]">
        <div
          aria-hidden="true"
          className="w-[3px] shrink-0 rounded-s-[10px]"
          style={{ backgroundColor: draft.color ?? 'transparent' }}
        />
        <div className="min-w-0 flex-1 space-y-3 p-4">
          <div className="grid grid-cols-[minmax(0,1fr)_64px] gap-3">
            <div className="min-w-0 space-y-2.5">
              <div className={`${ROW} flex items-center gap-2 px-3 py-2`}>
                <ColorField
                  label={t('embed.embedColor')}
                  value={draft.color}
                  onChange={(color) => update('color', color)}
                />
                <UrlPopover
                  label={t('embed.titleUrl')}
                  value={draft.url}
                  onSave={(value) => update('url', value)}
                  trigger={({ toggle }) => (
                    <button
                      type="button"
                      aria-label={t('embed.titleUrl')}
                      onClick={toggle}
                      className={`${ICON_BUTTON} ${draft.url ? 'text-[#8790f8]' : ''}`}
                    >
                      <Link21
                        size={16}
                        variant={draft.url ? 'Bold' : 'Linear'}
                        aria-hidden="true"
                      />
                    </button>
                  )}
                />
                <ImageField
                  label={t('embed.authorIcon')}
                  value={draft.authorIconUrl}
                  onChange={(authorIconUrl) => update('authorIconUrl', authorIconUrl)}
                  trigger={({ toggle, hasImage }) => (
                    <button
                      type="button"
                      aria-label={t('embed.authorIcon')}
                      onClick={toggle}
                      className={`${ICON_BUTTON} overflow-hidden ${hasImage ? 'p-0' : ''}`}
                    >
                      {hasImage ? (
                        <PreviewImage src={draft.authorIconUrl} alt="" className="size-7" />
                      ) : (
                        <Gallery size={15} variant="Bulk" aria-hidden="true" />
                      )}
                    </button>
                  )}
                />
                <input
                  aria-label={t('embed.author')}
                  value={draft.author}
                  maxLength={EMBED_LIMITS.author}
                  placeholder={t('embed.author')}
                  onChange={(event) => update('author', event.target.value)}
                  className={`${BARE_INPUT} font-medium text-white/80`}
                />
                <span className={COUNTER}>
                  {draft.author.length}/{EMBED_LIMITS.author}
                </span>
              </div>
              <div className={`${ROW} flex items-center px-3 py-2.5`}>
                <input
                  aria-label={t('embed.title')}
                  value={draft.title}
                  maxLength={EMBED_LIMITS.title}
                  placeholder={t('embed.title')}
                  onChange={(event) => update('title', event.target.value)}
                  className={`${BARE_INPUT} font-semibold`}
                />
                <span className={COUNTER}>
                  {draft.title.length}/{EMBED_LIMITS.title}
                </span>
              </div>
              <DiscordTextEditor
                id="embed-description"
                label={t('embed.description')}
                rows={3}
                value={draft.description}
                maxLength={EMBED_LIMITS.description}
                placeholder={t('embed.description')}
                onChange={(description) => update('description', description)}
              />
            </div>
            <ImageField
              label={t('embed.thumbnail')}
              value={draft.thumbnailUrl}
              align="end"
              onChange={(thumbnailUrl) => update('thumbnailUrl', thumbnailUrl)}
              trigger={({ toggle, hasImage }) => (
                <button
                  type="button"
                  aria-label={t('embed.thumbnail')}
                  onClick={toggle}
                  className={`${ROW} relative flex h-16 w-16 items-center justify-center overflow-hidden text-white/45 transition-colors hover:bg-[#202025] hover:text-white`}
                >
                  {hasImage ? (
                    <PreviewImage src={draft.thumbnailUrl} alt="" className="absolute inset-0" />
                  ) : (
                    <Gallery size={18} variant="Bulk" aria-hidden="true" />
                  )}
                </button>
              )}
            />
          </div>

          <div className="space-y-2">
            <div className="flex items-center gap-3">
              <button
                type="button"
                disabled={draft.fields.length >= EMBED_LIMITS.fields}
                onClick={() => {
                  update('fields', [...draft.fields, { name: '', value: '', inline: false }]);
                  setOpenField(draft.fields.length);
                }}
                className="flex items-center gap-1 text-xs text-[#a78bfa] disabled:opacity-40"
              >
                <Add size={14} aria-hidden="true" />
                {t('embed.addField')}
              </button>
              <span className={COUNTER}>
                {draft.fields.length}/{EMBED_LIMITS.fields}
              </span>
            </div>
            {draft.fields.map((field, index) => {
              const open = openField === index;
              return (
                <div key={index} className={ROW}>
                  <div className="flex items-center gap-2 px-3 py-2">
                    <button
                      type="button"
                      aria-expanded={open}
                      onClick={() => setOpenField(open ? null : index)}
                      className="flex min-w-0 flex-1 items-center gap-2 text-start"
                    >
                      <ArrowDown2
                        size={14}
                        aria-hidden="true"
                        className={`shrink-0 text-white/40 transition-transform ${open ? 'rotate-180' : ''}`}
                      />
                      <span className="truncate text-xs font-medium text-white/85">
                        {field.name || t('embed.fieldNumber', { number: index + 1 })}
                      </span>
                    </button>
                    <ToggleChip
                      pressed={field.inline}
                      onClick={() => updateField(index, { inline: !field.inline })}
                    >
                      {t('embed.inline')}
                    </ToggleChip>
                    <button
                      type="button"
                      aria-label={t('embed.deleteFieldAria', { number: index + 1 })}
                      onClick={() => {
                        update(
                          'fields',
                          draft.fields.filter((_, fieldIndex) => fieldIndex !== index),
                        );
                        setOpenField(null);
                      }}
                      className={`${ICON_BUTTON} hover:text-[#f27474]`}
                    >
                      <Trash size={15} variant="Bulk" aria-hidden="true" />
                    </button>
                  </div>
                  {open ? (
                    <div className="space-y-2 px-3 pb-3">
                      <div className="flex items-center rounded-md bg-[#111116] px-3 py-2">
                        <input
                          aria-label={t('embed.fieldNameAria', { number: index + 1 })}
                          value={field.name}
                          maxLength={EMBED_LIMITS.fieldName}
                          placeholder={t('embed.fieldNamePlaceholder')}
                          onChange={(event) => updateField(index, { name: event.target.value })}
                          className={`${BARE_INPUT} font-semibold`}
                        />
                        <span className={COUNTER}>
                          {field.name.length}/{EMBED_LIMITS.fieldName}
                        </span>
                      </div>
                      <div className="relative rounded-md bg-[#111116] px-3 py-2">
                        <textarea
                          aria-label={t('embed.fieldValueAria', { number: index + 1 })}
                          rows={2}
                          value={field.value}
                          maxLength={EMBED_LIMITS.fieldValue}
                          placeholder={t('embed.fieldValuePlaceholder')}
                          onChange={(event) => updateField(index, { value: event.target.value })}
                          className={`${BARE_INPUT} resize-none pe-12 text-white/80`}
                        />
                        <span className={`${COUNTER} absolute end-3 bottom-2`}>
                          {field.value.length}/{EMBED_LIMITS.fieldValue}
                        </span>
                      </div>
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>

          <ImageField
            label={t('embed.image')}
            value={draft.imageUrl}
            onChange={(imageUrl) => update('imageUrl', imageUrl)}
            trigger={({ toggle, hasImage }) => (
              <button
                type="button"
                onClick={toggle}
                aria-label={t('embed.image')}
                className="flex h-24 w-full items-center justify-center overflow-hidden rounded-md bg-[#19191f] text-white/45 transition-colors hover:bg-[#1e1e25] hover:text-white"
              >
                {hasImage ? (
                  <PreviewImage src={draft.imageUrl} alt="" className="size-full" />
                ) : (
                  <span className="flex items-center gap-2 text-[11px]">
                    <Gallery size={18} variant="Bulk" aria-hidden="true" />
                    {t('embed.addImageHint')}
                  </span>
                )}
              </button>
            )}
          />

          <div className="flex items-center gap-2 rounded-md bg-[#19191f] px-3 py-2">
            <button
              type="button"
              aria-label={t('embed.showTimestamp')}
              aria-pressed={draft.timestamp}
              onClick={() => update('timestamp', !draft.timestamp)}
              className={`${ICON_BUTTON} size-6 ${draft.timestamp ? 'text-[#8790f8]' : ''}`}
            >
              <Clock size={14} variant={draft.timestamp ? 'Bold' : 'Linear'} aria-hidden="true" />
            </button>
            <ImageField
              label={t('embed.footerIcon')}
              value={draft.footerIconUrl}
              onChange={(footerIconUrl) => update('footerIconUrl', footerIconUrl)}
              trigger={({ toggle, hasImage }) => (
                <button
                  type="button"
                  aria-label={t('embed.footerIcon')}
                  onClick={toggle}
                  className={`${ICON_BUTTON} overflow-hidden ${hasImage ? 'p-0' : ''}`}
                >
                  {hasImage ? (
                    <PreviewImage src={draft.footerIconUrl} alt="" className="size-7" />
                  ) : (
                    <Gallery size={14} variant="Bulk" aria-hidden="true" />
                  )}
                </button>
              )}
            />
            <input
              aria-label={t('embed.footer')}
              value={draft.footer}
              maxLength={EMBED_LIMITS.footer}
              placeholder={t('embed.footerPlaceholder')}
              onChange={(event) => update('footer', event.target.value)}
              className={`${BARE_INPUT} text-white/60`}
            />
            <span className={COUNTER}>
              {draft.footer.length}/{EMBED_LIMITS.footer}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

const BLOCK_META: Record<
  V2Block['type'],
  { Icon: ComponentType<IconProps>; create: () => V2Block }
> = {
  text: {
    Icon: Text,
    create: () => ({ id: newId(), type: 'text', content: 'New text' }),
  },
  section: {
    Icon: SidebarRight,
    create: () => ({
      id: newId(),
      type: 'section',
      content: 'Section text',
      accessoryType: 'button',
      button: createEmptyLinkButton(),
      thumbnailUrl: '',
    }),
  },
  buttons: {
    Icon: MouseSquare,
    create: () => ({
      id: newId(),
      type: 'buttons',
      buttons: [createEmptyLinkButton()],
    }),
  },
  separator: {
    Icon: Minus,
    create: () => ({ id: newId(), type: 'separator', divider: true, large: false }),
  },
  media: {
    Icon: Gallery,
    create: () => ({
      id: newId(),
      type: 'media',
      items: [{ url: '', description: '' }],
    }),
  },
  action: {
    Icon: ExportSquare,
    create: () => ({
      id: newId(),
      type: 'action',
      label: 'Open details',
      emoji: '✨',
      style: 'Primary',
      customId: `action_${Date.now()}`,
      responseEmbed: {
        ...createEmptyEmbedDraft(),
        title: 'Response embed',
        description: 'Shown when this button is pressed.',
        color: '#5865F2',
      },
    }),
  },
};

function AddComponentMenu({ onAdd }: { onAdd: (block: V2Block) => void }) {
  const { t } = useT('builders');
  const [open, setOpen] = useState(false);
  const ref = useDismiss(open, () => setOpen(false));

  return (
    <div ref={ref} className="relative inline-block">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
        className="flex h-9 items-center gap-1.5 rounded-lg bg-[#1c1c20] px-3 text-xs font-semibold text-white/75 transition-colors hover:bg-[#27272a] hover:text-white"
      >
        <Add size={15} aria-hidden="true" />
        {t('embed.addComponent')}
      </button>
      {open ? (
        <div className="absolute bottom-full start-0 z-40 mb-2 w-60 rounded-xl bg-[#18181b] p-1.5 shadow-2xl">
          {(Object.keys(BLOCK_META) as V2Block['type'][]).map((type) => {
            const { Icon, create } = BLOCK_META[type];
            return (
              <button
                key={type}
                type="button"
                onClick={() => {
                  onAdd(create());
                  setOpen(false);
                }}
                className="flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#5865f2]/10 hover:text-[#aab1ff]"
              >
                <span>{t(`embed.blocks.${type}`)}</span>
                <span className="flex size-6 items-center justify-center rounded-md bg-white/10">
                  <Icon size={14} variant="Bulk" aria-hidden="true" />
                </span>
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}

function ButtonInputs({
  button,
  onChange,
  prefix,
}: {
  button: LinkButtonDraft;
  onChange: (button: LinkButtonDraft) => void;
  prefix: string;
}) {
  const { t } = useT('builders');

  return (
    <div className="flex min-w-0 flex-1 items-center gap-2">
      <EmojiField
        label={t('embed.emojiSuffix', { prefix })}
        value={button.emoji}
        onChange={(emoji) => onChange({ ...button, emoji })}
      />
      <div className="grid min-w-0 flex-1 grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] gap-2">
        <input
          aria-label={t('embed.labelSuffix', { prefix })}
          value={button.label}
          placeholder={t('embed.buttonLabel')}
          onChange={(event) => onChange({ ...button, label: event.target.value })}
          className={`${BARE_INPUT} rounded-md bg-[#111116] px-3 py-2`}
        />
        <input
          dir="ltr"
          aria-label={t('embed.urlSuffix', { prefix })}
          value={button.url}
          placeholder="https://…"
          onChange={(event) => onChange({ ...button, url: event.target.value })}
          className={`${BARE_INPUT} rounded-md bg-[#111116] px-3 py-2 font-mono text-[11px]`}
        />
      </div>
    </div>
  );
}

function BlockBody({ block, onChange }: { block: V2Block; onChange: (block: V2Block) => void }) {
  const { t } = useT('builders');

  switch (block.type) {
    case 'text':
      return (
        <DiscordTextEditor
          id={`v2-text-${block.id}`}
          label={t('embed.textContent')}
          rows={3}
          value={block.content}
          onChange={(content) => onChange({ ...block, content })}
        />
      );
    case 'section':
      return (
        <div className="space-y-2">
          <textarea
            aria-label={t('embed.sectionText')}
            rows={2}
            value={block.content}
            onChange={(event) => onChange({ ...block, content: event.target.value })}
            className={`${BARE_INPUT} resize-y rounded-md bg-[#111116] px-3 py-2 text-white/85`}
          />
          <div className="flex flex-wrap gap-2">
            <ToggleChip
              pressed={block.accessoryType === 'button'}
              onClick={() => onChange({ ...block, accessoryType: 'button' })}
            >
              {t('embed.buttonAccessory')}
            </ToggleChip>
            <ToggleChip
              pressed={block.accessoryType === 'thumbnail'}
              onClick={() => onChange({ ...block, accessoryType: 'thumbnail' })}
            >
              {t('embed.thumbnailAccessory')}
            </ToggleChip>
          </div>
          {block.accessoryType === 'button' ? (
            <ButtonInputs
              prefix={t('embed.accessoryButton')}
              button={block.button}
              onChange={(button) => onChange({ ...block, button })}
            />
          ) : (
            <ImageField
              label={t('embed.sectionThumbnail')}
              value={block.thumbnailUrl}
              onChange={(thumbnailUrl) => onChange({ ...block, thumbnailUrl })}
              trigger={({ toggle, hasImage }) => (
                <button
                  type="button"
                  onClick={toggle}
                  className="flex h-20 w-full items-center justify-center overflow-hidden rounded-md bg-[#111116] text-white/45 hover:text-white"
                >
                  {hasImage ? (
                    <PreviewImage src={block.thumbnailUrl} alt="" className="size-full" />
                  ) : (
                    <span className="flex items-center gap-2 text-[11px]">
                      <Gallery size={16} variant="Bulk" aria-hidden="true" />
                      {t('embed.thumbnailUploadHint')}
                    </span>
                  )}
                </button>
              )}
            />
          )}
        </div>
      );
    case 'buttons':
      return (
        <div className="space-y-2">
          {block.buttons.map((button, index) => (
            <div key={index} className="flex items-center gap-2">
              <ButtonInputs
                prefix={t('embed.buttonPrefix', { number: index + 1 })}
                button={button}
                onChange={(next) =>
                  onChange({
                    ...block,
                    buttons: block.buttons.map((item, itemIndex) =>
                      itemIndex === index ? next : item,
                    ),
                  })
                }
              />
              <button
                type="button"
                aria-label={t('embed.removeButtonAria', { number: index + 1 })}
                onClick={() =>
                  onChange({
                    ...block,
                    buttons: block.buttons.filter((_, itemIndex) => itemIndex !== index),
                  })
                }
                className={`${ICON_BUTTON} hover:text-[#f27474]`}
              >
                <Trash size={14} variant="Bulk" aria-hidden="true" />
              </button>
            </div>
          ))}
          <button
            type="button"
            disabled={block.buttons.length >= ACTION_ROW_BUTTON_LIMIT}
            onClick={() =>
              onChange({
                ...block,
                buttons: [...block.buttons, createEmptyLinkButton()],
              })
            }
            className="flex items-center gap-1 text-xs text-[#a78bfa] disabled:opacity-40"
          >
            <Add size={14} aria-hidden="true" />
            {t('embed.addButton', { count: block.buttons.length, max: ACTION_ROW_BUTTON_LIMIT })}
          </button>
        </div>
      );
    case 'separator':
      return (
        <div className="flex gap-2">
          <ToggleChip
            pressed={block.divider}
            onClick={() => onChange({ ...block, divider: !block.divider })}
          >
            {t('embed.showDivider')}
          </ToggleChip>
          <ToggleChip
            pressed={block.large}
            onClick={() => onChange({ ...block, large: !block.large })}
          >
            {t('embed.largeSpacing')}
          </ToggleChip>
        </div>
      );
    case 'media':
      return (
        <div className="space-y-2">
          {block.items.map((item, index) => (
            <div key={index} className="space-y-2 rounded-md bg-[#111116] p-2">
              <div className="flex items-start gap-2">
                <ImageField
                  label={t('embed.mediaPrefix', { number: index + 1 })}
                  value={item.url}
                  onChange={(url) =>
                    onChange({
                      ...block,
                      items: block.items.map((entry, entryIndex) =>
                        entryIndex === index ? { ...entry, url } : entry,
                      ),
                    })
                  }
                  trigger={({ toggle, hasImage }) => (
                    <button
                      type="button"
                      onClick={toggle}
                      className="flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-md bg-[#19191d] text-white/45 hover:text-white"
                    >
                      {hasImage ? (
                        <PreviewImage src={item.url} alt="" className="size-full" />
                      ) : (
                        <Gallery size={16} variant="Bulk" aria-hidden="true" />
                      )}
                    </button>
                  )}
                />
                <div className="min-w-0 flex-1 space-y-2">
                  <input
                    aria-label={t('embed.mediaDescAria', { number: index + 1 })}
                    value={item.description}
                    placeholder={t('embed.optionalDescription')}
                    onChange={(event) =>
                      onChange({
                        ...block,
                        items: block.items.map((entry, entryIndex) =>
                          entryIndex === index
                            ? { ...entry, description: event.target.value }
                            : entry,
                        ),
                      })
                    }
                    className={`${BARE_INPUT} rounded-md bg-[#19191d] px-3 py-2`}
                  />
                  <button
                    type="button"
                    aria-label={t('embed.removeMediaAria', { number: index + 1 })}
                    onClick={() => {
                      revokeBlobUrl(item.url);
                      onChange({
                        ...block,
                        items: block.items.filter((_, entryIndex) => entryIndex !== index),
                      });
                    }}
                    className="text-[11px] text-[#f27474]"
                  >
                    {t('embed.removeItem')}
                  </button>
                </div>
              </div>
            </div>
          ))}
          <button
            type="button"
            disabled={block.items.length >= MEDIA_GALLERY_ITEM_LIMIT}
            onClick={() =>
              onChange({
                ...block,
                items: [...block.items, { url: '', description: '' }],
              })
            }
            className="flex items-center gap-1 text-xs text-[#a78bfa] disabled:opacity-40"
          >
            <Add size={14} aria-hidden="true" />
            {t('embed.addMedia', { count: block.items.length, max: MEDIA_GALLERY_ITEM_LIMIT })}
          </button>
        </div>
      );
    case 'action':
      return (
        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <EmojiField
              label={t('embed.actionEmoji')}
              value={block.emoji}
              onChange={(emoji) => onChange({ ...block, emoji })}
            />
            <input
              aria-label={t('embed.actionLabel')}
              value={block.label}
              placeholder={t('embed.actionLabelPlaceholder')}
              onChange={(event) => onChange({ ...block, label: event.target.value })}
              className={`${BARE_INPUT} rounded-md bg-[#111116] px-3 py-2`}
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <label className="space-y-1">
              <span className="text-[10px] uppercase tracking-[0.06em] text-white/35">
                {t('embed.style')}
              </span>
              <select
                value={block.style}
                onChange={(event) =>
                  onChange({
                    ...block,
                    style: event.target.value as Extract<V2Block, { type: 'action' }>['style'],
                  })
                }
                className="h-9 w-full rounded-md bg-[#111116] px-2 text-xs text-white"
              >
                <option value="Primary">{t('embed.styles.Primary')}</option>
                <option value="Secondary">{t('embed.styles.Secondary')}</option>
                <option value="Success">{t('embed.styles.Success')}</option>
                <option value="Danger">{t('embed.styles.Danger')}</option>
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-[10px] uppercase tracking-[0.06em] text-white/35">
                custom_id
              </span>
              <input
                dir="ltr"
                value={block.customId}
                onChange={(event) => onChange({ ...block, customId: event.target.value })}
                className={`${BARE_INPUT} h-9 rounded-md bg-[#111116] px-3 font-mono text-[11px]`}
              />
            </label>
          </div>
          <NestedEmbedEditor
            draft={block.responseEmbed}
            onChange={(responseEmbed) => onChange({ ...block, responseEmbed })}
          />
        </div>
      );
  }
}

export function ComponentsV2Editor({
  draft,
  onChange,
}: {
  draft: ComponentsV2Draft;
  onChange: (next: ComponentsV2Draft) => void;
}) {
  const { t } = useT('builders');
  const setBlocks = (blocks: V2Block[]) => onChange({ ...draft, blocks });
  const move = (index: number, step: number) => {
    const target = index + step;
    if (target < 0 || target >= draft.blocks.length) return;
    const blocks = [...draft.blocks];
    const [moved] = blocks.splice(index, 1);
    if (!moved) return;
    blocks.splice(target, 0, moved);
    setBlocks(blocks);
  };

  return (
    <div className="space-y-3">
      <div className="flex rounded-[10px] bg-[#111116]">
        <div
          aria-hidden="true"
          className="w-[3px] shrink-0 rounded-s-[10px]"
          style={{ backgroundColor: draft.accentColor ?? 'transparent' }}
        />
        <div className="min-w-0 flex-1 space-y-2.5 p-4">
          <div className={`${ROW} flex items-center gap-2 px-3 py-2`}>
            <ColorField
              label={t('embed.containerAccentColor')}
              value={draft.accentColor}
              onChange={(accentColor) => onChange({ ...draft, accentColor })}
            />
            <span className="flex-1 text-xs font-semibold text-white">
              {t('embed.container')}
              {draft.accentColor ? '' : t('embed.noAccentSuffix')}
            </span>
            <span className={COUNTER}>
              {t('embed.componentsCount', {
                count: countV2Components(draft),
                max: COMPONENTS_V2_MAX_COMPONENTS,
              })}
            </span>
          </div>

          {draft.blocks.map((block, index) => {
            const { Icon } = BLOCK_META[block.type];
            const label = t(`embed.blocks.${block.type}`);
            return (
              <div key={block.id} className={`${ROW} space-y-2.5 p-3`}>
                <div className="flex items-center gap-2">
                  <span className="flex size-6 items-center justify-center rounded-md bg-white/[0.06] text-white/70">
                    <Icon size={14} variant="Bulk" aria-hidden="true" />
                  </span>
                  <span className="flex-1 text-xs font-semibold text-white/85">{label}</span>
                  <button
                    type="button"
                    aria-label={t('embed.moveUpAria', { label })}
                    disabled={index === 0}
                    onClick={() => move(index, -1)}
                    className={`${ICON_BUTTON} disabled:opacity-30`}
                  >
                    <ArrowUp2 size={14} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    aria-label={t('embed.moveDownAria', { label })}
                    disabled={index === draft.blocks.length - 1}
                    onClick={() => move(index, 1)}
                    className={`${ICON_BUTTON} disabled:opacity-30`}
                  >
                    <ArrowDown2 size={14} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    aria-label={t('embed.deleteBlockAria', { label })}
                    onClick={() => {
                      collectV2BlockBlobUrls(block).forEach(revokeBlobUrl);
                      setBlocks(draft.blocks.filter((item) => item.id !== block.id));
                    }}
                    className={`${ICON_BUTTON} hover:text-[#f27474]`}
                  >
                    <Trash size={14} variant="Bulk" aria-hidden="true" />
                  </button>
                </div>
                <BlockBody
                  block={block}
                  onChange={(next) =>
                    setBlocks(draft.blocks.map((item) => (item.id === block.id ? next : item)))
                  }
                />
              </div>
            );
          })}

          {draft.blocks.length === 0 ? (
            <p className="py-4 text-center text-xs text-white/35">{t('embed.emptyContainer')}</p>
          ) : null}
        </div>
      </div>
      <AddComponentMenu onAdd={(block) => setBlocks([...draft.blocks, block])} />
    </div>
  );
}

function LinkButtonPreview({ label, emoji }: { label: string; emoji?: string | null }) {
  const { t } = useT('builders');

  return (
    <span className="flex h-8 shrink-0 items-center gap-1.5 rounded-lg bg-[#4e5058] px-3 text-sm font-medium text-white">
      {emoji ? <DiscordEmojiPreview value={emoji} /> : null}
      {label || t('embed.buttonFallback')}
      <ExportSquare size={14} aria-hidden="true" className="rtl:-scale-x-100" />
    </span>
  );
}

export function ClassicEmbedPreview({ draft, now }: { draft: EmbedDraft; now: number | null }) {
  const { t } = useT('builders');
  const language = useAppLanguage();
  const intlLocale = LANGUAGE_METADATA[language].intlLocale;
  const clockFormat = useMemo(
    () => new Intl.DateTimeFormat(intlLocale, { timeStyle: 'short' }),
    [intlLocale],
  );
  const fields = draft.fields.filter((field) => field.name.trim() || field.value.trim());

  return (
    <div className="space-y-1.5">
      {draft.content.trim() ? <DiscordMarkdown source={draft.content} now={now} /> : null}
      <div
        className="max-w-[520px] rounded-[4px] border-s-4 bg-[#232428] p-4"
        style={{
          borderInlineStartColor: draft.color ?? 'transparent',
        }}
      >
        <div className="flex gap-4">
          <div className="min-w-0 flex-1 space-y-2">
            {draft.author.trim() ? (
              <div className="flex items-center gap-2">
                <PreviewImage src={draft.authorIconUrl} alt="" className="size-6 rounded-full" />
                <p className="text-sm font-semibold text-white">{draft.author}</p>
              </div>
            ) : null}
            {draft.title.trim() ? (
              <p
                className={`text-base font-semibold ${isHttpUrl(draft.url) ? 'text-[#00a8fc]' : 'text-white'}`}
              >
                {draft.title}
              </p>
            ) : null}
            {draft.description.trim() ? (
              <DiscordMarkdown source={draft.description} now={now} />
            ) : null}
            {fields.length ? (
              <div className="grid grid-cols-3 gap-x-4 gap-y-2 pt-1">
                {fields.map((field, index) => (
                  <div key={index} className={field.inline ? 'col-span-1' : 'col-span-3'}>
                    <p className="text-sm font-semibold text-white">{field.name}</p>
                    <DiscordMarkdown source={field.value} now={now} />
                  </div>
                ))}
              </div>
            ) : null}
          </div>
          <PreviewImage src={draft.thumbnailUrl} alt="" className="size-20 shrink-0" />
        </div>
        <PreviewImage src={draft.imageUrl} alt="" className="mt-4 aspect-video w-full" />
        {draft.footer.trim() || draft.timestamp ? (
          <div className="mt-2 flex items-center gap-2 text-xs text-white/60">
            <PreviewImage src={draft.footerIconUrl} alt="" className="size-4 rounded-full" />
            <p>
              {draft.footer}
              {draft.footer.trim() && draft.timestamp ? ' • ' : ''}
              {draft.timestamp && now ? t('chat.todayAt', { time: clockFormat.format(now) }) : ''}
            </p>
          </div>
        ) : null}
      </div>
    </div>
  );
}

export function ComponentsV2Preview({
  draft,
  now,
}: {
  draft: ComponentsV2Draft;
  now: number | null;
}) {
  const { t } = useT('builders');

  return (
    <div
      className="max-w-[520px] space-y-3 rounded-lg border-s-4 bg-[#232428] p-4"
      style={{
        borderInlineStartColor: draft.accentColor ?? 'transparent',
      }}
    >
      {draft.blocks.map((block) => {
        switch (block.type) {
          case 'text':
            return <DiscordMarkdown key={block.id} source={block.content} now={now} />;
          case 'section':
            return (
              <div key={block.id} className="flex items-start justify-between gap-4">
                <DiscordMarkdown source={block.content} now={now} />
                {block.accessoryType === 'thumbnail' ? (
                  <PreviewImage src={block.thumbnailUrl} alt="" className="size-16 shrink-0" />
                ) : (
                  <LinkButtonPreview label={block.button.label} emoji={block.button.emoji} />
                )}
              </div>
            );
          case 'buttons':
            return (
              <div key={block.id} className="flex flex-wrap gap-2">
                {block.buttons.map((button, index) => (
                  <LinkButtonPreview key={index} label={button.label} emoji={button.emoji} />
                ))}
              </div>
            );
          case 'separator':
            return (
              <div key={block.id} className={block.large ? 'py-3' : 'py-1'}>
                {block.divider ? <hr className="border-white/[0.08]" /> : null}
              </div>
            );
          case 'media':
            return (
              <div key={block.id} className="grid grid-cols-2 gap-2">
                {block.items.map((item, index) => (
                  <div key={index} className="space-y-1">
                    <PreviewImage src={item.url} alt="" className="aspect-video w-full" />
                    {item.description.trim() ? (
                      <p className="text-[11px] text-white/50">{item.description}</p>
                    ) : null}
                  </div>
                ))}
              </div>
            );
          case 'action':
            return (
              <div key={block.id} className="space-y-2">
                <span
                  className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-sm font-medium ${ACTION_BUTTON_STYLE_CLASS[block.style]}`}
                >
                  {block.emoji ? <DiscordEmojiPreview value={block.emoji} /> : null}
                  {block.label || t('embed.actionFallback')}
                </span>
                <div className="rounded-md border border-white/10 bg-black/20 p-2">
                  <p className="mb-1 text-[10px] uppercase tracking-[0.08em] text-white/35">
                    {t('embed.nestedResponse')}
                  </p>
                  <ClassicEmbedPreview draft={{ ...block.responseEmbed, content: '' }} now={now} />
                </div>
              </div>
            );
        }
      })}
      {draft.blocks.length === 0 ? (
        <p className="text-sm text-white/35">{t('embed.emptyContainerPreview')}</p>
      ) : null}
    </div>
  );
}

export const EMPTY_V2: ComponentsV2Draft = { accentColor: '#5865F2', blocks: [] };

export function EmbedBuilderDemo() {
  const { t } = useT('builders');
  const now = useNow();
  const [mode, setMode] = useState<EmbedMode>('classic');
  const [embed, setEmbed] = useState<EmbedDraft>(INITIAL_EMBED);
  const [v2, setV2] = useState<ComponentsV2Draft>(INITIAL_V2);
  const latestDraftsRef = useRef({ embed, v2 });

  useEffect(() => {
    latestDraftsRef.current = { embed, v2 };
  }, [embed, v2]);

  useEffect(() => {
    return () => {
      const { embed: lastEmbed, v2: lastV2 } = latestDraftsRef.current;
      collectEmbedBlobUrls(lastEmbed).forEach(revokeBlobUrl);
      lastV2.blocks.flatMap(collectV2BlockBlobUrls).forEach(revokeBlobUrl);
    };
  }, []);

  const issues = useMemo(
    () => (mode === 'classic' ? validateClassicEmbed(embed) : validateComponentsV2(v2)),
    [embed, v2, mode],
  );
  const classicTimestampIso =
    mode === 'classic' && embed.timestamp ? new Date(now ?? 0).toISOString() : '';
  const payload = useMemo(
    () =>
      mode === 'classic'
        ? buildClassicEmbedPayload(embed, classicTimestampIso)
        : buildComponentsV2Payload(v2),
    [embed, v2, mode, classicTimestampIso],
  );

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <SegmentedControl
            label={t('embed.messageFormatAria')}
            value={mode}
            onChange={setMode}
            options={[
              { value: 'classic', label: t('embed.classicEmbed') },
              { value: 'v2', label: t('embed.componentsV2') },
            ]}
          />
        </div>

        {mode === 'classic' ? (
          <ClassicEditor draft={embed} onChange={setEmbed} />
        ) : (
          <ComponentsV2Editor draft={v2} onChange={setV2} />
        )}

        <ValidationStatus issues={issues} />
      </div>

      <div className="space-y-4">
        <ChatFrame channel="announcements">
          <ChatMessage
            now={now}
            name={BOT_AUTHOR.name}
            avatar={BOT_AUTHOR.avatar}
            nameColor="#ffffff"
            badge="APP"
          >
            {mode === 'classic' ? (
              <ClassicEmbedPreview draft={embed} now={now} />
            ) : (
              <ComponentsV2Preview draft={v2} now={now} />
            )}
          </ChatMessage>
        </ChatFrame>
        <JsonPanel
          value={payload}
          label={mode === 'classic' ? 'embed.json' : 'components-v2.json'}
        />
      </div>
    </div>
  );
}
