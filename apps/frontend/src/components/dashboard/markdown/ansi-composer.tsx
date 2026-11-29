'use client';

import {
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
  type UIEvent,
} from 'react';
import {
  Ban,
  Bold,
  ClipboardPaste,
  CornerDownLeft,
  Eraser,
  Rainbow,
  Redo2,
  RemoveFormatting,
  Underline,
  Undo2,
} from 'lucide-react';
import { useT } from 'next-i18next/client';
import {
  ANSI_BACKGROUNDS,
  ANSI_COLORS,
  ANSI_ESCAPE,
  applyRainbowToRange,
  applyStyleToRange,
  buildAnsi,
  importAnsiSource,
  PLAIN_STYLE,
  reconcileStyles,
  segmentsFromStyledText,
  styledTextFromSegments,
  wrapAnsiCodeBlock,
  type AnsiSegment,
  type AnsiStyle,
  type StyledText,
} from '@/lib/discord-ansi';
import { ChatFrame, ChatMessage, CopyButton, useNow } from '@/components/landing/discord-chat';
import { AnsiSegments, DiscordMarkdown } from '@/components/landing/discord-markdown-view';

const MESSAGE_LIMIT = 2000;
const NITRO_MESSAGE_LIMIT = 4000;
const HISTORY_LIMIT = 100;
const TYPING_MERGE_MS = 600;

const EDITOR_TEXT_CLASS =
  'm-0 px-4 py-3.5 font-mono text-[13.5px] leading-[1.65] whitespace-pre [tab-size:4]';

function segment(text: string, patch: Partial<AnsiStyle> = {}): AnsiSegment {
  return { text, style: { ...PLAIN_STYLE, ...patch } };
}

const TEMPLATES: readonly { key: string; build: () => StyledText }[] = [
  {
    key: 'status',
    build: () =>
      styledTextFromSegments([
        segment('Server status  ', { color: 'gray' }),
        segment('● ONLINE', { color: 'green', bold: true }),
        segment('\nPlayers        ', { color: 'gray' }),
        segment('24', { color: 'cyan', bold: true }),
        segment(' / 50', { color: 'gray' }),
        segment('\nUptime         ', { color: 'gray' }),
        segment('6d 14h', { color: 'white' }),
        segment('\nNext restart   ', { color: 'gray' }),
        segment(' in 5 minutes ', { color: 'white', background: 'orange' }),
      ]),
  },
  {
    key: 'logs',
    build: () =>
      styledTextFromSegments([
        segment('12:04:11 ', { color: 'gray' }),
        segment('INFO ', { color: 'blue', bold: true }),
        segment('Bot connected to gateway'),
        segment('\n12:04:12 ', { color: 'gray' }),
        segment('WARN ', { color: 'yellow', bold: true }),
        segment('Slow response from /guilds (840ms)'),
        segment('\n12:04:15 ', { color: 'gray' }),
        segment('ERROR', { color: 'red', bold: true }),
        segment(' Missing permission: ', {}),
        segment('MANAGE_ROLES', { color: 'pink', underline: true }),
        segment('\n12:04:16 ', { color: 'gray' }),
        segment('OK   ', { color: 'green', bold: true }),
        segment('Retried and recovered'),
      ]),
  },
  {
    key: 'changelog',
    build: () =>
      styledTextFromSegments([
        segment('v2.4.0', { color: 'white', bold: true, underline: true }),
        segment('\n+ ', { color: 'green', bold: true }),
        segment('Added ticket transcripts', { color: 'green' }),
        segment('\n+ ', { color: 'green', bold: true }),
        segment('New /poll command', { color: 'green' }),
        segment('\n~ ', { color: 'yellow', bold: true }),
        segment('Faster leaderboard updates', { color: 'yellow' }),
        segment('\n- ', { color: 'red', bold: true }),
        segment('Removed legacy prefix commands', { color: 'red' }),
      ]),
  },
  {
    key: 'rainbow',
    build: () => {
      const text = 'Welcome to the server!\nRead the rules and have fun';
      const styles = Array.from({ length: text.length }, () => ({ ...PLAIN_STYLE, bold: true }));
      return { text, styles: applyRainbowToRange(text, styles, 0, text.length) };
    },
  },
];

interface HistoryState {
  past: StyledText[];
  present: StyledText;
  future: StyledText[];
  lastTypedAt: number;
}

