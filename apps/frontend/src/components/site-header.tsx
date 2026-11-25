import Link from 'next/link';
import { SITE_SECTIONS } from '@/lib/site-links';

interface SiteHeaderProps {
  showSignIn?: boolean;
  showNavLinks?: boolean;
}

export function SiteHeader({ showSignIn = true, showNavLinks = true }: SiteHeaderProps) {
  return (
    <header className="sticky top-0 z-30 bg-transparent">
      <div className="mx-auto flex h-[72px] max-w-6xl items-center justify-between gap-4 px-6">
        <div className="flex min-w-0 items-center gap-8">
          <Link
            href="/"
            className="shrink-0 text-sm font-semibold tracking-[-0.01em] text-white transition-opacity hover:opacity-85"
          >
            Discord Utils
          </Link>

          {showNavLinks ? (
            <nav aria-label="Primary" className="hidden items-center gap-6 sm:flex">
              {SITE_SECTIONS.map(({ href, label }) => (
                <a
                  key={href}
                  href={href}
                  className="text-sm font-medium text-white/55 transition-colors hover:text-white"
                >
                  {label}
                </a>
              ))}
            </nav>
          ) : null}
        </div>

        {showSignIn ? (
          <Link href="/login" className="du-btn du-btn-primary">
            Sign in
          </Link>
        ) : null}
      </div>
    </header>
  );
}
