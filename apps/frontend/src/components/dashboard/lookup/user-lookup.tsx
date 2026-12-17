'use client';

import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from 'react';
import Image from 'next/image';
import { SearchNormal1 } from 'iconsax-reactjs';
import { Download, ExternalLink, EyeOff, Info, LoaderCircle, TriangleAlert } from 'lucide-react';
import { useT } from 'next-i18next/client';
import {
  parseUserLookupQuery,
  computeBadgeTierProgress,
  isSameDiscordBadge,
  type DiscordUserBadge,
  type LookupBadge,
  type SavedBot,
  type UserLookupMode,
  type UserLookupResponse,
} from '@discord-utils/shared';
import {
  ApiClientError,
  fetchSavedBot,
  lookupAdvancedDiscordUser,
  lookupBasicDiscordUser,
} from '@/lib/api-client';
import { useAppLanguage } from '@/components/i18n/localized-link';
import { useDashboardAuth } from '@/components/dashboard/dashboard-auth-context';
import { useNow } from '@/components/landing/discord-chat';
import { CheckGlyph, CopyGlyph } from '@/components/icons/nav-icons';
import { DiscordMarkdown } from '@/components/landing/discord-markdown-view';
import { BanWarning } from '@/components/dashboard/lookup/ban-warning';
import { AddBotModal } from '@/components/dashboard/lookup/add-bot-modal';
import { SavedBotRow } from '@/components/dashboard/lookup/saved-bot-row';
import { SegmentedControl } from '@/components/dashboard/commands/form-controls';

const PREMIUM_TYPE_KEYS: Record<number, string> = { 1: 'classic', 2: 'nitro', 3: 'basic' };

function colorToHex(color: number): string {
  return `#${color.toString(16).padStart(6, '0')}`;
}

function BadgeIcon({ badge, label }: { badge: LookupBadge; label: string }) {
  if (!badge.iconUrl) return null;
  return (
    <span
      role="listitem"
      tabIndex={0}
      aria-label={label}
      className="group relative inline-flex size-[22px] rounded-sm focus-visible:ring-2 focus-visible:ring-[#5865f2] items-center justify-center outline-none"
    >
      <Image
        src={badge.iconUrl}
        alt={label}
        width={22}
        height={22}
        unoptimized
        className="size-[22px] object-contain transition-transform duration-150 group-hover:scale-110 motion-reduce:transition-none"
      />
      <span
        role="tooltip"
        className="pointer-events-none absolute bottom-full left-1/2 z-20 mb-2 -translate-x-1/2 whitespace-nowrap rounded-md border border-white/[0.1] bg-[#0c0912] px-2.5 py-1 text-[11px] font-medium text-[#e4e0ed] opacity-0 shadow-[0_8px_24px_rgba(0,0,0,0.5)] transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100"
      >
        {label}
      </span>
    </span>
  );
}

function CopyIdButton({ value }: { value: string }) {
  const { t } = useT(['lookup', 'common']);
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      setCopied(false);
    }
  }

  return (
    <button
      type="button"
      onClick={() => void copy()}
      aria-label={t('details.copyId')}
      className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-md bg-white/[0.06] px-2 py-1 font-mono text-[11px] text-[#c5c0d2] transition-colors hover:bg-white/[0.11] hover:text-white active:scale-[0.97]"
    >
      {copied ? (
        <>
          <CheckGlyph className="h-3 w-3 text-[#22ff73]" />
          <span>{t('actions.copied', { ns: 'common' })}</span>
        </>
      ) : (
        <>
          <CopyGlyph className="h-3 w-3" />
          <span>{t('actions.copy', { ns: 'common' })}</span>
        </>
      )}
    </button>
  );
}

function StatLabel({ children }: { children: ReactNode }) {
  return (
    <p className="text-[11px] font-medium tracking-[0.08em] text-[#757082] uppercase">{children}</p>
  );
}

