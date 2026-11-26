export type DiscordTimestampStyle = 't' | 'T' | 'd' | 'D' | 'f' | 'F' | 'R';

export interface DiscordTimestampFormat {
  style: DiscordTimestampStyle;
  label: string;
  tag: string;
  preview: string;
}

const RELATIVE_UNITS: readonly { unit: Intl.RelativeTimeFormatUnit; seconds: number }[] = [
  { unit: 'year', seconds: 31_536_000 },
  { unit: 'month', seconds: 2_592_000 },
  { unit: 'day', seconds: 86_400 },
  { unit: 'hour', seconds: 3_600 },
  { unit: 'minute', seconds: 60 },
  { unit: 'second', seconds: 1 },
];

export function formatRelativeTimestamp(
  targetMs: number,
  referenceMs: number,
  locale: string = 'en-US',
): string {
  const diffSeconds = Math.round((targetMs - referenceMs) / 1000);
  const absSeconds = Math.abs(diffSeconds);
  const formatter = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' });

  for (const { unit, seconds } of RELATIVE_UNITS) {
    if (absSeconds >= seconds || unit === 'second') {
      const value = Math.round(diffSeconds / seconds);
      return formatter.format(value, unit);
    }
  }

  return formatter.format(0, 'second');
}

export function buildDiscordTimestampFormats(
  date: Date,
  referenceDate: Date = new Date(),
  timeZone?: string,
  locale: string = 'en-US',
): DiscordTimestampFormat[] {
  const unixSeconds = Math.floor(date.getTime() / 1000);
  const tzOption = timeZone ? { timeZone } : {};

  return [
    {
      style: 't',
      label: 'Short time',
      tag: `<t:${unixSeconds}:t>`,
      preview: new Intl.DateTimeFormat(locale, {
        timeStyle: 'short',
        ...tzOption,
      }).format(date),
    },
    {
      style: 'T',
      label: 'Long time',
      tag: `<t:${unixSeconds}:T>`,
      preview: new Intl.DateTimeFormat(locale, {
        timeStyle: 'medium',
        ...tzOption,
      }).format(date),
    },
    {
      style: 'd',
      label: 'Short date',
      tag: `<t:${unixSeconds}:d>`,
      preview: new Intl.DateTimeFormat(locale, {
        dateStyle: 'short',
        ...tzOption,
      }).format(date),
    },
    {
      style: 'D',
      label: 'Long date',
      tag: `<t:${unixSeconds}:D>`,
      preview: new Intl.DateTimeFormat(locale, {
        dateStyle: 'long',
        ...tzOption,
      }).format(date),
    },
    {
      style: 'f',
      label: 'Date & time',
      tag: `<t:${unixSeconds}:f>`,
      preview: new Intl.DateTimeFormat(locale, {
        dateStyle: 'long',
        timeStyle: 'short',
        ...tzOption,
      }).format(date),
    },
    {
      style: 'F',
      label: 'Full date & time',
      tag: `<t:${unixSeconds}:F>`,
      preview: new Intl.DateTimeFormat(locale, {
        dateStyle: 'full',
        timeStyle: 'short',
        ...tzOption,
      }).format(date),
    },
    {
      style: 'R',
      label: 'Relative',
      tag: `<t:${unixSeconds}:R>`,
      preview: formatRelativeTimestamp(date.getTime(), referenceDate.getTime(), locale),
    },
  ];
}

export function toLocalDateTimeInputValue(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, '0');
  return [
    date.getFullYear(),
    '-',
    pad(date.getMonth() + 1),
    '-',
    pad(date.getDate()),
    'T',
    pad(date.getHours()),
    ':',
    pad(date.getMinutes()),
  ].join('');
}

export function formatUtcTimestamp(isoString: string, locale: string = 'en-US'): string {
  const parsed = new Date(isoString);
  if (Number.isNaN(parsed.getTime())) {
    return isoString;
  }
  return new Intl.DateTimeFormat(locale, {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'UTC',
  }).format(parsed);
}
