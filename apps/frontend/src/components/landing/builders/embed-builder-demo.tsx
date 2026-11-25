'use client';

import { useEffect, useMemo, useRef, useState, type ComponentType, type ReactNode } from 'react';
import Image from 'next/image';
import {
  Add,
  ArrowDown2,
  ArrowUp2,
  Clock,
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
import {
  ACTION_ROW_BUTTON_LIMIT,
  buildClassicEmbedPayload,
  buildComponentsV2Payload,
  COMPONENTS_V2_MAX_COMPONENTS,
  countV2Components,
  EMBED_LIMITS,
  isHttpUrl,
  MESSAGE_CONTENT_LIMIT,
  validateClassicEmbed,
  validateComponentsV2,
  type ComponentsV2Draft,
  type EmbedDraft,
  type EmbedFieldDraft,
  type LinkButtonDraft,
  type V2Block,
} from '@/lib/discord-payloads';
import { ChatFrame, ChatMessage, CLOCK_FORMAT, useNow } from '@/components/landing/discord-chat';
import { DiscordMarkdown } from '@/components/landing/discord-markdown-view';
import {
  BOT_AUTHOR,
  JsonPanel,
  ToggleChip,
  ValidationStatus,
} from '@/components/landing/builders/builder-ui';

type EmbedMode = 'classic' | 'v2';

const ROW = 'rounded-md bg-[#19191d]';
const BARE_INPUT =
  'w-full min-w-0 bg-transparent text-xs text-white outline-none placeholder:text-white/30';
const COUNTER = 'shrink-0 text-[10px] tabular-nums text-white/35';
const ICON_BUTTON =
  'flex size-7 shrink-0 items-center justify-center rounded-md text-white/45 transition-colors outline-none hover:bg-white/[0.06] hover:text-white';

const INITIAL_EMBED: EmbedDraft = {
  content: 'Patch notes are live 🎉',
  color: '#5865F2',
  url: 'https://discord.com',
  author: 'Discord Utils',
  title: 'Server update 1.4',
  description: 'New **Quest tracker**, faster timestamps and a cleaner dashboard.',
  thumbnailUrl: '',
  imageUrl: '',
  fields: [
    { name: 'Added', value: 'Local Mode for Quests', inline: true },
    { name: 'Fixed', value: 'Expired Quests hidden', inline: true },
  ],
  footer: 'Discord Utils · Patch notes',
  timestamp: true,
};

let blockCounter = 0;
function newId(): string {
  blockCounter += 1;
  return `block-${blockCounter}`;
}

const INITIAL_V2: ComponentsV2Draft = {
  accentColor: '#5865F2',
  blocks: [
    {
      id: 'intro',
      type: 'section',
      content: '-# Discord Utils\n## Server update 1.4',
      button: { label: 'Read more', url: 'https://discord.com' },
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
        { label: 'Changelog', url: 'https://discord.com' },
        { label: 'Support', url: 'https://discord.com' },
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
            align === 'end' ? 'right-0' : 'left-0'
          }`}
        >
          <input
            autoFocus
            aria-label={label}
            value={draft}
            placeholder="https://…"
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') save(draft);
            }}
            className="h-10 w-full rounded-md bg-[#111116] px-3 text-xs text-white outline-none placeholder:text-white/30"
          />
          <div className="mt-2 flex justify-end gap-2">
            {value ? (
              <button
                type="button"
                onClick={() => save('')}
                className="rounded-md bg-[#f23f43]/10 px-3 py-2 text-xs text-[#f27474] outline-none"
              >
                Remove
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => save(draft)}
              className="rounded-md bg-[#5865f2] px-3 py-2 text-xs font-medium text-white outline-none"
            >
              Save
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function ColorSwatch({
  value,
  onChange,
  label,
}: {
  value: string;
  onChange: (value: string) => void;
  label: string;
}) {
  return (
    <label className="relative size-7 shrink-0 cursor-pointer overflow-hidden rounded-md">
      <span className="sr-only">{label}</span>
      <span aria-hidden="true" className="absolute inset-0" style={{ backgroundColor: value }} />
      <input
        type="color"
        value={/^#[0-9a-f]{6}$/i.test(value) ? value : '#5865f2'}
        onChange={(event) => onChange(event.target.value.toUpperCase())}
        className="absolute inset-0 size-full cursor-pointer opacity-0"
      />
    </label>
  );
}

function PreviewImage({ src, alt, className }: { src: string; alt: string; className: string }) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  if (!isHttpUrl(src) || failedSrc === src) return null;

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

function ClassicEditor({
  draft,
  onChange,
}: {
  draft: EmbedDraft;
  onChange: (next: EmbedDraft) => void;
}) {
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
      <div className="relative rounded-md bg-[#18181b]/60 p-3">
        <textarea
          aria-label="Message content"
          rows={2}
          value={draft.content}
          placeholder="Message content"
          onChange={(event) => update('content', event.target.value)}
          className={`${BARE_INPUT} resize-none pr-14 text-sm`}
        />
        <span className={`${COUNTER} absolute top-3 right-3`}>
          {draft.content.length}/{MESSAGE_CONTENT_LIMIT}
        </span>
      </div>

      <div className="flex rounded-[10px] bg-[#111116]">
        <div
          aria-hidden="true"
          className="w-[3px] shrink-0 rounded-l-[10px]"
          style={{ backgroundColor: draft.color }}
        />
        <div className="min-w-0 flex-1 space-y-3 p-4">
          <div className="grid grid-cols-[minmax(0,1fr)_64px] gap-3">
            <div className="min-w-0 space-y-2.5">
              <div className={`${ROW} flex items-center gap-2 px-3 py-2`}>
                <ColorSwatch
                  label="Embed color"
                  value={draft.color}
                  onChange={(value) => update('color', value)}
                />
                <UrlPopover
                  label="Title URL"
                  value={draft.url}
                  onSave={(value) => update('url', value)}
                  trigger={({ toggle }) => (
                    <button
                      type="button"
                      aria-label="Title URL"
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
                <input
                  aria-label="Author"
                  value={draft.author}
                  maxLength={EMBED_LIMITS.author}
                  placeholder="Author"
                  onChange={(event) => update('author', event.target.value)}
                  className={`${BARE_INPUT} font-medium text-white/80`}
                />
                <span className={COUNTER}>
                  {draft.author.length}/{EMBED_LIMITS.author}
                </span>
              </div>
              <div className={`${ROW} flex items-center px-3 py-2.5`}>
                <input
                  aria-label="Title"
                  value={draft.title}
                  maxLength={EMBED_LIMITS.title}
                  placeholder="Title"
                  onChange={(event) => update('title', event.target.value)}
                  className={`${BARE_INPUT} font-semibold`}
                />
                <span className={COUNTER}>
                  {draft.title.length}/{EMBED_LIMITS.title}
                </span>
              </div>
              <div className={`${ROW} relative px-3 py-3`}>
                <textarea
                  aria-label="Description"
                  rows={3}
                  value={draft.description}
                  maxLength={EMBED_LIMITS.description}
                  placeholder="Description"
                  onChange={(event) => update('description', event.target.value)}
                  className={`${BARE_INPUT} resize-y pr-12 text-white/80`}
                />
                <span className={`${COUNTER} absolute right-3 bottom-2`}>
                  {draft.description.length}/{EMBED_LIMITS.description}
                </span>
              </div>
            </div>
            <UrlPopover
              label="Thumbnail URL"
              value={draft.thumbnailUrl}
              align="end"
              onSave={(value) => update('thumbnailUrl', value)}
              trigger={({ toggle }) => (
                <button
                  type="button"
                  aria-label="Thumbnail"
                  onClick={toggle}
                  className={`${ROW} relative flex h-16 w-16 items-center justify-center overflow-hidden text-white/45 transition-colors outline-none hover:bg-[#202025] hover:text-white`}
                >
                  {isHttpUrl(draft.thumbnailUrl) ? (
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
                className="flex items-center gap-1 text-xs text-[#a78bfa] outline-none disabled:opacity-40"
              >
                <Add size={14} aria-hidden="true" />
                Add field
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
                      className="flex min-w-0 flex-1 items-center gap-2 text-left outline-none"
                    >
                      <ArrowDown2
                        size={14}
                        aria-hidden="true"
                        className={`shrink-0 text-white/40 transition-transform ${open ? 'rotate-180' : ''}`}
                      />
                      <span className="truncate text-xs font-medium text-white/85">
                        {field.name || `Field ${index + 1}`}
                      </span>
                    </button>
                    <ToggleChip
                      pressed={field.inline}
                      onClick={() => updateField(index, { inline: !field.inline })}
                    >
                      Inline
                    </ToggleChip>
                    <button
                      type="button"
                      aria-label={`Delete field ${index + 1}`}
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
                          aria-label={`Field ${index + 1} name`}
                          value={field.name}
                          maxLength={EMBED_LIMITS.fieldName}
                          placeholder="Field name"
                          onChange={(event) => updateField(index, { name: event.target.value })}
                          className={`${BARE_INPUT} font-semibold`}
                        />
                        <span className={COUNTER}>
                          {field.name.length}/{EMBED_LIMITS.fieldName}
                        </span>
                      </div>
                      <div className="relative rounded-md bg-[#111116] px-3 py-2">
                        <textarea
                          aria-label={`Field ${index + 1} value`}
                          rows={2}
                          value={field.value}
                          maxLength={EMBED_LIMITS.fieldValue}
                          placeholder="Field value"
                          onChange={(event) => updateField(index, { value: event.target.value })}
                          className={`${BARE_INPUT} resize-none pr-12 text-white/80`}
                        />
                        <span className={`${COUNTER} absolute right-3 bottom-2`}>
                          {field.value.length}/{EMBED_LIMITS.fieldValue}
                        </span>
                      </div>
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>

          <UrlPopover
            label="Image URL"
            value={draft.imageUrl}
            onSave={(value) => update('imageUrl', value)}
            trigger={({ toggle }) => (
              <button
                type="button"
                onClick={toggle}
                aria-label="Image"
                className="flex h-24 w-full items-center justify-center overflow-hidden rounded-md bg-[#19191f] text-white/45 transition-colors outline-none hover:bg-[#1e1e25] hover:text-white"
              >
                {isHttpUrl(draft.imageUrl) ? (
                  <PreviewImage src={draft.imageUrl} alt="" className="size-full" />
                ) : (
                  <span className="flex items-center gap-2 text-[11px]">
                    <Gallery size={18} variant="Bulk" aria-hidden="true" />
                    Add image URL
                  </span>
                )}
              </button>
            )}
          />

          <div className="flex items-center gap-2 rounded-md bg-[#19191f] px-3 py-2">
            <button
              type="button"
              aria-label="Show timestamp"
              aria-pressed={draft.timestamp}
              onClick={() => update('timestamp', !draft.timestamp)}
              className={`${ICON_BUTTON} size-6 ${draft.timestamp ? 'text-[#8790f8]' : ''}`}
            >
              <Clock size={14} variant={draft.timestamp ? 'Bold' : 'Linear'} aria-hidden="true" />
            </button>
            <input
              aria-label="Footer"
              value={draft.footer}
              maxLength={EMBED_LIMITS.footer}
              placeholder="Footer text"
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
  { label: string; Icon: ComponentType<IconProps>; create: () => V2Block }
> = {
  text: {
    label: 'Text',
    Icon: Text,
    create: () => ({ id: newId(), type: 'text', content: 'New text' }),
  },
  section: {
    label: 'Section + button',
    Icon: SidebarRight,
    create: () => ({
      id: newId(),
      type: 'section',
      content: 'Section text',
      button: { label: 'Open', url: 'https://discord.com' },
    }),
  },
  buttons: {
    label: 'Link buttons',
    Icon: MouseSquare,
    create: () => ({
      id: newId(),
      type: 'buttons',
      buttons: [{ label: 'Visit', url: 'https://discord.com' }],
    }),
  },
  separator: {
    label: 'Separator',
    Icon: Minus,
    create: () => ({ id: newId(), type: 'separator', divider: true, large: false }),
  },
};

function AddComponentMenu({ onAdd }: { onAdd: (block: V2Block) => void }) {
  const [open, setOpen] = useState(false);
  const ref = useDismiss(open, () => setOpen(false));

  return (
    <div ref={ref} className="relative inline-block">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
        className="flex h-9 items-center gap-1.5 rounded-lg bg-[#1c1c20] px-3 text-xs font-semibold text-white/75 transition-colors outline-none hover:bg-[#27272a] hover:text-white"
      >
        <Add size={15} aria-hidden="true" />
        Add Component
      </button>
      {open ? (
        <div className="absolute bottom-full left-0 z-40 mb-2 w-52 rounded-xl bg-[#18181b] p-1.5 shadow-2xl">
          {(Object.keys(BLOCK_META) as V2Block['type'][]).map((type) => {
            const { label, Icon, create } = BLOCK_META[type];
            return (
              <button
                key={type}
                type="button"
                onClick={() => {
                  onAdd(create());
                  setOpen(false);
                }}
                className="flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-xs font-semibold text-white transition-colors outline-none hover:bg-[#5865f2]/10 hover:text-[#aab1ff]"
              >
                <span>{label}</span>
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
  return (
    <div className="grid min-w-0 flex-1 grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] gap-2">
      <input
        aria-label={`${prefix} label`}
        value={button.label}
        placeholder="Label"
        onChange={(event) => onChange({ ...button, label: event.target.value })}
        className={`${BARE_INPUT} rounded-md bg-[#111116] px-3 py-2`}
      />
      <input
        aria-label={`${prefix} URL`}
        value={button.url}
        placeholder="https://…"
        onChange={(event) => onChange({ ...button, url: event.target.value })}
        className={`${BARE_INPUT} rounded-md bg-[#111116] px-3 py-2 font-mono text-[11px]`}
      />
    </div>
  );
}

function BlockBody({ block, onChange }: { block: V2Block; onChange: (block: V2Block) => void }) {
  switch (block.type) {
    case 'text':
      return (
        <textarea
          aria-label="Text content"
          rows={3}
          value={block.content}
          onChange={(event) => onChange({ ...block, content: event.target.value })}
          className={`${BARE_INPUT} resize-y rounded-md bg-[#111116] px-3 py-2 text-white/85`}
        />
      );
    case 'section':
      return (
        <div className="space-y-2">
          <textarea
            aria-label="Section text"
            rows={2}
            value={block.content}
            onChange={(event) => onChange({ ...block, content: event.target.value })}
            className={`${BARE_INPUT} resize-y rounded-md bg-[#111116] px-3 py-2 text-white/85`}
          />
          <ButtonInputs
            prefix="Accessory button"
            button={block.button}
            onChange={(button) => onChange({ ...block, button })}
          />
        </div>
      );
    case 'buttons':
      return (
        <div className="space-y-2">
          {block.buttons.map((button, index) => (
            <div key={index} className="flex items-center gap-2">
              <ButtonInputs
                prefix={`Button ${index + 1}`}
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
                aria-label={`Remove button ${index + 1}`}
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
                buttons: [...block.buttons, { label: 'Link', url: 'https://discord.com' }],
              })
            }
            className="flex items-center gap-1 text-xs text-[#a78bfa] outline-none disabled:opacity-40"
          >
            <Add size={14} aria-hidden="true" />
            Add button {block.buttons.length}/{ACTION_ROW_BUTTON_LIMIT}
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
            Show divider
          </ToggleChip>
          <ToggleChip
            pressed={block.large}
            onClick={() => onChange({ ...block, large: !block.large })}
          >
            Large spacing
          </ToggleChip>
        </div>
      );
  }
}

function ComponentsV2Editor({
  draft,
  onChange,
}: {
  draft: ComponentsV2Draft;
  onChange: (next: ComponentsV2Draft) => void;
}) {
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
          className="w-[3px] shrink-0 rounded-l-[10px]"
          style={{ backgroundColor: draft.accentColor }}
        />
        <div className="min-w-0 flex-1 space-y-2.5 p-4">
          <div className={`${ROW} flex items-center gap-2 px-3 py-2`}>
            <ColorSwatch
              label="Container accent color"
              value={draft.accentColor}
              onChange={(accentColor) => onChange({ ...draft, accentColor })}
            />
            <span className="flex-1 text-xs font-semibold text-white">Container</span>
            <span className={COUNTER}>
              {countV2Components(draft)}/{COMPONENTS_V2_MAX_COMPONENTS} components
            </span>
          </div>

          {draft.blocks.map((block, index) => {
            const { label, Icon } = BLOCK_META[block.type];
            return (
              <div key={block.id} className={`${ROW} space-y-2.5 p-3`}>
                <div className="flex items-center gap-2">
                  <span className="flex size-6 items-center justify-center rounded-md bg-white/[0.06] text-white/70">
                    <Icon size={14} variant="Bulk" aria-hidden="true" />
                  </span>
                  <span className="flex-1 text-xs font-semibold text-white/85">{label}</span>
                  <button
                    type="button"
                    aria-label={`Move ${label} up`}
                    disabled={index === 0}
                    onClick={() => move(index, -1)}
                    className={`${ICON_BUTTON} disabled:opacity-30`}
                  >
                    <ArrowUp2 size={14} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    aria-label={`Move ${label} down`}
                    disabled={index === draft.blocks.length - 1}
                    onClick={() => move(index, 1)}
                    className={`${ICON_BUTTON} disabled:opacity-30`}
                  >
                    <ArrowDown2 size={14} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    aria-label={`Delete ${label}`}
                    onClick={() => setBlocks(draft.blocks.filter((item) => item.id !== block.id))}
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
            <p className="py-4 text-center text-xs text-white/35">
              Empty container. Add a component below.
            </p>
          ) : null}
        </div>
      </div>
      <AddComponentMenu onAdd={(block) => setBlocks([...draft.blocks, block])} />
    </div>
  );
}

function LinkButtonPreview({ label }: { label: string }) {
  return (
    <span className="flex h-8 shrink-0 items-center gap-1.5 rounded-lg bg-[#4e5058] px-3 text-sm font-medium text-white">
      {label || 'Button'}
      <ExportSquare size={14} aria-hidden="true" />
    </span>
  );
}

function ClassicEmbedPreview({ draft, now }: { draft: EmbedDraft; now: number | null }) {
  const fields = draft.fields.filter((field) => field.name.trim() || field.value.trim());

  return (
    <div className="space-y-1.5">
      {draft.content.trim() ? <DiscordMarkdown source={draft.content} now={now} /> : null}
      <div
        className="max-w-[520px] rounded-[4px] border-l-4 bg-[#232428] p-4 pr-4"
        style={{ borderLeftColor: draft.color }}
      >
        <div className="flex gap-4">
          <div className="min-w-0 flex-1 space-y-2">
            {draft.author.trim() ? (
              <p className="text-sm font-semibold text-white">{draft.author}</p>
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
          <p className="mt-2 text-xs text-white/60">
            {draft.footer}
            {draft.footer.trim() && draft.timestamp ? ' • ' : ''}
            {draft.timestamp && now ? `Today at ${CLOCK_FORMAT.format(now)}` : ''}
          </p>
        ) : null}
      </div>
    </div>
  );
}

function ComponentsV2Preview({ draft, now }: { draft: ComponentsV2Draft; now: number | null }) {
  return (
    <div
      className="max-w-[520px] space-y-3 rounded-lg border-l-4 bg-[#232428] p-4"
      style={{ borderLeftColor: draft.accentColor }}
    >
      {draft.blocks.map((block) => {
        switch (block.type) {
          case 'text':
            return <DiscordMarkdown key={block.id} source={block.content} now={now} />;
          case 'section':
            return (
              <div key={block.id} className="flex items-start justify-between gap-4">
                <DiscordMarkdown source={block.content} now={now} />
                <LinkButtonPreview label={block.button.label} />
              </div>
            );
          case 'buttons':
            return (
              <div key={block.id} className="flex flex-wrap gap-2">
                {block.buttons.map((button, index) => (
                  <LinkButtonPreview key={index} label={button.label} />
                ))}
              </div>
            );
          case 'separator':
            return (
              <div key={block.id} className={block.large ? 'py-3' : 'py-1'}>
                {block.divider ? <hr className="border-white/[0.08]" /> : null}
              </div>
            );
        }
      })}
      {draft.blocks.length === 0 ? (
        <p className="text-sm text-white/35">This container is empty.</p>
      ) : null}
    </div>
  );
}

export function EmbedBuilderDemo() {
  const now = useNow();
  const [mode, setMode] = useState<EmbedMode>('classic');
  const [embed, setEmbed] = useState<EmbedDraft>(INITIAL_EMBED);
  const [v2, setV2] = useState<ComponentsV2Draft>(INITIAL_V2);

  const issues = useMemo(
    () => (mode === 'classic' ? validateClassicEmbed(embed) : validateComponentsV2(v2)),
    [embed, v2, mode],
  );
  const payload = useMemo(
    () =>
      mode === 'classic'
        ? buildClassicEmbedPayload(embed, new Date(now ?? 0).toISOString())
        : buildComponentsV2Payload(v2),
    [embed, v2, mode, now],
  );

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <div className="space-y-4">
        <div className="flex gap-2" role="group" aria-label="Message format">
          <ToggleChip pressed={mode === 'classic'} onClick={() => setMode('classic')}>
            Classic embed
          </ToggleChip>
          <ToggleChip pressed={mode === 'v2'} onClick={() => setMode('v2')}>
            Components V2
          </ToggleChip>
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