function fullSizeUrl(url: string): string {
  try {
    const parsed = new URL(url);
    parsed.searchParams.set('size', '4096');
    return parsed.toString();
  } catch {
    return url;
  }
}

async function downloadImage(url: string, filename: string): Promise<void> {
  const source = fullSizeUrl(url);
  const extension = /\.(gif|png|jpe?g|webp)(?:$|\?)/i.exec(new URL(source).pathname)?.[1] ?? 'png';
  try {
    const response = await fetch(source);
    if (!response.ok) throw new Error(String(response.status));
    const objectUrl = URL.createObjectURL(await response.blob());
    const link = document.createElement('a');
    link.href = objectUrl;
    link.download = `${filename}.${extension}`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
  } catch {
    window.open(source, '_blank', 'noopener,noreferrer');
  }
}

function DownloadableImage({
  url,
  filename,
  label,
  className,
  children,
  disabled = false,
}: {
  url: string;
  filename: string;
  label: string;
  className: string;
  children: ReactNode;
  disabled?: boolean;
}) {
  const [busy, setBusy] = useState(false);
  if (disabled) {
    return <div className={`overflow-hidden ${className}`}>{children}</div>;
  }
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        await downloadImage(url, filename);
        setBusy(false);
      }}
      className={`group/download cursor-pointer overflow-hidden focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#5865f2] ${className}`}
    >
      {children}
      <span
        aria-hidden="true"
        className="absolute inset-0 flex items-center justify-center bg-black/45 text-white opacity-0 transition-opacity duration-150 group-hover/download:opacity-100 group-focus-visible/download:opacity-100"
      >
        {busy ? (
          <LoaderCircle size={22} className="animate-spin motion-reduce:animate-none" />
        ) : (
          <Download size={22} />
        )}
      </span>
    </button>
  );
}

function ColorSwatch({ value, label }: { value: string; label: string }) {
  const { t } = useT(['lookup', 'common']);
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      title={label}
      aria-label={t('details.copyColor', { label, value })}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value);
          setCopied(true);
          setTimeout(() => setCopied(false), 1500);
        } catch {
          setCopied(false);
        }
      }}
      className="inline-flex cursor-pointer items-center gap-1.5 rounded-md bg-white/[0.05] py-1 ps-1 pe-2 font-mono text-[12px] text-[#dbdee1] uppercase transition-colors hover:bg-white/[0.1] active:scale-[0.97]"
    >
      <span
        aria-hidden="true"
        className="size-4 rounded-[4px] shadow-[inset_0_0_0_1px_rgba(255,255,255,0.12)]"
        style={{ backgroundColor: value }}
      />
      <span dir="ltr">{copied ? t('actions.copied', { ns: 'common' }) : value}</span>
    </button>
  );
}

function DetailRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 py-2.5">
      <dt className="shrink-0 text-[12.5px] text-[#949ba4]">{label}</dt>
      <dd className="min-w-0 text-end text-[13px] text-[#dbdee1]">{children}</dd>
    </div>
  );
}

