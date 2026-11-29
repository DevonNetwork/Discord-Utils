'use client';

import { useState, type ReactNode } from 'react';
import type { QuestExecutionMode } from '@discord-utils/shared';
import { useT } from 'next-i18next/client';
import { Monitor, Server, type LucideIcon } from 'lucide-react';
import { DiscordMark } from '@/components/icons/ui-icons';
import { StaticPreview } from '@/components/landing/static-preview';

const TONES: Record<
  QuestExecutionMode,
  { solid: string; text: string; soft: string; ring: string }
> = {
  local: {
    solid: '#22c55e',
    text: '#7ef0a8',
    soft: 'rgba(34,197,94,0.12)',
    ring: 'rgba(34,197,94,0.45)',
  },
  server: {
    solid: '#5865f2',
    text: '#aab1ff',
    soft: 'rgba(88,101,242,0.14)',
    ring: 'rgba(88,101,242,0.55)',
  },
};

const MODE_OPTIONS: readonly { value: QuestExecutionMode; Icon: LucideIcon }[] = [
  { value: 'local', Icon: Monitor },
  { value: 'server', Icon: Server },
];

const LOG_LINES: Record<
  QuestExecutionMode,
  readonly { hop: string; method: string; path: string }[]
> = {
  local: [
    { hop: 'browser → discord', method: 'GET', path: '/quests/@me' },
    { hop: 'browser → discord', method: 'POST', path: '/quests/1550…641/enroll' },
    { hop: 'browser → discord', method: 'POST', path: '/quests/1550…641/video-progress' },
  ],
  server: [
    { hop: 'browser → utils', method: 'POST', path: '/api/v1/quests/1550…641/complete' },
    { hop: 'utils → discord', method: 'POST', path: '/quests/1550…641/enroll' },
    { hop: 'utils → discord', method: 'POST', path: '/quests/1550…641/video-progress' },
  ],
};

const DIRECT_PATH = 'M160 90 H520';
const RELAY_PATH = 'M136 118 C 136 250, 200 290, 270 290 H 410 C 480 290, 544 250, 544 118';

function FlowNode({
  title,
  detail,
  active,
  mode,
  className,
  children,
}: {
  title: string;
  detail: string;
  active: boolean;
  mode: QuestExecutionMode;
  className: string;
  children: ReactNode;
}) {
  const tone = TONES[mode];
  return (
    <div
      className={`absolute flex -translate-x-1/2 -translate-y-1/2 items-center gap-3 rounded-[14px] bg-[#17181e] py-2.5 ps-2.5 pe-4 transition-[opacity,box-shadow,filter] duration-500 ${
        active ? 'opacity-100' : 'opacity-45 grayscale'
      } ${className}`}
      style={{
        boxShadow: active
          ? `inset 0 0 0 1px ${tone.ring}, 0 18px 40px rgba(0,0,0,0.5), 0 0 40px ${tone.soft}`
          : 'inset 0 0 0 1px rgba(255,255,255,0.06), 0 12px 30px rgba(0,0,0,0.4)',
      }}
    >
      <span
        className="flex size-10 items-center justify-center rounded-[10px] text-white transition-colors duration-500"
        style={{ backgroundColor: active ? tone.solid : '#24252e' }}
      >
        {children}
      </span>
      <span className="leading-tight">
        <span className="block text-[13.5px] font-semibold whitespace-nowrap text-[#f2f3f5]">
          {title}
        </span>
        <span className="mt-0.5 block text-[11.5px] whitespace-nowrap text-[#949ba4]">
          {detail}
        </span>
      </span>
    </div>
  );
}

function Packets({ path, color, count }: { path: string; color: string; count: number }) {
  return (
    <g className="du-flow-packet">
      {Array.from({ length: count }, (_, index) => (
        <circle key={index} r="4" fill={color}>
          <animateMotion
            dur="2.4s"
            begin={`${(index * 2.4) / count}s`}
            repeatCount="indefinite"
            path={path}
            keyPoints="0;1"
            keyTimes="0;1"
            calcMode="linear"
          />
        </circle>
      ))}
    </g>
  );
}

function RequestFlow({ mode }: { mode: QuestExecutionMode }) {
  const { t } = useT('landing');
  const isLocal = mode === 'local';
  const tone = TONES[mode];

  return (
    <div
      dir="ltr"
      className="relative aspect-[680/380] w-full overflow-hidden rounded-[16px] bg-[#0b0c10] bg-[radial-gradient(rgba(255,255,255,0.07)_1px,transparent_1px)] [background-size:18px_18px] ring-1 ring-white/[0.05]"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 transition-opacity duration-700"
        style={{
          background: `radial-gradient(60% 55% at 50% ${isLocal ? '24%' : '70%'}, ${tone.soft}, transparent 70%)`,
        }}
      />
      <svg viewBox="0 0 680 380" className="absolute inset-0 size-full" aria-hidden="true">
        <path
          d={DIRECT_PATH}
          fill="none"
          stroke={isLocal ? tone.solid : 'rgba(255,255,255,0.07)'}
          strokeWidth={isLocal ? 2.5 : 1.5}
          strokeDasharray={isLocal ? undefined : '4 6'}
          className="transition-[stroke] duration-500"
        />
        <path
          d={RELAY_PATH}
          fill="none"
          stroke={isLocal ? 'rgba(255,255,255,0.07)' : tone.solid}
          strokeWidth={isLocal ? 1.5 : 2.5}
          strokeDasharray={isLocal ? '4 6' : undefined}
          className="transition-[stroke] duration-500"
        />
        {isLocal ? (
          <Packets key="direct" path={DIRECT_PATH} color={tone.text} count={3} />
        ) : (
          <Packets key="relay" path={RELAY_PATH} color={tone.text} count={4} />
        )}
      </svg>

      <FlowNode
        title={t('questModes.flow.browser')}
        detail={t('questModes.flow.browserDetail')}
        active
        mode={mode}
        className="top-[23.7%] left-[20%]"
      >
        <Monitor size={19} aria-hidden="true" />
      </FlowNode>
      <FlowNode
        title="Discord"
        detail={t('questModes.flow.discordDetail')}
        active
        mode={mode}
        className="top-[23.7%] left-[80%]"
      >
        <DiscordMark className="size-[19px]" />
      </FlowNode>
      <FlowNode
        title={t('questModes.flow.server')}
        detail={t('questModes.flow.serverDetail')}
        active={!isLocal}
        mode={mode}
        className="top-[76.3%] left-1/2"
      >
        <Server size={19} aria-hidden="true" />
      </FlowNode>
    </div>
  );
}

