'use client';

import { useEffect, useRef, useState } from 'react';
import { LoaderCircle, TriangleAlert } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import type { AuthErrorCode } from '@discord-utils/shared';
import { useT } from 'next-i18next/client';
import { useAppLanguage } from '@/components/i18n/localized-link';
import { DiscordMark } from '@/components/icons/ui-icons';
import { localizePath } from '@/i18n/paths';
import { fetchCurrentUser, getDiscordLoginUrl } from '@/lib/api-client';
import { DiscordFlood, type FloodOrigin } from './discord-flood';

const LINK_MS = 550;
const FLOOD_MS = 700;

interface DiscordLoginWorkbenchProps {
  initialError?: AuthErrorCode | null;
}

export function DiscordLoginWorkbench({ initialError = null }: DiscordLoginWorkbenchProps) {
  const { t } = useT('login');
  const language = useAppLanguage();
  const router = useRouter();
  const reduceMotion = useReducedMotion();
  const discordTileRef = useRef<HTMLSpanElement>(null);
  const timersRef = useRef<number[]>([]);
  const [redirecting, setRedirecting] = useState(false);
  const [flood, setFlood] = useState<FloodOrigin | null>(null);
  const [errorCode, setErrorCode] = useState<AuthErrorCode | null>(initialError);

  useEffect(() => {
    const controller = new AbortController();

    void fetchCurrentUser(controller.signal)
      .then((session) => {
        if (session) {
          const targetLanguage = session.user.preferredLanguage ?? language;
          router.replace(localizePath('/dashboard', targetLanguage));
        }
      })
      .catch(() => {
        // Backend may be offline or request aborted; stay on the sign-in screen.
      });

    return () => {
      controller.abort();
    };
  }, [language, router]);

  useEffect(() => {
    const handlePageShow = (event: PageTransitionEvent) => {
      if (!event.persisted) return;
      setRedirecting(false);
      setFlood(null);
    };
    window.addEventListener('pageshow', handlePageShow);
    return () => {
      window.removeEventListener('pageshow', handlePageShow);
      timersRef.current.forEach((timer) => window.clearTimeout(timer));
    };
  }, []);

  const handleSignIn = () => {
    setErrorCode(null);
    setRedirecting(true);
    const goToDiscord = () => window.location.assign(getDiscordLoginUrl());
    if (reduceMotion) {
      goToDiscord();
      return;
    }
    timersRef.current = [
      window.setTimeout(() => {
        const tile = discordTileRef.current?.getBoundingClientRect();
        if (!tile) return;
        setFlood({
          x: tile.left + tile.width / 2,
          y: tile.top + tile.height / 2,
          width: document.documentElement.clientWidth,
          height: window.innerHeight,
        });
      }, LINK_MS),
      window.setTimeout(goToDiscord, LINK_MS + FLOOD_MS + 100),
    ];
  };

  return (
    <>
      <section
        aria-labelledby="login-heading"
        className="du-fade-in w-full max-w-[27rem] rounded-2xl bg-[#121318] p-6 text-center sm:p-9"
      >
        <div aria-hidden="true" className="flex items-center justify-center gap-4">
          <span className="flex size-16 items-center justify-center rounded-[18px] bg-[#1d1e26]">
            <Image src="/discord-utils-icon.png" alt="" width={44} height={44} priority />
          </span>
          <span className="flex gap-1.5">
            {[0, 1, 2].map((dot) => (
              <motion.span
                key={dot}
                className="size-1.5 rounded-full"
                initial={false}
                animate={
                  redirecting
                    ? { backgroundColor: '#949cf7', scale: [1, 1.9, 1] }
                    : { backgroundColor: '#4e5058', scale: 1 }
                }
                transition={{ duration: 0.28, delay: redirecting ? dot * 0.11 : 0 }}
              />
            ))}
          </span>
          <motion.span
            ref={discordTileRef}
            className="flex size-16 items-center justify-center rounded-[18px] bg-[#5865f2]"
            initial={false}
            animate={{ scale: redirecting ? [1, 1.14, 1] : 1 }}
            transition={{ duration: 0.3, delay: redirecting ? 0.28 : 0 }}
          >
            <DiscordMark className="size-9 text-white" />
          </motion.span>
        </div>

        <h1
          id="login-heading"
          className="mt-7 text-[26px] font-semibold leading-tight tracking-[-0.03em] text-[#f2f3f5] rtl:tracking-normal"
          style={{ textWrap: 'balance' }}
        >
          {t('heading')}
        </h1>
        <p
          className="mx-auto mt-2.5 max-w-[21rem] text-[14.5px] leading-relaxed text-[#b5bac1]"
          style={{ textWrap: 'pretty' }}
        >
          {t('subtitle')}
        </p>

        {errorCode ? (
          <div
            role="alert"
            className="mt-6 flex items-start gap-3 rounded-lg bg-[#f23f43]/[0.12] px-4 py-3 text-start text-[13.5px] leading-relaxed text-[#ffc9ca]"
          >
            <TriangleAlert
              size={16}
              aria-hidden="true"
              className="mt-[3px] shrink-0 text-[#f27474]"
            />
            <span className="min-w-0 break-words">{t(`errors.${errorCode}`)}</span>
          </div>
        ) : null}

        <button
          type="button"
          onClick={handleSignIn}
          disabled={redirecting}
          className="du-btn du-btn-primary du-btn-lg mt-7 w-full"
        >
          {redirecting ? (
            <LoaderCircle
              size={16}
              aria-hidden="true"
              className="animate-spin motion-reduce:animate-none"
            />
          ) : (
            <DiscordMark className="size-4" />
          )}
          <span aria-live="polite">{redirecting ? t('cta.redirecting') : t('cta.continue')}</span>
        </button>
        <p className="mt-5 text-[12.5px] leading-relaxed text-[#949ba4]">{t('footnote')}</p>
      </section>
      {flood ? (
        <DiscordFlood origin={flood} duration={FLOOD_MS / 1000} label={t('cta.redirecting')} />
      ) : null}
    </>
  );
}