export function ProfileCard({
  result,
  downloadable = true,
}: {
  result: UserLookupResponse;
  downloadable?: boolean;
}) {
  const { t } = useT('lookup');
  const now = useNow();
  const language = useAppLanguage();
  const { user, profile } = result;
  const theme = profile?.themeColors;
  const accentHex = theme
    ? colorToHex(theme[0])
    : user.accentColor !== null
      ? colorToHex(user.accentColor)
      : null;
  const displayName = user.globalName ?? user.username;
  const memberSince = new Intl.DateTimeFormat(language, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(user.createdAt));
  const badges = result.badges.filter((badge) => badge.iconUrl);
  const badgeLabel = (badge: LookupBadge) =>
    result.mode === 'basic' || badge.description === badge.id
      ? t(`flags.${badge.id}`, { defaultValue: badge.id })
      : badge.description;

  return (
    <section
      aria-label={t('card.aria', { name: displayName })}
      className="w-full rounded-2xl bg-[#121318]"
    >
      <div
        className="relative h-52 w-full overflow-hidden rounded-t-2xl sm:h-60 lg:h-68"
        style={{ backgroundColor: accentHex ?? '#20222f' }}
      >
        {user.bannerUrl ? (
          <DownloadableImage
            disabled={!downloadable}
            url={user.bannerUrl}
            filename={`${user.username}-banner`}
            label={t('card.downloadBanner')}
            className="absolute inset-0"
          >
            <Image
              src={user.bannerUrl}
              alt=""
              fill
              unoptimized
              sizes="100vw"
              className="object-cover"
            />
          </DownloadableImage>
        ) : (
          <div
            aria-hidden="true"
            className="h-full w-full"
            style={{
              background: theme
                ? `linear-gradient(180deg, ${colorToHex(theme[0])} 0%, ${colorToHex(theme[1])} 100%)`
                : accentHex
                  ? 'linear-gradient(180deg, rgba(255,255,255,0.08) 0%, rgba(0,0,0,0.18) 100%)'
                  : 'linear-gradient(135deg, #232533 0%, #191a24 100%)',
            }}
          />
        )}
      </div>

      <div className="px-6 pb-8 sm:px-8 lg:px-10">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:gap-6">
            <div className="relative -mt-16 w-fit shrink-0 rounded-full bg-[#121318] p-2 sm:-mt-[72px]">
              <DownloadableImage
                disabled={!downloadable}
                url={user.avatarUrl}
                filename={`${user.username}-avatar`}
                label={t('card.downloadAvatar')}
                className="relative block size-32 rounded-full"
              >
                <Image
                  src={user.avatarUrl}
                  alt=""
                  width={128}
                  height={128}
                  unoptimized
                  className="size-32 rounded-full"
                />
              </DownloadableImage>
              {user.avatarDecorationUrl ? (
                <Image
                  src={user.avatarDecorationUrl}
                  alt=""
                  width={154}
                  height={154}
                  unoptimized
                  className="pointer-events-none absolute -inset-[5px] size-[154px] max-w-none"
                />
              ) : null}
            </div>

            <div className="min-w-0 space-y-1.5 sm:pb-2">
              <div className="flex flex-wrap items-center gap-2.5">
                <h2
                  dir="auto"
                  className="truncate text-2xl font-semibold tracking-[-0.03em] text-white sm:text-3xl"
                >
                  {displayName}
                </h2>
                {badges.length > 0 ? (
                  <div
                    role="list"
                    aria-label={t('card.badges')}
                    className="inline-flex flex-wrap items-center gap-1.5 rounded-lg bg-[#0b0c0f] px-1.5 py-1 shadow-[inset_0_0_0_1px_rgba(255,255,255,0.04)]"
                  >
                    {badges.map((badge) => (
                      <BadgeIcon key={badge.id} badge={badge} label={badgeLabel(badge)} />
                    ))}
                  </div>
                ) : null}
              </div>
              <p className="flex flex-wrap items-center gap-2 font-mono text-sm text-[#867e8e]">
                <span dir="ltr">
                  @{user.username}
                  {user.discriminator !== '0' ? `#${user.discriminator}` : ''}
                </span>
                {user.bot ? (
                  <span className="rounded-[4px] bg-[#5865f2] px-1.5 py-px font-sans text-[10px] font-semibold text-white uppercase">
                    {t('card.app')}
                  </span>
                ) : null}
                {user.guildTag ? (
                  <span className="inline-flex items-center gap-1 rounded-[4px] bg-white/[0.08] px-1.5 py-px font-sans text-[11px] font-semibold text-[#f2f3f5]">
                    {user.guildTagBadgeUrl ? (
                      <Image
                        src={user.guildTagBadgeUrl}
                        alt=""
                        width={14}
                        height={14}
                        unoptimized
                        className="size-3.5"
                      />
                    ) : null}
                    {user.guildTag}
                  </span>
                ) : null}
                {profile?.pronouns ? (
                  <span dir="auto" className="font-sans text-[#a9a3b4]">
                    · {profile.pronouns}
                  </span>
                ) : null}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-6 pt-5 lg:gap-8 lg:pt-0 lg:pb-2">
            <div>
              <StatLabel>{t('card.memberSince')}</StatLabel>
              <p className="mt-1 text-sm font-medium text-[#e4e0ed]">{memberSince}</p>
            </div>
            <div aria-hidden="true" className="hidden h-8 w-px bg-white/[0.08] sm:block" />
            <div>
              <StatLabel>{t('details.id')}</StatLabel>
              <div className="mt-1 flex items-center gap-2">
                <span dir="ltr" className="font-mono text-sm text-[#e4e0ed]">
                  {user.id}
                </span>
                <CopyIdButton value={user.id} />
              </div>
            </div>
          </div>
        </div>

        {profile?.bio ? (
          <div className="mt-6 border-t border-white/[0.06] pt-5">
            <StatLabel>{t('card.about')}</StatLabel>
            <div dir="auto" className="mt-2 max-w-3xl text-[14px] [&_*]:text-[14px]">
              <DiscordMarkdown source={profile.bio} now={now} />
            </div>
          </div>
        ) : null}
      </div>
    </section>
  );
}

