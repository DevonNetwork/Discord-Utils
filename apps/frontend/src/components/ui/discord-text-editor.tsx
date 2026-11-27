'use client';

import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import { EmojiHappy, Eye, EyeSlash } from 'iconsax-reactjs';
import { useT } from 'next-i18next/client';
import { insertText, toggleWrap, type TextEdit } from '@/lib/text-format';
import { DiscordMarkdown } from '@/components/landing/discord-markdown-view';
import { useNow } from '@/components/landing/discord-chat';

const FORMATS = [
  { marker: '**', key: 'bold', shortcut: 'b', glyph: <span className="font-black">B</span> },
  {
    marker: '*',
    key: 'italic',
    shortcut: 'i',
    glyph: <span className="font-serif italic">I</span>,
  },
  { marker: '__', key: 'underline', shortcut: 'u', glyph: <span className="underline">U</span> },
  {
    marker: '~~',
    key: 'strikethrough',
    shortcut: null,
    glyph: <span className="line-through">S</span>,
  },
] as const;

const EMOJIS = [
  '😀',
  '😂',
  '😍',
  '🥳',
  '😎',
  '🤔',
  '😭',
  '😡',
  '👍',
  '👎',
  '👏',
  '🙏',
  '🔥',
  '✨',
  '🎉',
  '❤️',
  '💜',
  '💙',
  '✅',
  '❌',
  '⚠️',
  '📢',
  '🎮',
  '🏆',
] as const;

function ToolbarButton({
  label,
  active = false,
  onClick,
  children,
}: {
  label: string;
  active?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={active}
      onMouseDown={(event) => event.preventDefault()}
      onClick={onClick}
      className={`flex size-8 items-center justify-center rounded-md text-[17px] leading-none transition-colors ${
        active
          ? 'bg-white/[0.1] text-white'
          : 'text-white/60 hover:bg-white/[0.06] hover:text-white'
      }`}
    >
      {children}
    </button>
  );
}

export interface DiscordTextEditorProps {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  maxLength?: number;
  rows?: number;
}

/**
 * A Discord-style text box: formatting toolbar (bold, italic, underline,
 * strikethrough), a live Markdown preview toggle and an emoji picker.
 */
export function DiscordTextEditor({
  id,
  label,
  value,
  onChange,
  placeholder,
  maxLength,
  rows = 4,
}: DiscordTextEditorProps) {
  const { t } = useT('builders');
  const now = useNow();
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const pendingSelection = useRef<TextEdit | null>(null);
  const emojiRef = useRef<HTMLDivElement>(null);
  const [preview, setPreview] = useState(false);
  const [emojiOpen, setEmojiOpen] = useState(false);

  useLayoutEffect(() => {
    const edit = pendingSelection.current;
    const textarea = textareaRef.current;
    if (!edit || !textarea || edit.value !== value) return;
    pendingSelection.current = null;
    textarea.focus();
    textarea.setSelectionRange(edit.selectionStart, edit.selectionEnd);
  }, [value]);

  useEffect(() => {
    if (!emojiOpen) return;
    const onPointer = (event: MouseEvent) => {
      if (emojiRef.current && !emojiRef.current.contains(event.target as Node)) {
        setEmojiOpen(false);
      }
    };
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') setEmojiOpen(false);
    };
    document.addEventListener('mousedown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [emojiOpen]);

  const apply = (build: (start: number, end: number) => TextEdit) => {
    const textarea = textareaRef.current;
    const start = textarea?.selectionStart ?? value.length;
    const end = textarea?.selectionEnd ?? value.length;
    const edit = build(start, end);
    if (maxLength !== undefined && edit.value.length > maxLength) return;
    pendingSelection.current = edit;
    setPreview(false);
    onChange(edit.value);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (!(event.ctrlKey || event.metaKey) || event.altKey) return;
    const format = FORMATS.find((item) => item.shortcut === event.key.toLowerCase());
    if (!format) return;
    event.preventDefault();
    apply((start, end) => toggleWrap(value, start, end, format.marker));
  };

  return (
    <div className="overflow-visible rounded-md bg-[#19191d]">
      <div
        role="toolbar"
        aria-label={t('textEditor.formattingAria', { label })}
        className="flex items-center gap-0.5 rounded-t-md bg-[#222327] px-1.5 py-1"
      >
        {FORMATS.map((format) => {
          const formatLabel = t(`textEditor.${format.key}`);
          return (
            <ToolbarButton
              key={format.marker}
              label={
                format.shortcut
                  ? `${formatLabel} (Ctrl+${format.shortcut.toUpperCase()})`
                  : formatLabel
              }
              onClick={() => apply((start, end) => toggleWrap(value, start, end, format.marker))}
            >
              {format.glyph}
            </ToolbarButton>
          );
        })}
        <span aria-hidden="true" className="mx-1.5 h-5 w-px bg-white/[0.12]" />
        <ToolbarButton
          label={preview ? t('textEditor.editText') : t('textEditor.previewFormatting')}
          active={preview}
          onClick={() => setPreview((current) => !current)}
        >
          {preview ? (
            <EyeSlash size={18} aria-hidden="true" />
          ) : (
            <Eye size={18} aria-hidden="true" />
          )}
        </ToolbarButton>

        <div ref={emojiRef} className="relative ms-auto">
          <ToolbarButton
            label={t('textEditor.insertEmoji')}
            active={emojiOpen}
            onClick={() => setEmojiOpen((open) => !open)}
          >
            <EmojiHappy size={19} variant="Bold" aria-hidden="true" />
          </ToolbarButton>
          {emojiOpen ? (
            <div
              role="dialog"
              aria-label={t('textEditor.emojiPickerAria')}
              className="du-popover-in absolute top-full end-0 z-40 mt-1.5 grid w-[248px] grid-cols-8 gap-0.5 rounded-lg bg-[#18181b] p-2 shadow-2xl"
            >
              {EMOJIS.map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  aria-label={t('textEditor.insertEmojiItem', { emoji })}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => {
                    apply((start, end) => insertText(value, start, end, emoji));
                    setEmojiOpen(false);
                  }}
                  className="flex size-7 items-center justify-center rounded-md text-lg transition-colors hover:bg-white/[0.08]"
                >
                  {emoji}
                </button>
              ))}
            </div>
          ) : null}
        </div>
      </div>

      {preview ? (
        <div
          dir="auto"
          className="min-h-[6rem] px-3.5 py-3"
          style={{ minHeight: `${rows * 1.5 + 1.5}rem` }}
          aria-live="polite"
        >
          {value.trim() ? (
            <DiscordMarkdown source={value} now={now} />
          ) : (
            <p className="text-sm text-white/35">{t('textEditor.nothingToPreview')}</p>
          )}
        </div>
      ) : (
        <textarea
          ref={textareaRef}
          id={id}
          aria-label={label}
          rows={rows}
          value={value}
          maxLength={maxLength}
          placeholder={placeholder}
          onKeyDown={onKeyDown}
          dir="auto"
          onChange={(event) => onChange(event.target.value)}
          className="block w-full resize-y rounded-b-md bg-transparent px-3.5 py-3 text-sm leading-relaxed text-white [unicode-bidi:plaintext] placeholder:text-white/35"
        />
      )}
      {maxLength !== undefined ? (
        <p className="px-3.5 pb-2 text-end text-[10px] text-white/35 tabular-nums">
          {value.length}/{maxLength}
        </p>
      ) : null}
    </div>
  );
}
