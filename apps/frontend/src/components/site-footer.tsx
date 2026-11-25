import Link from 'next/link';
import { DiscordMark } from '@/components/icons/ui-icons';
import { SITE_SECTIONS, SUPPORT_SERVER_LABEL, SUPPORT_SERVER_URL } from '@/lib/site-links';

const LINK_CLASS = 'text-sm text-white/50 transition-colors hover:text-white';

export function SiteFooter() {
  const year = new Date().getFullYear();

  return (
    <footer className="mx-auto max-w-6xl px-6 pt-8 pb-12">
      <div className="flex flex-col gap-10 sm:flex-row sm:justify-between">
        <div className="max-w-xs">
          <Link href="/" className="text-sm font-semibold tracking-[-0.01em] text-white">
            Discord Utils
          </Link>
          <p className="mt-3 text-sm leading-relaxed text-white/45">
            Quests, fixes and builder tools for Discord, in one place.
          </p>
        </div>

        <div className="flex gap-16">
          <nav aria-label="Footer">
            <p className="text-xs font-medium text-white/35">Product</p>
            <ul className="mt-3 space-y-2">
              {SITE_SECTIONS.map(({ href, label }) => (
                <li key={href}>
                  <a href={`/${href}`} className={LINK_CLASS}>
                    {label}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
          <div>
            <p className="text-xs font-medium text-white/35">Support</p>
            <ul className="mt-3 space-y-2">
              <li>
                <a
                  href={SUPPORT_SERVER_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`${LINK_CLASS} inline-flex items-center gap-2`}
                >
                  <DiscordMark className="h-3 w-4" />
                  {SUPPORT_SERVER_LABEL}
                </a>
              </li>
              <li>
                <Link href="/dashboard" className={LINK_CLASS}>
                  Dashboard
                </Link>
              </li>
            </ul>
          </div>
        </div>
      </div>

      <div className="mt-12 flex flex-col gap-2 pt-6 text-xs text-white/35 shadow-[0_-1px_0_rgba(255,255,255,0.06)] sm:flex-row sm:justify-between">
        <p>© {year} Discord Utils. For personal and educational use.</p>
        <p>Not affiliated with or endorsed by Discord Inc.</p>
      </div>
    </footer>
  );
}
