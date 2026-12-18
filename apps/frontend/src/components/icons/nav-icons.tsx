import type { SVGProps } from 'react';

export type NavIconProps = SVGProps<SVGSVGElement>;

export function SidebarPanelGlyph(props: NavIconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true" focusable="false" {...props}>
      <rect x="2.25" y="3.25" width="15.5" height="13.5" rx="3" opacity={0.32} />
      <path d="M5.25 3.25H8.5V16.75H5.25C3.593 16.75 2.25 15.407 2.25 13.75V6.25C2.25 4.593 3.593 3.25 5.25 3.25Z" />
      <rect x="10.25" y="6.25" width="5" height="1.5" rx="0.75" />
      <rect x="10.25" y="9.25" width="3.5" height="1.5" rx="0.75" />
    </svg>
  );
}

export function OverviewGlyph(props: NavIconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true" focusable="false" {...props}>
      <rect x="2.5" y="2.5" width="6.5" height="6.5" rx="2" />
      <rect x="2.5" y="11" width="6.5" height="6.5" rx="2" opacity={0.5} />
      <rect x="11" y="11" width="6.5" height="6.5" rx="2" />
      <path d="M14.25 2.75C14.733 2.75 15.125 3.142 15.125 3.625V5.125H16.625C17.108 5.125 17.5 5.517 17.5 6C17.5 6.483 17.108 6.875 16.625 6.875H15.125V8.375C15.125 8.858 14.733 9.25 14.25 9.25C13.767 9.25 13.375 8.858 13.375 8.375V6.875H11.875C11.392 6.875 11 6.483 11 6C11 5.517 11.392 5.125 11.875 5.125H13.375V3.625C13.375 3.142 13.767 2.75 14.25 2.75Z" />
    </svg>
  );
}

export function QuestsGlyph(props: NavIconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true" focusable="false" {...props}>
      <path
        opacity={0.36}
        d="M10 2C14.418 2 18 5.582 18 10C18 14.418 14.418 18 10 18C5.582 18 2 14.418 2 10C2 5.582 5.582 2 10 2Z"
      />
      <path d="M10 4.35L11.62 8.38L15.65 10L11.62 11.62L10 15.65L8.38 11.62L4.35 10L8.38 8.38L10 4.35Z" />
      <circle cx="15.8" cy="4.2" r="1.25" />
    </svg>
  );
}

export function SnowflakeGlyph(props: NavIconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true" focusable="false" {...props}>
      <path
        opacity={0.42}
        d="M10 2C10.552 2 11 2.448 11 3V17C11 17.552 10.552 18 10 18C9.448 18 9 17.552 9 17V3C9 2.448 9.448 2 10 2ZM3.072 6C3.348 5.522 3.96 5.358 4.438 5.634L16.562 12.634C17.04 12.91 17.204 13.522 16.928 14C16.652 14.478 16.04 14.642 15.562 14.366L3.438 7.366C2.96 7.09 2.796 6.478 3.072 6ZM16.928 6C17.204 6.478 17.04 7.09 16.562 7.366L4.438 14.366C3.96 14.642 3.348 14.478 3.072 14C2.796 13.522 2.96 12.91 3.438 12.634L15.562 5.634C16.04 5.358 16.652 5.522 16.928 6Z"
      />
      <path d="M10 5.6L13.81 7.8V12.2L10 14.4L6.19 12.2V7.8L10 5.6Z" />
    </svg>
  );
}

export function TimestampGlyph(props: NavIconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true" focusable="false" {...props}>
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M10 2.25C5.72 2.25 2.25 5.72 2.25 10C2.25 14.28 5.72 17.75 10 17.75C14.28 17.75 17.75 14.28 17.75 10C17.75 5.72 14.28 2.25 10 2.25ZM10.85 6.25C10.85 5.78 10.47 5.4 10 5.4C9.53 5.4 9.15 5.78 9.15 6.25V10.22C9.15 10.5 9.29 10.77 9.52 10.92L12.37 12.82C12.76 13.08 13.29 12.98 13.55 12.59C13.81 12.2 13.71 11.67 13.32 11.41L10.85 9.77V6.25Z"
      />
    </svg>
  );
}

