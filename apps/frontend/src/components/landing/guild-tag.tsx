import Image from 'next/image';

export function GuildTag({ tag, badgeUrl }: { tag: string; badgeUrl: string | null }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-[4px] bg-white/[0.08] px-1.5 py-px text-[11px] font-semibold text-[#f2f3f5]">
      {badgeUrl ? (
        <Image src={badgeUrl} alt="" width={12} height={12} unoptimized className="size-3" />
      ) : null}
      {tag}
    </span>
  );
}