function initialHistory(): HistoryState {
  const first = TEMPLATES[0];
  return {
    past: [],
    present: first ? first.build() : { text: '', styles: [] },
    future: [],
    lastTypedAt: 0,
  };
}

function commit(history: HistoryState, next: StyledText, merge = false): HistoryState {
  const past = merge ? history.past : [...history.past, history.present].slice(-HISTORY_LIMIT);
  return { past, present: next, future: [], lastTypedAt: merge ? Date.now() : 0 };
}

function ToolbarGroup({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div role="group" aria-label={label} className="flex items-center gap-1">
      {children}
    </div>
  );
}

function Swatch({
  label,
  hex,
  pressed,
  onClick,
}: {
  label: string;
  hex: string | null;
  pressed: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={pressed}
      onMouseDown={(event) => event.preventDefault()}
      onClick={onClick}
      className={`relative flex size-6 cursor-pointer items-center justify-center rounded-[5px] transition-transform duration-100 active:scale-90 ${
        pressed
          ? 'ring-2 ring-white ring-offset-2 ring-offset-[#17181d]'
          : 'shadow-[inset_0_0_0_1px_rgba(255,255,255,0.1)] hover:scale-110'
      }`}
      style={hex ? { backgroundColor: hex } : undefined}
    >
      {hex ? null : <Ban size={13} className="text-[#80848e]" aria-hidden="true" />}
    </button>
  );
}