export function EmbedCardGlyph(props: NavIconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true" focusable="false" {...props}>
      <rect x="2.25" y="3.25" width="2.75" height="13.5" rx="1.375" />
      <rect x="6.5" y="3.25" width="11.25" height="13.5" rx="2.5" opacity={0.34} />
      <rect x="8.5" y="6" width="6.25" height="1.75" rx="0.875" />
      <rect x="8.5" y="9.25" width="7.25" height="1.5" rx="0.75" opacity={0.85} />
      <rect x="8.5" y="12" width="4.75" height="1.5" rx="0.75" opacity={0.85} />
    </svg>
  );
}

export function PermissionsGlyph(props: NavIconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true" focusable="false" {...props}>
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M9.64 2.18C9.87 2.09 10.13 2.09 10.36 2.18L16.36 4.48C16.75 4.63 17 5 17 5.42V9.85C17 13.73 14.22 16.92 10.31 17.87C10.11 17.92 9.89 17.92 9.69 17.87C5.78 16.92 3 13.73 3 9.85V5.42C3 5 3.25 4.63 3.64 4.48L9.64 2.18ZM13.33 8.43C13.66 8.1 13.66 7.56 13.33 7.23C13 6.9 12.46 6.9 12.13 7.23L9.2 10.16L7.87 8.83C7.54 8.5 7 8.5 6.67 8.83C6.34 9.16 6.34 9.7 6.67 10.03L8.6 11.96C8.93 12.29 9.47 12.29 9.8 11.96L13.33 8.43Z"
      />
    </svg>
  );
}

export function WebhookGlyph(props: NavIconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true" focusable="false" {...props}>
      <rect x="2.25" y="3.5" width="15.5" height="13" rx="3" opacity={0.34} />
      <path d="M5.6 7.15C5.93 6.82 6.47 6.82 6.8 7.15L9.15 9.5C9.48 9.83 9.48 10.37 9.15 10.7L6.8 13.05C6.47 13.38 5.93 13.38 5.6 13.05C5.27 12.72 5.27 12.18 5.6 11.85L7.35 10.1L5.6 8.35C5.27 8.02 5.27 7.48 5.6 7.15Z" />
      <rect x="10.25" y="11.5" width="4.5" height="1.75" rx="0.875" />
    </svg>
  );
}

export function SlashCommandGlyph(props: NavIconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true" focusable="false" {...props}>
      <rect x="2.25" y="3.5" width="15.5" height="13" rx="3" opacity={0.34} />
      <path d="M10.94 6.18C11.39 6.33 11.63 6.81 11.48 7.26L9.48 13.26C9.33 13.71 8.85 13.95 8.4 13.8C7.95 13.65 7.71 13.17 7.86 12.72L9.86 6.72C10.01 6.27 10.49 6.03 10.94 6.18Z" />
      <rect x="12.25" y="11.5" width="3" height="1.75" rx="0.875" />
    </svg>
  );
}

export function UserLookupGlyph(props: NavIconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true" focusable="false" {...props}>
      <circle cx="8.5" cy="6.75" r="3.25" opacity={0.4} />
      <path
        opacity={0.4}
        d="M2.75 15.5C2.75 12.738 5.324 10.75 8.5 10.75C9.18 10.75 9.832 10.84 10.44 11.008C9.98 11.6 9.75 12.33 9.75 13.125C9.75 14.25 10.21 15.268 10.953 16H3.25C2.974 16 2.75 15.776 2.75 15.5Z"
      />
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M13.875 10.5C12.425 10.5 11.25 11.675 11.25 13.125C11.25 14.575 12.425 15.75 13.875 15.75C14.377 15.75 14.846 15.609 15.244 15.365L16.47 16.59C16.763 16.883 17.237 16.883 17.53 16.59C17.823 16.297 17.823 15.823 17.53 15.53L16.305 14.304C16.359 14.216 16.5 13.698 16.5 13.125C16.5 11.675 15.325 10.5 13.875 10.5ZM12.75 13.125C12.75 12.504 13.254 12 13.875 12C14.496 12 15 12.504 15 13.125C15 13.746 14.496 14.25 13.875 14.25C13.254 14.25 12.75 13.746 12.75 13.125Z"
      />
    </svg>
  );
}

