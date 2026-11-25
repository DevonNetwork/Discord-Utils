import Link from 'next/link';
import type { DashboardNavItem } from './navigation';

interface PlannedToolViewProps {
  tool: DashboardNavItem;
}

export function PlannedToolView({ tool }: PlannedToolViewProps) {
  const Icon = tool.icon;

  return (
    <div className="space-y-6">
      <header className="space-y-1.5">
        <h1 className="text-2xl font-medium tracking-[-0.03em] text-white sm:text-3xl">
          {tool.label}
        </h1>
        <p className="max-w-2xl text-sm text-[#867e8e]">{tool.summary}</p>
      </header>

      <section className="rounded-xl bg-[#121318] p-6 sm:p-8">
        <div className="max-w-lg space-y-5">
          <span className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-[#1a1b22] text-[#cbb8ff]">
            <Icon className="h-5 w-5" />
          </span>

          <div className="space-y-2">
            <h2 className="text-lg font-medium text-white">Queued for this workspace</h2>
            <p className="text-sm leading-relaxed text-[#867e8e]">
              {tool.label} is reserved in your sidebar navigation and will use official Discord
              formats and validation rules. In the meantime, you can use the live utilities below.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            <Link
              href="/dashboard/snowflake"
              className="rounded-lg bg-[#1c1d26] px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-[#23242f]"
            >
              Open Snowflake ID
            </Link>
            <Link
              href="/dashboard/timestamps"
              className="rounded-lg px-3.5 py-2 text-xs font-medium text-[#c8c3d4] transition-colors hover:text-white"
            >
              Open Timestamps
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