const AVERAGE_MONTH_MS = 30.4375 * 24 * 60 * 60 * 1000;

function LeveledBadgeRow({
  badge,
  sinceIso,
  link,
}: {
  badge: DiscordUserBadge;
  sinceIso: string | null;
  link: string | null;
}) {
  const { t } = useT('lookup');
  const language = useAppLanguage();
  const now = useNow();
  const tier =
    badge.tiers.find((item) => item.key === badge.currentTierKey) ??
    [...badge.tiers].reverse().find((item) => item.owned) ??
    null;
  const next =
    badge.tiers.find((item) => item.key === badge.nextTierKey) ??
    badge.tiers.find((item) => !item.owned) ??
    null;
  const obtainedAt = tier?.obtainedAt ?? badge.obtainedAt;
  const summary = [
    badge.infoLabel ?? badge.description,
    obtainedAt
      ? t('collection.unlocked', {
          date: new Intl.DateTimeFormat(language, { dateStyle: 'medium' }).format(
            new Date(obtainedAt),
          ),
        })
      : null,
  ]
    .filter(Boolean)
    .join(' • ');
  const icon = tier?.iconUrl ?? badge.iconUrl;
  const sinceMs = sinceIso ? new Date(sinceIso).getTime() : Number.NaN;
  const progress = next
    ? computeBadgeTierProgress({
        currentText: badge.infoLabel ?? badge.description,
        currentTierText: tier?.milestoneText,
        nextTierText: next.milestoneText,
        currentMonthsOverride:
          now !== null && Number.isFinite(sinceMs) ? (now - sinceMs) / AVERAGE_MONTH_MS : null,
      })
    : null;
  const fraction = next ? (progress?.fraction ?? null) : 1;
  const percent = fraction === null ? null : Math.round(fraction * 100);

  return (
    <li className="rounded-lg bg-[#19191d] px-3 py-2.5">
      <div className="flex items-center gap-3">
        {icon ? (
          <Image src={icon} alt="" width={22} height={22} unoptimized className="size-[22px]" />
        ) : (
          <span aria-hidden="true" className="size-[22px] rounded-full bg-white/[0.06]" />
        )}
        <div className="min-w-0 flex-1">
          <p dir="auto" className="text-[13px] text-[#dbdee1]">
            {badge.name}
            {tier ? (
              <span className="ms-1.5 text-[11px] font-bold tracking-[0.04em] text-white uppercase">
                {tier.name}
              </span>
            ) : null}
          </p>
          {summary ? (
            <p dir="auto" className="truncate text-[11.5px] text-[#80848e]">
              {summary}
            </p>
          ) : null}
        </div>
        <span className="shrink-0 text-end text-[11.5px] text-[#949ba4]">
          {percent !== null && next ? (
            <span className="block font-mono text-[12px] font-semibold text-[#dbdee1]">
              {percent}%
            </span>
          ) : null}
          {next
            ? next.milestoneText
              ? t('collection.nextTierAt', { name: next.name, milestone: next.milestoneText })
              : t('collection.nextTier', { name: next.name })
            : t('collection.maxTier')}
        </span>
        {link ? <BadgeLink href={link} name={badge.name} /> : null}
      </div>
      {percent !== null ? (
        <div
          role="progressbar"
          aria-label={t('collection.progressAria', { name: badge.name })}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={percent}
          className="ms-[34px] mt-2 h-1.5 overflow-hidden rounded-full bg-white/[0.06]"
        >
          <div
            className={`h-full rounded-full transition-[width] duration-500 motion-reduce:transition-none ${
              next ? 'bg-[#5865f2]' : 'bg-[#23a55a]'
            }`}
            style={{ width: `${percent}%` }}
          />
        </div>
      ) : null}
    </li>
  );
}