export function RichPresenceGlyph(props: NavIconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true" focusable="false" {...props}>
      <rect x="2" y="6" width="12.5" height="11" rx="3" opacity={0.36} />
      <rect x="4.25" y="8.25" width="4.5" height="4.5" rx="1.25" />
      <rect x="10" y="8.75" width="2.75" height="1.5" rx="0.75" />
      <rect x="10" y="11.25" width="2" height="1.5" rx="0.75" />
      <rect x="4.25" y="14" width="8.5" height="1.5" rx="0.75" opacity={0.7} />
      <circle cx="15.75" cy="4.25" r="1.5" />
      <path d="M12.9 2.05a.75.75 0 0 1 .03 1.06 1.9 1.9 0 0 0 0 2.28.75.75 0 1 1-1.09 1.03 3.4 3.4 0 0 1 0-4.34.75.75 0 0 1 1.06-.03Z" />
      <path d="M18.6 2.05a.75.75 0 0 0-.03 1.06 1.9 1.9 0 0 1 0 2.28.75.75 0 1 0 1.09 1.03 3.4 3.4 0 0 0 0-4.34.75.75 0 0 0-1.06-.03Z" />
    </svg>
  );
}

export function MarkdownGlyph(props: NavIconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true" focusable="false" {...props}>
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M4.5 3.25C3.257 3.25 2.25 4.257 2.25 5.5V14.5C2.25 15.743 3.257 16.75 4.5 16.75H15.5C16.743 16.75 17.75 15.743 17.75 14.5V5.5C17.75 4.257 16.743 3.25 15.5 3.25H4.5ZM5.75 7.25C5.75 6.836 6.086 6.5 6.5 6.5H7.22C7.516 6.5 7.785 6.674 7.905 6.944L9.25 9.97L10.595 6.944C10.715 6.674 10.984 6.5 11.28 6.5H12C12.414 6.5 12.75 6.836 12.75 7.25V12.75C12.75 13.164 12.414 13.5 12 13.5C11.586 13.5 11.25 13.164 11.25 12.75V9.25L9.935 12.208C9.815 12.478 9.546 12.652 9.25 12.652C8.954 12.652 8.685 12.478 8.565 12.208L7.25 9.25V12.75C7.25 13.164 6.914 13.5 6.5 13.5C6.086 13.5 5.75 13.164 5.75 12.75V7.25ZM14.75 7.25C14.75 6.836 14.414 6.5 14 6.5C13.586 6.5 13.25 6.836 13.25 7.25V12.75C13.25 13.164 13.586 13.5 14 13.5C14.414 13.5 14.75 13.164 14.75 12.75V7.25Z"
      />
    </svg>
  );
}

export function BadgeGlyph(props: NavIconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true" focusable="false" {...props}>
      <path
        opacity={0.34}
        d="M10 2.4C13.314 2.4 16 5.086 16 8.4C16 11.086 14.2 13.35 11.75 14.15L12.35 17.1C12.45 17.59 11.97 17.98 11.52 17.78L10 17.1L8.48 17.78C8.03 17.98 7.55 17.59 7.65 17.1L8.25 14.15C5.8 13.35 4 11.086 4 8.4C4 5.086 6.686 2.4 10 2.4Z"
      />
      <circle cx="10" cy="8.4" r="3.1" />
      <circle cx="10" cy="8.4" r="1.35" opacity={0.55} />
    </svg>
  );
}

