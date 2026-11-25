import type { Metadata } from 'next';
import { AuthErrorCodeSchema, type AuthErrorCode } from '@discord-utils/shared';
import { DiscordLoginWorkbench } from '@/components/login/discord-login-workbench';

export const metadata: Metadata = {
  title: 'Sign in with Discord',
  description: 'Sign in to Discord-Utils with your Discord account.',
};

interface LoginPageProps {
  searchParams: Promise<{ error?: string | string[] }>;
}

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const params = await searchParams;
  const rawError = Array.isArray(params.error) ? params.error[0] : params.error;
  const parsedError = rawError ? AuthErrorCodeSchema.safeParse(rawError) : null;
  const initialError: AuthErrorCode | null = parsedError?.success ? parsedError.data : null;

  return (
    <div className="flex min-h-dvh flex-col bg-[#16171d] text-white">
      <main className="flex flex-1 flex-col">
        <DiscordLoginWorkbench initialError={initialError} />
      </main>
    </div>
  );
}
