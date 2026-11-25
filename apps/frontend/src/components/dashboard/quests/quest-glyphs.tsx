import type { SVGProps } from 'react';

export type QuestGlyphProps = SVGProps<SVGSVGElement>;

/**
 * Discord's green verified partner badge displayed next to quest sponsors.
 */
export function VerifiedPartnerBadge(props: QuestGlyphProps) {
  return (
    <svg viewBox="0 0 16 16" fill="none" aria-hidden="true" focusable="false" {...props}>
      <path
        d="M7.4 1.38a1.1 1.1 0 0 1 1.2 0l1.02.66c.24.16.53.22.82.18l1.2-.16a1.1 1.1 0 0 1 1.15.77l.37 1.16c.09.27.27.51.51.66l1.02.65a1.1 1.1 0 0 1 .44 1.3l-.4 1.15c-.1.27-.1.57 0 .84l.4 1.15a1.1 1.1 0 0 1-.44 1.3l-1.02.65a1.1 1.1 0 0 0-.51.66l-.37 1.16a1.1 1.1 0 0 1-1.15.77l-1.2-.16a1.1 1.1 0 0 0-.82.18l-1.02.66a1.1 1.1 0 0 1-1.2 0l-1.02-.66a1.1 1.1 0 0 0-.82-.18l-1.2.16a1.1 1.1 0 0 1-1.15-.77l-.37-1.16a1.1 1.1 0 0 0-.51-.66l-1.02-.65a1.1 1.1 0 0 1-.44-1.3l.4-1.15a1.1 1.1 0 0 0 0-.84l-.4-1.15a1.1 1.1 0 0 1 .44-1.3l1.02-.65c.24-.15.42-.39.51-.66l.37-1.16a1.1 1.1 0 0 1 1.15-.77l1.2.16c.29.04.58-.02.82-.18l1.02-.66Z"
        fill="#23a55a"
      />
      <path
        d="M5.45 8.15 7.1 9.8l3.55-3.6"
        stroke="#ffffff"
        strokeWidth={1.75}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/**
 * Monochrome inline Discord Orb glyph rendered beside Orb reward counts.
 */
export function DiscordOrbInlineGlyph(props: QuestGlyphProps) {
  return (
    <svg viewBox="0 0 16 16" fill="none" aria-hidden="true" focusable="false" {...props}>
      <circle cx="8" cy="8" r="6.35" stroke="currentColor" strokeWidth={1.45} />
      <path
        d="M8 3.65L9.28 6.72L12.35 8L9.28 9.28L8 12.35L6.72 9.28L3.65 8L6.72 6.72L8 3.65Z"
        fill="currentColor"
      />
    </svg>
  );
}

export function GamepadLaunchGlyph(props: QuestGlyphProps) {
  return (
    <svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true" focusable="false" {...props}>
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M6.25 4.75C3.92 4.75 2.08 6.78 2.27 9.1L2.64 13.5C2.77 14.99 4.02 16.12 5.51 16.12C6.47 16.12 7.36 15.63 7.87 14.82L8.75 13.42H11.25L12.13 14.82C12.64 15.63 13.53 16.12 14.49 16.12C15.98 16.12 17.23 14.99 17.36 13.5L17.73 9.1C17.92 6.78 16.08 4.75 13.75 4.75H6.25ZM6.75 7.4C7.16 7.4 7.5 7.74 7.5 8.15V9.1H8.45C8.86 9.1 9.2 9.44 9.2 9.85C9.2 10.26 8.86 10.6 8.45 10.6H7.5V11.55C7.5 11.96 7.16 12.3 6.75 12.3C6.34 12.3 6 11.96 6 11.55V10.6H5.05C4.64 10.6 4.3 10.26 4.3 9.85C4.3 9.44 4.64 9.1 5.05 9.1H6V8.15C6 7.74 6.34 7.4 6.75 7.4ZM14.65 8.45C14.65 9.03 14.18 9.5 13.6 9.5C13.02 9.5 12.55 9.03 12.55 8.45C12.55 7.87 13.02 7.4 13.6 7.4C14.18 7.4 14.65 7.87 14.65 8.45ZM12.3 11.2C12.3 11.78 11.83 12.25 11.25 12.25C10.67 12.25 10.2 11.78 10.2 11.2C10.2 10.62 10.67 10.15 11.25 10.15C11.83 10.15 12.3 10.62 12.3 11.2Z"
      />
    </svg>
  );
}

export function PlayTriangleGlyph(props: QuestGlyphProps) {
  return (
    <svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true" focusable="false" {...props}>
      <path d="M5.25 3.68C5.25 3.04 5.95 2.64 6.5 2.97L12.64 6.66C13.17 6.98 13.17 7.76 12.64 8.08L6.5 11.77C5.95 12.1 5.25 11.7 5.25 11.06V3.68Z" />
    </svg>
  );
}

export function OverflowDotsGlyph(props: QuestGlyphProps) {
  return (
    <svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true" focusable="false" {...props}>
      <circle cx="3.5" cy="8" r="1.35" />
      <circle cx="8" cy="8" r="1.35" />
      <circle cx="12.5" cy="8" r="1.35" />
    </svg>
  );
}

export function FilterSlidersGlyph(props: QuestGlyphProps) {
  return (
    <svg
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.45}
      strokeLinecap="round"
      aria-hidden="true"
      focusable="false"
      {...props}
    >
      <path d="M2.5 4.25H13.5" />
      <path d="M2.5 8H13.5" />
      <path d="M2.5 11.75H13.5" />
      <circle cx="5.25" cy="4.25" r="1.4" fill="currentColor" stroke="none" />
      <circle cx="10.75" cy="8" r="1.4" fill="currentColor" stroke="none" />
      <circle cx="6.75" cy="11.75" r="1.4" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function ChevronDownGlyph(props: QuestGlyphProps) {
  return (
    <svg
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.65}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      {...props}
    >
      <path d="M4.25 6.25L8 10L11.75 6.25" />
    </svg>
  );
}

export function RefreshArrowsGlyph(props: QuestGlyphProps) {
  return (
    <svg
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      {...props}
    >
      <path d="M13.25 8a5.25 5.25 0 1 1-1.38-3.55" />
      <path d="M13.25 2.75v2.75H10.5" />
    </svg>
  );
}

export function QueueLayersGlyph(props: QuestGlyphProps) {
  return (
    <svg
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      {...props}
    >
      <path d="M2.75 4.25h7.5" />
      <path d="M2.75 8h5.5" />
      <path d="M2.75 11.75h5.5" />
      <path d="M10.75 7.5 13.5 9.5l-2.75 2V7.5Z" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function StopSquareGlyph(props: QuestGlyphProps) {
  return (
    <svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true" focusable="false" {...props}>
      <rect x="4" y="4" width="8" height="8" rx="1.5" />
    </svg>
  );
}