export function SettingsGlyph(props: NavIconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true" focusable="false" {...props}>
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M8.57 2.45C8.73 1.9 9.24 1.52 9.81 1.52H10.19C10.76 1.52 11.27 1.9 11.43 2.45L11.78 3.63C12.16 3.75 12.53 3.91 12.88 4.1L13.97 3.55C14.48 3.29 15.1 3.39 15.51 3.8L15.78 4.07C16.19 4.48 16.29 5.1 16.03 5.61L15.48 6.7C15.67 7.05 15.83 7.42 15.95 7.8L17.13 8.15C17.68 8.31 18.06 8.82 18.06 9.39V9.77C18.06 10.34 17.68 10.85 17.13 11.01L15.95 11.36C15.83 11.74 15.67 12.11 15.48 12.46L16.03 13.55C16.29 14.06 16.19 14.68 15.78 15.09L15.51 15.36C15.1 15.77 14.48 15.87 13.97 15.61L12.88 15.06C12.53 15.25 12.16 15.41 11.78 15.53L11.43 16.71C11.27 17.26 10.76 17.64 10.19 17.64H9.81C9.24 17.64 8.73 17.26 8.57 16.71L8.22 15.53C7.84 15.41 7.47 15.25 7.12 15.06L6.03 15.61C5.52 15.87 4.9 15.77 4.49 15.36L4.22 15.09C3.81 14.68 3.71 14.06 3.97 13.55L4.52 12.46C4.33 12.11 4.17 11.74 4.05 11.36L2.87 11.01C2.32 10.85 1.94 10.34 1.94 9.77V9.39C1.94 8.82 2.32 8.31 2.87 8.15L4.05 7.8C4.17 7.42 4.33 7.05 4.52 6.7L3.97 5.61C3.71 5.1 3.81 4.48 4.22 4.07L4.49 3.8C4.9 3.39 5.52 3.29 6.03 3.55L7.12 4.1C7.47 3.91 7.84 3.75 8.22 3.63L8.57 2.45ZM10 12.15C11.42 12.15 12.57 11 12.57 9.58C12.57 8.16 11.42 7.01 10 7.01C8.58 7.01 7.43 8.16 7.43 9.58C7.43 11 8.58 12.15 10 12.15Z"
      />
    </svg>
  );
}

export function SwitchAccountGlyph(props: NavIconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true" focusable="false" {...props}>
      <circle cx="7.75" cy="6.75" r="2.75" />
      <path d="M2.75 15.25C2.75 12.9 4.75 11.25 7.75 11.25C10.75 11.25 12.75 12.9 12.75 15.25C12.75 15.94 12.19 16.5 11.5 16.5H4C3.31 16.5 2.75 15.94 2.75 15.25Z" />
      <circle cx="13.75" cy="7.5" r="2.15" opacity={0.48} />
      <path
        opacity={0.48}
        d="M12.6 11.55C15.1 11.75 17.25 13.1 17.25 15.15C17.25 15.84 16.69 16.4 16 16.4H13.6C13.95 15.88 14.15 15.22 14.15 14.45C14.15 13.25 13.55 12.25 12.6 11.55Z"
      />
    </svg>
  );
}

export function AddAccountGlyph(props: NavIconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true" focusable="false" {...props}>
      <circle cx="8" cy="6.75" r="2.85" />
      <path d="M2.75 15.25C2.75 12.85 4.85 11.25 8 11.25C11.15 11.25 13.25 12.85 13.25 15.25C13.25 15.94 12.69 16.5 12 16.5H4C3.31 16.5 2.75 15.94 2.75 15.25Z" />
      <path d="M15.25 5.5C15.664 5.5 16 5.836 16 6.25V7.75H17.5C17.914 7.75 18.25 8.086 18.25 8.5C18.25 8.914 17.914 9.25 17.5 9.25H16V10.75C16 11.164 15.664 11.5 15.25 11.5C14.836 11.5 14.5 11.164 14.5 10.75V9.25H13C12.586 9.25 12.25 8.914 12.25 8.5C12.25 8.086 12.586 7.75 13 7.75H14.5V6.25C14.5 5.836 14.836 5.5 15.25 5.5Z" />
    </svg>
  );
}

