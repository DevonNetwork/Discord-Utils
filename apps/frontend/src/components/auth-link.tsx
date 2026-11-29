'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { LocalizedLink } from '@/components/i18n/localized-link';
import { fetchCurrentUser } from '@/lib/api-client';

let sessionCheck: Promise<boolean> | null = null;

function checkSignedIn(): Promise<boolean> {
  sessionCheck ??= fetchCurrentUser()
    .then((me) => Boolean(me))
    .catch(() => false);
  return sessionCheck;
}

export function useSignedIn(): boolean {
  const [signedIn, setSignedIn] = useState(false);
  useEffect(() => {
    let active = true;
    void checkSignedIn().then((value) => {
      if (active) setSignedIn(value);
    });
    return () => {
      active = false;
    };
  }, []);
  return signedIn;
}

export function AuthLink({
  className,
  signedOut,
  signedIn,
  signedOutHref = '/login',
  signedInHref = '/dashboard',
}: {
  className: string;
  signedOut: ReactNode;
  signedIn: ReactNode;
  signedOutHref?: string;
  signedInHref?: string;
}) {
  const isSignedIn = useSignedIn();
  return (
    <LocalizedLink href={isSignedIn ? signedInHref : signedOutHref} className={className}>
      {isSignedIn ? signedIn : signedOut}
    </LocalizedLink>
  );
}