function BadgeLink({ href, name }: { href: string; name: string }) {
  const { t } = useT('lookup');
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={t('badges.openLink', { name })}
      className="shrink-0 text-[#80848e] hover:text-[#f2f3f5]"
    >
      <ExternalLink size={14} aria-hidden="true" />
    </a>
  );
}

export function Details({ result }: { result: UserLookupResponse }) {
  const { t } = useT('lookup');
  const language = useAppLanguage();
  const { user, profile } = result;
  const leveled = result.collection.filter((badge) => badge.tiers.length > 0);
  const used = new Set<string>();
  const entries: {
    key: string;
    profileBadge: LookupBadge | null;
    leveled: DiscordUserBadge | null;
  }[] = result.badges.map((profileBadge) => {
    const match = leveled.find(
      (badge) => !used.has(badge.id) && isSameDiscordBadge(profileBadge, badge),
    );
    if (match) used.add(match.id);
    return { key: profileBadge.id, profileBadge, leveled: match ?? null };
  });
  for (const badge of leveled) {
    if (!used.has(badge.id)) entries.push({ key: badge.id, profileBadge: null, leveled: badge });
  }
  const colors = [
    user.accentColor !== null
      ? { label: t('details.accentColor'), value: colorToHex(user.accentColor) }
      : null,
    profile?.themeColors
      ? { label: t('details.themePrimary'), value: colorToHex(profile.themeColors[0]) }
      : null,
    profile?.themeColors
      ? { label: t('details.themeAccent'), value: colorToHex(profile.themeColors[1]) }
      : null,
  ].filter((color): color is { label: string; value: string } => color !== null);
  const sinceFor = (badge: DiscordUserBadge) =>
    /nitro/i.test(badge.name)
      ? (profile?.premiumSince ?? null)
      : /boost/i.test(badge.name)
        ? (profile?.boostingSince ?? null)
        : null;
  const formatDate = (iso: string | null) =>
    iso
      ? new Intl.DateTimeFormat(language, { dateStyle: 'medium', timeStyle: 'short' }).format(
          new Date(iso),
        )
      : t('details.none');

  return (
    <section
      aria-label={t('details.heading')}
      className="grid items-start rounded-2xl bg-[#121318] lg:grid-cols-2"
    >
      <div className="border-white/[0.06] px-5 py-3 lg:border-e">
        <h2 className="pt-2 pb-1 text-sm font-semibold text-[#f2f3f5]">{t('details.heading')}</h2>
        <dl className="divide-y divide-white/[0.05]">
          <DetailRow label={t('details.created')}>{formatDate(user.createdAt)}</DetailRow>
          <DetailRow label={t('details.type')}>
            {user.system ? t('details.system') : user.bot ? t('details.bot') : t('details.user')}
          </DetailRow>
          <DetailRow label={t('details.publicFlags')}>
            <code dir="ltr" className="font-mono text-[12.5px]">
              {user.publicFlags}
            </code>
          </DetailRow>
          {profile ? (
            <>
              <DetailRow label={t('details.nitro')}>
                {profile.premiumType
                  ? t(`premium.${PREMIUM_TYPE_KEYS[profile.premiumType] ?? 'unknown'}`)
                  : t('details.none')}
              </DetailRow>
              <DetailRow label={t('details.nitroSince')}>
                {formatDate(profile.premiumSince)}
              </DetailRow>
              <DetailRow label={t('details.boostingSince')}>
                {formatDate(profile.boostingSince)}
              </DetailRow>
              {profile.legacyUsername ? (
                <DetailRow label={t('details.legacyUsername')}>
                  <span dir="ltr">{profile.legacyUsername}</span>
                </DetailRow>
              ) : null}
            </>
          ) : null}
          {colors.length > 0 ? (
            <DetailRow label={t('details.colors')}>
              <span className="inline-flex flex-wrap justify-end gap-1.5">
                {colors.map((color) => (
                  <ColorSwatch key={color.label} value={color.value} label={color.label} />
                ))}
              </span>
            </DetailRow>
          ) : null}
        </dl>
      </div>

      <div className="border-t border-white/[0.06] p-5 lg:border-t-0">
        <h2 className="text-sm font-semibold text-[#f2f3f5]">
          {t('badges.heading', { count: entries.length })}
        </h2>
        {entries.length === 0 ? (
          <p className="mt-2 text-[12.5px] text-[#80848e]">
            {result.mode === 'basic' ? t('badges.noneBasic') : t('badges.none')}
          </p>
        ) : (
          <ul className="mt-3 space-y-1.5">
            {entries.map((entry) => {
              if (entry.leveled) {
                return (
                  <LeveledBadgeRow
                    key={entry.key}
                    badge={entry.leveled}
                    link={entry.profileBadge?.link ?? null}
                    sinceIso={sinceFor(entry.leveled)}
                  />
                );
              }
              const badge = entry.profileBadge;
              if (!badge) return null;
              const label =
                result.mode === 'basic' || badge.description === badge.id
                  ? t(`flags.${badge.id}`, { defaultValue: badge.id })
                  : badge.description;
              return (
                <li
                  key={entry.key}
                  className="flex items-center gap-3 rounded-lg bg-[#19191d] px-3 py-2"
                >
                  {badge.iconUrl ? (
                    <Image
                      src={badge.iconUrl}
                      alt=""
                      width={22}
                      height={22}
                      unoptimized
                      className="size-[22px]"
                    />
                  ) : (
                    <span aria-hidden="true" className="size-[22px] rounded-full bg-white/[0.06]" />
                  )}
                  <span dir="auto" className="min-w-0 flex-1 text-[13px] text-[#dbdee1]">
                    {label}
                  </span>
                  {badge.link ? <BadgeLink href={badge.link} name={label} /> : null}
                </li>
              );
            })}
          </ul>
        )}
        {result.mode === 'basic' ? (
          <p className="mt-3 text-[12px] text-[#80848e]">{t('badges.basicNote')}</p>
        ) : null}
      </div>
    </section>
  );
}