function IconButton({
  label,
  shortcut,
  pressed,
  disabled,
  onClick,
  children,
}: {
  label: string;
  shortcut?: string;
  pressed?: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  const title = shortcut ? `${label} (${shortcut})` : label;
  return (
    <button
      type="button"
      title={title}
      aria-label={label}
      aria-pressed={pressed}
      aria-keyshortcuts={shortcut}
      disabled={disabled}
      onMouseDown={(event) => event.preventDefault()}
      onClick={onClick}
      className={`flex size-8 cursor-pointer items-center justify-center rounded-md transition-colors disabled:cursor-not-allowed disabled:opacity-35 ${
        pressed
          ? 'bg-[#5865f2]/25 text-white'
          : 'text-[#b5bac1] hover:bg-white/[0.07] hover:text-white'
      }`}
    >
      {children}
    </button>
  );
}

function Divider() {
  return <span aria-hidden="true" className="mx-1.5 h-6 w-px bg-white/[0.08]" />;
}

export function AnsiComposer({ onInsert }: { onInsert: (block: string) => void }) {
  const { t } = useT('builders');
  const now = useNow();
  const headingId = useId();
  const editorId = useId();
  const importId = useId();
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const mirrorRef = useRef<HTMLPreElement>(null);
  const [history, setHistory] = useState<HistoryState>(initialHistory);
  const [brush, setBrush] = useState<AnsiStyle>(PLAIN_STYLE);
  const [selection, setSelection] = useState({ start: 0, end: 0 });
  const [view, setView] = useState<'preview' | 'raw'>('preview');
  const [importOpen, setImportOpen] = useState(false);
  const [importValue, setImportValue] = useState('');
  const [importError, setImportError] = useState(false);

  const { text, styles } = history.present;
  const segments = useMemo(() => segmentsFromStyledText(text, styles), [text, styles]);
  const block = useMemo(() => wrapAnsiCodeBlock(buildAnsi(segments)), [segments]);
  const rawBlock = useMemo(() => block.replaceAll(ANSI_ESCAPE, '\\u001b'), [block]);
  const hasSelection = selection.end > selection.start;
  const activeStyle = hasSelection ? (styles[selection.start] ?? PLAIN_STYLE) : brush;
  const length = block.length;
  const lengthTone =
    length > NITRO_MESSAGE_LIMIT
      ? 'text-[#f8a5a7]'
      : length > MESSAGE_LIMIT
        ? 'text-[#f0b232]'
        : 'text-[#949ba4]';

  function syncSelection() {
    const textarea = textareaRef.current;
    if (!textarea) return;
    setSelection({ start: textarea.selectionStart, end: textarea.selectionEnd });
  }

  function syncScroll(event: UIEvent<HTMLTextAreaElement>) {
    const mirror = mirrorRef.current;
    if (!mirror) return;
    mirror.scrollTop = event.currentTarget.scrollTop;
    mirror.scrollLeft = event.currentTarget.scrollLeft;
  }

  function restyle(update: (current: StyledText) => AnsiStyle[]) {
    setHistory((current) =>
      commit(current, { text: current.present.text, styles: update(current.present) }),
    );
  }

  function apply(patch: Partial<AnsiStyle>) {
    setBrush((current) => ({ ...current, ...patch }));
    if (!hasSelection) return;
    restyle((current) => applyStyleToRange(current.styles, selection.start, selection.end, patch));
  }

  function rainbow() {
    const start = hasSelection ? selection.start : 0;
    const end = hasSelection ? selection.end : text.length;
    restyle((current) => applyRainbowToRange(current.text, current.styles, start, end));
  }

  function resetSelection() {
    setBrush(PLAIN_STYLE);
    if (!hasSelection) return;
    restyle((current) =>
      applyStyleToRange(current.styles, selection.start, selection.end, PLAIN_STYLE),
    );
  }

  function clearAll() {
    setBrush(PLAIN_STYLE);
    restyle((current) => current.styles.map(() => PLAIN_STYLE));
  }

  function load(next: StyledText) {
    setHistory((current) => commit(current, next));
    setSelection({ start: 0, end: 0 });
  }

  function undo() {
    setHistory((current) => {
      const previous = current.past[current.past.length - 1];
      if (!previous) return current;
      return {
        past: current.past.slice(0, -1),
        present: previous,
        future: [current.present, ...current.future],
        lastTypedAt: 0,
      };
    });
  }

  function redo() {
    setHistory((current) => {
      const [next, ...rest] = current.future;
      if (!next) return current;
      return {
        past: [...current.past, current.present],
        present: next,
        future: rest,
        lastTypedAt: 0,
      };
    });
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (!(event.ctrlKey || event.metaKey)) return;
    const key = event.key.toLowerCase();
    if (key === 'z' && !event.shiftKey) {
      event.preventDefault();
      undo();
    } else if ((key === 'z' && event.shiftKey) || key === 'y') {
      event.preventDefault();
      redo();
    } else if (key === 'b') {
      event.preventDefault();
      apply({ bold: !activeStyle.bold });
    } else if (key === 'u') {
      event.preventDefault();
      apply({ underline: !activeStyle.underline });
    }
  }

  function submitImport() {
    const imported = importAnsiSource(importValue);
    if (!imported.text) {
      setImportError(true);
      return;
    }
    load(imported);
    setImportValue('');
    setImportOpen(false);
  }

  return (
    <section aria-labelledby={headingId} className="overflow-hidden rounded-2xl bg-[#121318]">
      <header className="flex flex-wrap items-end justify-between gap-4 px-5 pt-5 sm:px-6 sm:pt-6">
        <div className="min-w-0">
          <h2 id={headingId} className="text-lg font-semibold tracking-[-0.02em] text-white">
            {t('ansi.heading')}
          </h2>
          <p className="mt-1 max-w-xl text-[13px] leading-relaxed text-[#949ba4]">
            {t('ansi.hint')}
          </p>
        </div>
        <div role="group" aria-label={t('ansi.templates')} className="flex flex-wrap gap-1.5">
          {TEMPLATES.map((template) => (
            <button
              key={template.key}
              type="button"
              onClick={() => load(template.build())}
              className="h-8 cursor-pointer rounded-md bg-white/[0.05] px-3 text-[12.5px] font-medium text-[#dbdee1] transition-colors hover:bg-white/[0.1] hover:text-white"
            >
              {t(`ansi.templateNames.${template.key}`)}
            </button>
          ))}
        </div>
      </header>

      <div className="grid gap-5 p-5 sm:p-6 xl:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)]">
        <div className="min-w-0 overflow-hidden rounded-xl bg-[#17181d] shadow-[inset_0_0_0_1px_rgba(255,255,255,0.04)]">
          <div
            role="toolbar"
            aria-label={t('ansi.toolbar')}
            aria-controls={editorId}
            className="flex flex-wrap items-center gap-y-2 border-b border-white/[0.06] px-3 py-2.5"
          >
            <ToolbarGroup label={t('ansi.textColor')}>
              <Swatch
                label={t('ansi.noColor')}
                hex={null}
                pressed={activeStyle.color === null}
                onClick={() => apply({ color: null })}
              />
              {ANSI_COLORS.map((color) => (
                <Swatch
                  key={color.key}
                  label={t(`ansi.colors.${color.key}`)}
                  hex={color.hex}
                  pressed={activeStyle.color === color.key}
                  onClick={() => apply({ color: color.key })}
                />
              ))}
            </ToolbarGroup>
            <Divider />
            <ToolbarGroup label={t('ansi.backgroundColor')}>
              <Swatch
                label={t('ansi.noBackground')}
                hex={null}
                pressed={activeStyle.background === null}
                onClick={() => apply({ background: null })}
              />
              {ANSI_BACKGROUNDS.map((background) => (
                <Swatch
                  key={background.key}
                  label={t(`ansi.backgrounds.${background.key}`)}
                  hex={background.hex}
                  pressed={activeStyle.background === background.key}
                  onClick={() => apply({ background: background.key })}
                />
              ))}
            </ToolbarGroup>
          </div>

          <div className="flex flex-wrap items-center gap-y-1 border-b border-white/[0.06] px-2 py-1.5">
            <IconButton
              label={t('ansi.bold')}
              shortcut="Control+B"
              pressed={activeStyle.bold}
              onClick={() => apply({ bold: !activeStyle.bold })}
            >
              <Bold size={16} aria-hidden="true" />
            </IconButton>
            <IconButton
              label={t('ansi.underline')}
              shortcut="Control+U"
              pressed={activeStyle.underline}
              onClick={() => apply({ underline: !activeStyle.underline })}
            >
              <Underline size={16} aria-hidden="true" />
            </IconButton>
            <IconButton label={t('ansi.rainbow')} onClick={rainbow} disabled={!text}>
              <Rainbow size={16} aria-hidden="true" />
            </IconButton>
            <IconButton label={t('ansi.resetSelection')} onClick={resetSelection}>
              <RemoveFormatting size={16} aria-hidden="true" />
            </IconButton>
            <Divider />
            <IconButton
              label={t('ansi.undo')}
              shortcut="Control+Z"
              onClick={undo}
              disabled={history.past.length === 0}
            >
              <Undo2 size={16} aria-hidden="true" className="rtl:-scale-x-100" />
            </IconButton>
            <IconButton
              label={t('ansi.redo')}
              shortcut="Control+Shift+Z"
              onClick={redo}
              disabled={history.future.length === 0}
            >
              <Redo2 size={16} aria-hidden="true" className="rtl:-scale-x-100" />
            </IconButton>
            <Divider />
            <IconButton
              label={t('ansi.import')}
              pressed={importOpen}
              onClick={() => {
                setImportOpen((open) => !open);
                setImportError(false);
              }}
            >
              <ClipboardPaste size={16} aria-hidden="true" />
            </IconButton>
            <IconButton label={t('ansi.clearStyles')} onClick={clearAll} disabled={!text}>
              <Eraser size={16} aria-hidden="true" />
            </IconButton>
            <span className="ms-auto pe-2 text-[12px] text-[#80848e]">
              {hasSelection
                ? t('ansi.selectionCount', { count: selection.end - selection.start })
                : t('ansi.brushHint')}
            </span>
          </div>

          {importOpen ? (
            <div className="space-y-2 border-b border-white/[0.06] bg-[#121318] p-3">
              <label htmlFor={importId} className="block text-[12px] font-medium text-[#b5bac1]">
                {t('ansi.importLabel')}
              </label>
              <textarea
                id={importId}
                dir="ltr"
                rows={3}
                value={importValue}
                spellCheck={false}
                aria-invalid={importError}
                onChange={(event) => {
                  setImportValue(event.target.value);
                  setImportError(false);
                }}
                placeholder={'```ansi\n\\u001b[1;31mHello\\u001b[0m\n```'}
                className={`block w-full resize-y rounded-md bg-[#0f1013] px-3 py-2 text-left font-mono text-[12.5px] text-white placeholder:text-white/25 ${
                  importError ? 'ring-1 ring-[#f23f43]' : ''
                }`}
              />
              <div className="flex items-center justify-between gap-3">
                <p className={`text-[12px] ${importError ? 'text-[#f8a5a7]' : 'text-[#80848e]'}`}>
                  {importError ? t('ansi.importError') : t('ansi.importHint')}
                </p>
                <button
                  type="button"
                  onClick={submitImport}
                  disabled={!importValue.trim()}
                  className="du-btn du-btn-primary h-8 px-3 text-[13px]"
                >
                  {t('ansi.importSubmit')}
                </button>
              </div>
            </div>
          ) : null}

          <div className="relative bg-[#0f1013]">
            <label htmlFor={editorId} className="sr-only">
              {t('ansi.textLabel')}
            </label>
            <pre
              ref={mirrorRef}
              aria-hidden="true"
              dir="ltr"
              className={`pointer-events-none absolute inset-0 overflow-hidden text-left text-[#dbdee1] ${EDITOR_TEXT_CLASS}`}
            >
              <AnsiSegments segments={segments} />
              {'\n'}
            </pre>
            <textarea
              ref={textareaRef}
              id={editorId}
              dir="ltr"
              wrap="off"
              rows={9}
              value={text}
              spellCheck={false}
              autoCapitalize="off"
              autoComplete="off"
              onSelect={syncSelection}
              onKeyUp={syncSelection}
              onMouseUp={syncSelection}
              onKeyDown={handleKeyDown}
              onScroll={syncScroll}
              onChange={(event) => {
                const next = event.target.value;
                const nextSelection = {
                  start: event.target.selectionStart,
                  end: event.target.selectionEnd,
                };
                setHistory((current) =>
                  commit(
                    current,
                    {
                      text: next,
                      styles: reconcileStyles(
                        current.present.text,
                        current.present.styles,
                        next,
                        brush,
                      ),
                    },
                    Date.now() - current.lastTypedAt < TYPING_MERGE_MS,
                  ),
                );
                setSelection(nextSelection);
              }}
              placeholder={t('ansi.placeholder')}
              className={`relative block min-h-56 w-full resize-y overflow-auto bg-transparent text-left text-transparent caret-white placeholder:text-white/25 selection:bg-[#5865f2]/45 selection:text-transparent focus:outline-none ${EDITOR_TEXT_CLASS}`}
            />
          </div>
        </div>

        <div className="flex min-w-0 flex-col gap-3">
          <div className="flex items-center justify-between gap-3">
            <div
              role="tablist"
              aria-label={t('ansi.outputAria')}
              className="inline-flex rounded-lg bg-[#17181d] p-0.5"
            >
              {(['preview', 'raw'] as const).map((option) => (
                <button
                  key={option}
                  type="button"
                  role="tab"
                  aria-selected={view === option}
                  onClick={() => setView(option)}
                  className={`h-7 cursor-pointer rounded-md px-3 text-[12.5px] font-medium transition-colors ${
                    view === option
                      ? 'bg-white/[0.1] text-white'
                      : 'text-[#949ba4] hover:text-white'
                  }`}
                >
                  {t(`ansi.views.${option}`)}
                </button>
              ))}
            </div>
            <p className={`font-mono text-[12px] tabular-nums ${lengthTone}`}>
              {t('ansi.length', { chars: length, limit: MESSAGE_LIMIT })}
            </p>
          </div>

          {view === 'preview' ? (
            <ChatFrame channel="general" className="min-h-72 flex-1">
              <ChatMessage now={now}>
                {text ? (
                  <DiscordMarkdown source={block} now={now} />
                ) : (
                  <p className="text-sm text-white/35">{t('ansi.empty')}</p>
                )}
              </ChatMessage>
            </ChatFrame>
          ) : (
            <pre
              dir="ltr"
              className="min-h-72 flex-1 overflow-auto rounded-xl bg-[#0f1013] p-4 text-left font-mono text-[12.5px] leading-relaxed break-all whitespace-pre-wrap text-[#b5bac1]"
            >
              {rawBlock}
            </pre>
          )}

          {length > MESSAGE_LIMIT ? (
            <p role="status" className={`text-[12px] ${lengthTone}`}>
              {length > NITRO_MESSAGE_LIMIT ? t('ansi.tooLong') : t('ansi.nitroOnly')}
            </p>
          ) : null}

          <div className="flex flex-wrap items-center justify-end gap-2">
            <CopyButton value={block} label={t('ansi.copyBlock')} />
            <button
              type="button"
              onClick={() => onInsert(block)}
              disabled={!text}
              className="du-btn du-btn-primary h-8 px-3 text-[13px]"
            >
              <CornerDownLeft size={14} aria-hidden="true" className="rtl:-scale-x-100" />
              {t('ansi.insert')}
            </button>
          </div>
          <p className="text-[12px] text-[#80848e]">{t('ansi.mobileNote')}</p>
        </div>
      </div>
    </section>
  );
}
