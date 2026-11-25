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
 * Discord's official Orb mark, drawn in the current text color beside Orb reward counts.
 */
export function DiscordOrbInlineGlyph(props: QuestGlyphProps) {
  return (
    <svg viewBox="0 0 321 320" fill="none" aria-hidden="true" focusable="false" {...props}>
      <path
        fill="currentColor"
        fillRule="evenodd"
        clipRule="evenodd"
        d="M166.853 1.22747C162.902 -0.409155 158.463 -0.409156 154.511 1.22747L52.8301 43.3453C48.8789 44.9819 45.7397 48.1211 44.1031 52.0722L1.98528 153.754C0.348658 157.705 0.348656 162.144 1.98528 166.095L44.1031 267.777C45.7397 271.728 48.8789 274.867 52.83 276.504L154.511 318.622C158.463 320.258 162.902 320.258 166.853 318.622L268.535 276.504C272.486 274.867 275.625 271.728 277.262 267.777L319.379 166.095C321.016 162.144 321.016 157.705 319.379 153.754L277.262 52.0722C275.625 48.1211 272.486 44.9819 268.535 43.3453L166.853 1.22747ZM155.335 44.1734C158.284 41.2236 163.067 41.2234 166.016 44.1731L276.191 154.342C279.141 157.292 279.141 162.074 276.191 165.024L166.016 275.193C163.067 278.143 158.284 278.143 155.335 275.193L45.1711 165.024C42.2216 162.074 42.2216 157.292 45.1711 154.342L155.335 44.1734Z"
      />
      <path
        fill="currentColor"
        d="M165.446 100.754C168.311 113.585 174.752 125.343 184.023 134.665C193.294 143.988 205.016 150.494 217.831 153.43C219.085 153.72 220.203 154.426 221.004 155.433C221.805 156.44 222.241 157.689 222.241 158.975C222.241 160.262 221.805 161.511 221.004 162.518C220.203 163.525 219.085 164.231 217.831 164.52C205.031 167.386 193.309 173.832 184.034 183.108C174.758 192.383 168.312 204.105 165.446 216.905C165.157 218.159 164.451 219.278 163.444 220.079C162.437 220.88 161.188 221.316 159.901 221.316C158.614 221.316 157.366 220.88 156.359 220.079C155.352 219.278 154.646 218.159 154.356 216.905C151.431 204.108 144.947 192.4 135.652 183.131C126.357 173.862 114.63 167.41 101.825 164.52C100.572 164.231 99.4531 163.525 98.6521 162.518C97.8511 161.511 97.415 160.262 97.415 158.975C97.415 157.689 97.8511 156.44 98.6521 155.433C99.4531 154.426 100.572 153.72 101.825 153.43C114.634 150.498 126.356 144.013 135.648 134.722C144.939 125.431 151.423 113.708 154.356 100.9C154.629 99.6418 155.32 98.5134 156.316 97.6988C157.313 96.8842 158.556 96.4315 159.843 96.4146C161.13 96.3976 162.385 96.8175 163.402 97.6055C164.42 98.3936 165.141 99.5034 165.446 100.754Z"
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
