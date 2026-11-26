import type { ComponentType, SVGProps } from 'react';
import type { AppLanguage } from '@discord-utils/shared';

type FlagProps = SVGProps<SVGSVGElement>;

const US_STRIPE_HEIGHT = 20 / 13;
const US_CANTON_HEIGHT = US_STRIPE_HEIGHT * 7;
const US_STAR_ROWS = [0, 1, 2, 3, 4];
const US_STAR_COLUMNS = [0, 1, 2, 3, 4, 5];

export function FlagUnitedStates(props: FlagProps) {
  return (
    <svg viewBox="0 0 30 20" aria-hidden="true" {...props}>
      <rect width="30" height="20" fill="#b22234" />
      {[1, 3, 5, 7, 9, 11].map((stripe) => (
        <rect
          key={stripe}
          y={stripe * US_STRIPE_HEIGHT}
          width="30"
          height={US_STRIPE_HEIGHT}
          fill="#ffffff"
        />
      ))}
      <rect width="12" height={US_CANTON_HEIGHT} fill="#3c3b6e" />
      {US_STAR_ROWS.flatMap((row) =>
        US_STAR_COLUMNS.slice(0, row % 2 === 0 ? 6 : 5).map((column) => (
          <circle
            key={`${row}-${column}`}
            cx={1.1 + column * 1.96 + (row % 2) * 0.98}
            cy={1.1 + row * 2.05}
            r="0.42"
            fill="#ffffff"
          />
        )),
      )}
    </svg>
  );
}

export function FlagIraq(props: FlagProps) {
  return (
    <svg viewBox="0 0 30 20" aria-hidden="true" {...props}>
      <rect width="30" height="20" fill="#ffffff" />
      <rect width="30" height="6.67" fill="#ce1126" />
      <rect y="13.33" width="30" height="6.67" fill="#000000" />
      <text
        x="15"
        y="11.9"
        textAnchor="middle"
        fontSize="5.2"
        fontWeight="700"
        fill="#007a3d"
        fontFamily="'Noto Kufi Arabic', 'Geeza Pro', 'Arial', sans-serif"
      >
        الله أكبر
      </text>
    </svg>
  );
}

export const LANGUAGE_FLAGS: Readonly<Record<AppLanguage, ComponentType<FlagProps>>> = {
  en: FlagUnitedStates,
  ar: FlagIraq,
};