export function LogOutGlyph(props: NavIconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true" focusable="false" {...props}>
      <path
        opacity={0.42}
        d="M4.75 2.75H10.5C11.605 2.75 12.5 3.645 12.5 4.75V6.5C12.5 6.914 12.164 7.25 11.75 7.25C11.336 7.25 11 6.914 11 6.5V4.75C11 4.474 10.776 4.25 10.5 4.25H4.75C4.474 4.25 4.25 4.474 4.25 4.75V15.25C4.25 15.526 4.474 15.75 4.75 15.75H10.5C10.776 15.75 11 15.526 11 15.25V13.5C11 13.086 11.336 12.75 11.75 12.75C12.164 12.75 12.5 13.086 12.5 13.5V15.25C12.5 16.355 11.605 17.25 10.5 17.25H4.75C3.645 17.25 2.75 16.355 2.75 15.25V4.75C2.75 3.645 3.645 2.75 4.75 2.75Z"
      />
      <path d="M13.68 6.47C13.973 6.177 14.448 6.177 14.74 6.47L17.74 9.47C18.033 9.763 18.033 10.237 17.74 10.53L14.74 13.53C14.448 13.823 13.973 13.823 13.68 13.53C13.387 13.237 13.387 12.763 13.68 12.47L15.4 10.75H8.75C8.336 10.75 8 10.414 8 10C8 9.586 8.336 9.25 8.75 9.25H15.4L13.68 7.53C13.387 7.237 13.387 6.763 13.68 6.47Z" />
    </svg>
  );
}

export function ChevronsVerticalGlyph(props: NavIconProps) {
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
      <path d="M5.25 6.25L8 3.5L10.75 6.25" />
      <path d="M5.25 9.75L8 12.5L10.75 9.75" />
    </svg>
  );
}

export function MenuLinesGlyph(props: NavIconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true" focusable="false" {...props}>
      <rect x="3" y="5.5" width="14" height="1.75" rx="0.875" />
      <rect x="3" y="9.5" width="10.5" height="1.75" rx="0.875" opacity={0.75} />
      <rect x="3" y="13.5" width="14" height="1.75" rx="0.875" />
    </svg>
  );
}

export function CloseCrossGlyph(props: NavIconProps) {
  return (
    <svg
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      aria-hidden="true"
      focusable="false"
      {...props}
    >
      <path d="M4 4L12 12" />
      <path d="M12 4L4 12" />
    </svg>
  );
}

export function CopyGlyph(props: NavIconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true" focusable="false" {...props}>
      <rect x="7" y="7" width="10" height="10" rx="2.25" />
      <path
        opacity={0.42}
        d="M5.25 3H11.75C12.855 3 13.75 3.895 13.75 5V5.5H7.25C6.145 5.5 5.25 6.395 5.25 7.5V13.5H5.25C4.145 13.5 3.25 12.605 3.25 11.5V5C3.25 3.895 4.145 3 5.25 3Z"
      />
    </svg>
  );
}

export function CheckGlyph(props: NavIconProps) {
  return (
    <svg
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.9}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      {...props}
    >
      <path d="M3.5 8.5L6.5 11.5L12.5 4.75" />
    </svg>
  );
}

export function ChevronRightGlyph(props: NavIconProps) {
  return (
    <svg
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      {...props}
    >
      <path d="M6 3.75L10.25 8L6 12.25" />
    </svg>
  );
}

export function ChevronLeftGlyph(props: NavIconProps) {
  return (
    <svg
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      {...props}
    >
      <path d="M10 3.75L5.75 8L10 12.25" />
    </svg>
  );
}
