import type { Metadata } from 'next';
import {
  AuthErrorCodeSchema,
  DEFAULT_LANGUAGE,
  isSupportedLanguage,
  type AuthErrorCode,
} from '@discord-utils/shared';
import { HeroStarfield } from '@/components/landing/hero-starfield';
import { DiscordLoginWorkbench } from '@/components/login/discord-login-workbench';
import { SiteHeader } from '@/components/site-header';
import { buildLanguageAlternates } from '@/i18n/paths';
import { getT } from '@/i18n/server';

interface LoginPageProps {
  params: Promise<{ lng: string }>;
  searchParams: Promise<{ error?: string | string[] }>;
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ lng: string }>;
}): Promise<Metadata> {
  const { lng } = await params;
  const language = isSupportedLanguage(lng) ? lng : DEFAULT_LANGUAGE;
  const { t } = await getT('login', { lng: language });

  return {
    title: t('meta.title'),
    description: t('meta.description'),
    alternates: {
      languages: buildLanguageAlternates('/login'),
    },
  };
}

export default async function LoginPage({ params, searchParams }: LoginPageProps) {
  const [{ lng }, resolvedSearchParams] = await Promise.all([params, searchParams]);
  const language = isSupportedLanguage(lng) ? lng : DEFAULT_LANGUAGE;
  const rawError = Array.isArray(resolvedSearchParams.error)
    ? resolvedSearchParams.error[0]
    : resolvedSearchParams.error;
  const parsedError = rawError ? AuthErrorCodeSchema.safeParse(rawError) : null;
  const initialError: AuthErrorCode | null = parsedError?.success ? parsedError.data : null;

  return (
    <div className="flex min-h-dvh flex-col overflow-x-clip bg-black text-white">
      <SiteHeader showSignIn={false} showNavLinks={false} language={language} />
      <main className="relative flex flex-1 flex-col">
        <HeroStarfield className="pointer-events-none absolute inset-0 h-full w-full" />
        <div className="relative flex flex-1 items-center justify-center px-4 py-12 sm:pb-24">
          <DiscordLoginWorkbench initialError={initialError} />
        </div>
      </main>
    </div>
  );
}
