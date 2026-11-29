import type { ReactNode } from 'react';

export function Tooltip({
  content,
  side = 'bottom',
  align = 'center',
  children,
}: {
  content: ReactNode;
  side?: 'top' | 'bottom';
  align?: 'center' | 'end';
  children: ReactNode;
}) {
  const below = side === 'bottom';
  const centered = align === 'center';
  return (
    <span className="group/tip relative inline-flex">
      {children}
      <span
        role="tooltip"
        className={`du-tooltip pointer-events-none absolute z-40 hidden w-max max-w-[17rem] rounded-lg bg-[#111214] px-3 py-2 text-start text-[12.5px] font-medium leading-snug text-[#dbdee1] shadow-[0_8px_16px_rgba(0,0,0,0.35)] group-focus-within/tip:block group-hover/tip:block ${
          below ? 'top-full mt-2' : 'bottom-full mb-2'
        } ${centered ? 'left-1/2 -translate-x-1/2' : 'end-0'}`}
      >
        {content}
        <span
          aria-hidden="true"
          className={`absolute border-x-[6px] border-x-transparent ${
            centered ? 'left-1/2 -translate-x-1/2' : 'end-2.5'
          } ${
            below
              ? 'bottom-full border-b-[6px] border-b-[#111214]'
              : 'top-full border-t-[6px] border-t-[#111214]'
          }`}
        />
      </span>
    </span>
  );
}