function RequestLog({ mode }: { mode: QuestExecutionMode }) {
  const { t } = useT('landing');
  const tone = TONES[mode];

  return (
    <div
      dir="ltr"
      className="overflow-hidden rounded-[14px] bg-[#0b0c10] font-mono text-[11.5px] ring-1 ring-white/[0.05]"
    >
      <div className="flex items-center justify-between border-b border-white/[0.05] px-3.5 py-2.5">
        <span className="font-sans text-[12px] font-semibold text-[#dbdee1]">
          {t('questModes.logTitle')}
        </span>
      </div>
      <ol key={mode} className="divide-y divide-white/[0.04]">
        {LOG_LINES[mode].map((line, index) => (
          <li
            key={line.path + line.hop}
            className="du-log-line grid grid-cols-[3.2rem_minmax(0,1fr)_auto] items-center gap-3 px-3.5 py-2"
            style={{ animationDelay: `${index * 140}ms` }}
          >
            <span
              className="rounded-[4px] px-1.5 py-px text-center text-[10px] font-semibold"
              style={{ color: tone.text, backgroundColor: tone.soft }}
            >
              {line.method}
            </span>
            <span className="min-w-0">
              <span className="block truncate text-[#dbdee1]">{line.path}</span>
              <span className="block truncate text-[10.5px] text-[#80848e]">{line.hop}</span>
            </span>
            <span className="text-[#7ef0a8]">200</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

export function QuestModes() {
  const { t } = useT('landing');
  const [mode, setMode] = useState<QuestExecutionMode>('local');
  const isLocal = mode === 'local';
  const tone = TONES[mode];
  const rawPoints = t(`questModes.${mode}.points`, { returnObjects: true });
  const points = Array.isArray(rawPoints) ? (rawPoints as string[]) : [];

  return (
    <div className="overflow-hidden rounded-[20px] bg-[#0f1014] ring-1 ring-white/[0.06]">
      <div className="border-b border-white/[0.05] px-5 py-4 sm:px-7">
        <div
          role="radiogroup"
          aria-label={t('questModes.switchAria')}
          className="relative grid w-full grid-cols-2 rounded-[12px] sm:inline-grid bg-[#16171d] p-1 ring-1 ring-white/[0.06] sm:w-auto sm:min-w-[22rem]"
        >
          <span
            aria-hidden="true"
            className={`absolute inset-y-1 start-1 w-[calc(50%-0.25rem)] rounded-[9px] transition-[translate,background-color,box-shadow] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
              isLocal ? 'translate-x-0' : 'translate-x-full rtl:-translate-x-full'
            }`}
            style={{ backgroundColor: tone.soft, boxShadow: `inset 0 0 0 1px ${tone.ring}` }}
          />
          {MODE_OPTIONS.map(({ value, Icon }) => {
            const selected = mode === value;
            return (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={selected}
                onClick={() => setMode(value)}
                className={`relative z-10 flex h-10 cursor-pointer items-center justify-center gap-2 rounded-[9px] px-3 text-[13.5px] font-semibold transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#5865f2] ${
                  selected ? 'text-white' : 'text-[#949ba4] hover:text-[#dbdee1]'
                }`}
              >
                <Icon
                  size={16}
                  aria-hidden="true"
                  className="transition-colors"
                  style={{ color: selected ? TONES[value].text : undefined }}
                />
                {t(`questModes.${value}.label`)}
                {value === 'local' ? (
                  <span className="rounded-full bg-white/[0.07] px-1.5 py-px text-[10px] font-medium text-[#b5bac1]">
                    {t('questModes.defaultBadge')}
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>
      </div>

      <div className="grid gap-6 p-5 sm:p-7 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        <div className="space-y-4">
          <StaticPreview>
            <RequestFlow mode={mode} />
          </StaticPreview>
          <p className="text-[13px] leading-relaxed text-[#949ba4]">
            {t(`questModes.${mode}.diagramSummary`)}
          </p>
        </div>

        <div className="flex flex-col gap-4">
          <StaticPreview>
            <RequestLog mode={mode} />
          </StaticPreview>
          <ul key={mode} className="divide-y divide-white/[0.05]" aria-live="polite">
            {points.map((point, index) => (
              <li
                key={point}
                className="du-log-line py-3 text-[13.5px] leading-relaxed text-[#b5bac1] first:pt-1"
                style={{ animationDelay: `${120 + index * 70}ms` }}
              >
                {point}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
