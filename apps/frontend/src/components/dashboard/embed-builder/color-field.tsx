'use client';

import { CloseCircle } from 'iconsax-reactjs';
import { useT } from 'next-i18next/client';

interface ColorFieldProps {
  label: string;
  value: string | null;
  onChange: (value: string | null) => void;
}

export function ColorField({ label, value, onChange }: ColorFieldProps) {
  const { t } = useT('builders');
  const swatch = value && /^#[0-9a-f]{6}$/i.test(value) ? value : '#5865f2';

  return (
    <div className="flex items-center gap-1.5">
      <label className="relative size-7 shrink-0 cursor-pointer overflow-hidden rounded-md">
        <span className="sr-only">{label}</span>
        <span
          aria-hidden="true"
          className="absolute inset-0"
          style={{
            backgroundColor: value ?? 'transparent',
            backgroundImage: value
              ? undefined
              : 'linear-gradient(45deg, #333 25%, transparent 25%), linear-gradient(-45deg, #333 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #333 75%), linear-gradient(-45deg, transparent 75%, #333 75%)',
            backgroundSize: value ? undefined : '8px 8px',
            backgroundPosition: value ? undefined : '0 0, 0 4px, 4px -4px, -4px 0',
            border: value ? undefined : '1px solid rgba(255,255,255,0.15)',
          }}
        />
        <input
          type="color"
          value={swatch}
          onChange={(event) => onChange(event.target.value.toUpperCase())}
          className="absolute inset-0 size-full cursor-pointer opacity-0"
        />
      </label>
      {value ? (
        <button
          type="button"
          aria-label={t('fields.removeLabel', { label: label.toLowerCase() })}
          onClick={() => onChange(null)}
          className="flex size-7 items-center justify-center rounded-md text-white/45 transition-colors hover:bg-white/[0.06] hover:text-[#f27474]"
        >
          <CloseCircle size={16} variant="Bulk" aria-hidden="true" />
        </button>
      ) : null}
    </div>
  );
}
