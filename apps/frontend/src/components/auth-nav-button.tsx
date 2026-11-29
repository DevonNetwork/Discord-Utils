'use client';

import { useT } from 'next-i18next/client';
import { AuthLink } from '@/components/auth-link';

export function AuthNavButton() {
  const { t } = useT('common');
  return (
    <AuthLink
      className="du-btn du-btn-primary"
      signedOut={t('nav.signIn')}
      signedIn={t('nav.dashboard')}
    />
  );
}
