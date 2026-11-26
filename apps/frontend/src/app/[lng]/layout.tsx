import type { Metadata, Viewport } from 'next';
import { Geist, Geist_Mono, IBM_Plex_Sans_Arabic } from 'next/font/google';
import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';
import {
  DEFAULT_LANGUAGE,
  getLanguageDirection,
  isSupportedLanguage,
  SUPPORTED_LANGUAGES,
} from '@discord-utils/shared';
import { I18nProvider } from 'next-i18next/client';
import { LanguageSync } from '@/components/i18n/language-sync';
import { I18N_NAMESPACES } from '@/i18n/config';
import { buildLanguageAlternates } from '@/i18n/paths';
import { generateI18nStaticParams, getResources, getT } from '@/i18n/server';
import '../globals.css';

const geistSans = Geist({
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-sans',
});

const geistMono = Geist_Mono({
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-mono',
});

const ibmPlexArabic = IBM_Plex_Sans_Arabic({
  subsets: ['arabic'],
  weight: ['400', '500', '600', '700'],
  display: 'swap',
  variable: '--font-arabic',
});

export async function generateStaticParams() {
  return generateI18nStaticParams();
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ lng: string }>;
}): Promise<Metadata> {
  const { lng } = await params;
  const language = isSupportedLanguage(lng) ? lng : DEFAULT_LANGUAGE;
  const { t } = await getT('common', { lng: language });

  return {
    title: {
      default: t('meta.defaultTitle'),
      template: t('meta.titleTemplate'),
    },
    description: t('meta.defaultDescription'),
    alternates: {
      languages: buildLanguageAlternates('/'),
    },
    robots: {
      index: true,
      follow: true,
    },
  };
}

export const viewport: Viewport = {
  themeColor: '#16171d',
  width: 'device-width',
  initialScale: 1,
};

interface RootLayoutProps {
  children: ReactNode;
  params: Promise<{ lng: string }>;
}

export default async function RootLayout({ children, params }: RootLayoutProps) {
  const { lng } = await params;
  if (!isSupportedLanguage(lng)) {
    notFound();
  }

  const namespaces = [...I18N_NAMESPACES];
  const { i18n } = await getT(namespaces, { lng });
  const resources = getResources(
    i18n,
    namespaces,
    lng === DEFAULT_LANGUAGE ? [DEFAULT_LANGUAGE] : [lng, DEFAULT_LANGUAGE],
  );
  const dir = getLanguageDirection(lng);

  return (
    <html
      lang={lng}
      dir={dir}
      className={`${geistSans.variable} ${geistMono.variable} ${ibmPlexArabic.variable}`}
    >
      <body>
        <I18nProvider
          language={lng}
          resources={resources}
          supportedLngs={[...SUPPORTED_LANGUAGES]}
          defaultNS="common"
          fallbackLng={DEFAULT_LANGUAGE}
        >
          <LanguageSync currentLanguage={lng} />
          {children}
        </I18nProvider>
      </body>
    </html>
  );
}
