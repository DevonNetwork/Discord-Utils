import { NextResponse, type NextRequest } from 'next/server';
import { DEFAULT_LANGUAGE, parseAppLanguage } from '@discord-utils/shared';
import { createProxy } from 'next-i18next/proxy';
import { i18nConfig, LANGUAGE_COOKIE_NAME } from './i18n/config';
import { extractLocaleFromPath } from './i18n/paths';

const baseProxy = createProxy(i18nConfig);
const STATIC_FILE_RE =
  /\.(ico|png|jpg|jpeg|svg|gif|webp|avif|webmanifest|css|js|map|woff2?|ttf|eot|xml|txt|webm|mp4)$/i;

export function proxy(req: NextRequest): NextResponse {
  const { pathname } = req.nextUrl;

  if (pathname === '/robots.txt' || pathname === '/sitemap.xml' || STATIC_FILE_RE.test(pathname)) {
    return NextResponse.next();
  }

  for (const ignored of i18nConfig.ignoredPaths ?? []) {
    if (pathname === ignored || pathname.startsWith(`${ignored}/`)) {
      return NextResponse.next();
    }
  }

  const localeInPath = extractLocaleFromPath(pathname);

  if (!localeInPath) {
    const savedLanguage = parseAppLanguage(req.cookies.get(LANGUAGE_COOKIE_NAME)?.value);
    if (savedLanguage && savedLanguage !== DEFAULT_LANGUAGE) {
      const redirectUrl = req.nextUrl.clone();
      redirectUrl.pathname =
        pathname === '/' ? `/${savedLanguage}` : `/${savedLanguage}${pathname}`;
      return NextResponse.redirect(redirectUrl);
    }
  }

  return baseProxy(req);
}

export const config = {
  matcher: [
    '/((?!api|_next/static|_next/image|avatars|badges|fonts|favicon\\.ico|robots\\.txt|sitemap\\.xml).*)',
  ],
};