function LoadingState() {
  return (
    <div aria-hidden="true" className="space-y-6">
      <div className="h-[22rem] animate-pulse rounded-2xl bg-[#121318] motion-reduce:animate-none sm:h-[24rem]" />
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="h-64 animate-pulse rounded-2xl bg-[#121318] motion-reduce:animate-none" />
        <div className="h-64 animate-pulse rounded-2xl bg-[#121318] motion-reduce:animate-none" />
      </div>
    </div>
  );
}

export function UserLookup() {
  const { t } = useT('lookup');
  const inputId = useId();
  const hintId = useId();
  const { user, connectedAccounts, activeConnectedAccount, openAddAccountModal } =
    useDashboardAuth();
  const [query, setQuery] = useState('');
  const [mode, setMode] = useState<UserLookupMode>('basic');
  const [status, setStatus] = useState<'idle' | 'loading' | 'done' | 'error'>('idle');
  const [result, setResult] = useState<UserLookupResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [inputError, setInputError] = useState(false);
  const [bot, setBot] = useState<SavedBot | null>(null);
  const [botModalOpen, setBotModalOpen] = useState(false);
  const [botStatus, setBotStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const abortRef = useRef<AbortController | null>(null);

  const account = activeConnectedAccount ?? connectedAccounts[0] ?? null;
  const advancedBlocked = mode === 'advanced' && !account;
  const needsBot = mode === 'basic' && botStatus === 'ready' && !bot;
  const closeBotModal = useCallback(() => setBotModalOpen(false), []);

  useEffect(() => {
    const controller = new AbortController();
    fetchSavedBot(controller.signal)
      .then((response) => {
        setBot(response.bot);
        setBotStatus('ready');
      })
      .catch(() => {
        if (!controller.signal.aborted) setBotStatus('error');
      });
    return () => controller.abort();
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const userId = parseUserLookupQuery(query);
    if (!userId) {
      setInputError(true);
      return;
    }
    setInputError(false);
    if (needsBot) {
      setBotModalOpen(true);
      return;
    }
    if (advancedBlocked || (mode === 'basic' && !bot)) return;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setStatus('loading');
    setError(null);
    try {
      const next =
        mode === 'basic'
          ? await lookupBasicDiscordUser(userId, controller.signal)
          : await lookupAdvancedDiscordUser(userId, account?.id, controller.signal);
      setResult(next);
      setStatus('done');
    } catch (caught: unknown) {
      if (controller.signal.aborted) return;
      setError(
        caught instanceof ApiClientError
          ? caught.status === 0
            ? t('errors.offline')
            : caught.message
          : t('errors.offline'),
      );
      setStatus('error');
    }
  }

  return (
    <div className="space-y-6">
      <form onSubmit={submit} className="space-y-4 rounded-xl bg-[#121318] p-5" noValidate>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <SegmentedControl
            label={t('modeAria')}
            value={mode}
            onChange={(next) => setMode(next)}
            options={[
              { value: 'basic', label: t('modes.basic') },
              { value: 'advanced', label: t('modes.advanced') },
            ]}
          />
          <p className="text-[12.5px] text-[#80848e]">
            {mode === 'basic'
              ? t('modes.basicHint')
              : account
                ? t('modes.advancedHint', { name: account.displayName })
                : t('modes.advancedNoAccount')}
          </p>
        </div>

        <BanWarning mode={mode} />

        {mode === 'basic' && bot ? (
          <SavedBotRow
            bot={bot}
            onReplace={() => setBotModalOpen(true)}
            onRemoved={() => setBot(null)}
          />
        ) : null}
        {mode === 'basic' && botStatus === 'loading' ? (
          <div
            aria-hidden="true"
            className="h-[60px] animate-pulse rounded-lg bg-[#19191d] motion-reduce:animate-none"
          />
        ) : null}
        {mode === 'basic' && botStatus === 'error' ? (
          <p role="alert" className="text-[13px] text-[#f8a5a7]">
            {t('botToken.loadError')}
          </p>
        ) : null}

        <div className="flex flex-col gap-2 sm:flex-row">
          <div className="relative min-w-0 flex-1">
            <label htmlFor={inputId} className="sr-only">
              {t('inputLabel')}
            </label>
            <SearchNormal1
              size={16}
              aria-hidden="true"
              className="pointer-events-none absolute start-3.5 top-1/2 -translate-y-1/2 text-[#80848e]"
            />
            <input
              id={inputId}
              value={query}
              dir="ltr"
              inputMode="numeric"
              autoComplete="off"
              spellCheck={false}
              aria-invalid={inputError}
              aria-describedby={hintId}
              placeholder={t('inputPlaceholder')}
              onChange={(event) => {
                setQuery(event.target.value);
                setInputError(false);
              }}
              className={`h-11 w-full rounded-md bg-[#19191d] ps-10 pe-3.5 font-mono text-[14px] text-white placeholder:font-sans placeholder:text-white/30 outline-none focus:outline-none focus-visible:outline-none ${
                inputError ? 'ring-1 ring-[#f23f43]' : ''
              }`}
            />
          </div>
          {advancedBlocked ? (
            <button
              type="button"
              onClick={openAddAccountModal}
              className="du-btn du-btn-primary du-btn-lg"
            >
              {t('connectAccount')}
            </button>
          ) : needsBot ? (
            <button
              type="button"
              onClick={() => setBotModalOpen(true)}
              className="du-btn du-btn-primary du-btn-lg"
            >
              {t('botToken.add')}
            </button>
          ) : (
            <button
              type="submit"
              disabled={status === 'loading' || !query.trim() || (mode === 'basic' && !bot)}
              className="du-btn du-btn-primary du-btn-lg min-w-28"
            >
              {status === 'loading' ? (
                <LoaderCircle
                  size={16}
                  className="animate-spin motion-reduce:animate-none"
                  aria-hidden="true"
                />
              ) : null}
              {t('submit')}
            </button>
          )}
        </div>
        <p
          id={hintId}
          className={`text-[12px] ${inputError ? 'text-[#f8a5a7]' : 'text-[#80848e]'}`}
        >
          {inputError ? t('errors.invalidId') : t('inputHint')}
        </p>
      </form>

      {botModalOpen ? (
        <AddBotModal
          replacing={bot !== null}
          ownDiscordIds={[user.discordId, ...connectedAccounts.map((item) => item.discordId)]}
          onSaved={setBot}
          onClose={closeBotModal}
        />
      ) : null}

      <div aria-live="polite">
        {status === 'loading' ? <LoadingState /> : null}
        {status === 'error' && error ? (
          <div
            role="alert"
            className="flex items-start gap-3 rounded-xl bg-[#f23f43]/[0.08] px-5 py-4 text-[13.5px] text-[#f8a5a7]"
          >
            <TriangleAlert size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
            {error}
          </div>
        ) : null}
        {status === 'done' && result ? (
          <div className="space-y-6">
            <ProfileCard result={result} />
            {result.privateProfile ? (
              <div
                role="status"
                className="flex items-start gap-2.5 rounded-lg bg-[#f23f43]/10 px-3.5 py-2.5 text-[13px] leading-relaxed text-[#ffc9ca]"
              >
                <EyeOff
                  aria-hidden="true"
                  size={16}
                  strokeWidth={2}
                  className="mt-[3px] shrink-0 text-[#f27474]"
                />
                <span>
                  <span className="font-semibold text-[#ffe1e2]">{t('private.title')}</span>{' '}
                  {t('private.body')}
                </span>
              </div>
            ) : null}
            <div
              role="note"
              className="flex items-start gap-2.5 rounded-lg bg-[#5865f2]/10 px-3.5 py-2.5 text-[13px] leading-relaxed text-[#d4d8ff]"
            >
              <Info
                aria-hidden="true"
                size={16}
                strokeWidth={2}
                className="mt-[3px] shrink-0 text-[#949cf7]"
              />
              <span>{t('card.downloadHint')}</span>
            </div>
            <Details result={result} />
          </div>
        ) : null}
        {status === 'idle' ? (
          <div className="rounded-xl bg-[#121318] px-6 py-10 text-center">
            <p className="text-sm font-medium text-[#dbdee1]">{t('empty.title')}</p>
            <p className="mx-auto mt-1 max-w-md text-[12.5px] text-[#80848e]">{t('empty.body')}</p>
          </div>
        ) : null}
      </div>
    </div>
  );
}
