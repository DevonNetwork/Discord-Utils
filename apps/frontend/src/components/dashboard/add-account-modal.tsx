'use client';

import { useCallback, useEffect, useId, useState } from 'react';
import { Lock, QrCode } from 'lucide-react';
import type { AddConnectedAccountResponse } from '@discord-utils/shared';
import { useT } from 'next-i18next/client';
import { DiscordCredentialsPanel } from '@/components/auth/discord-credentials-panel';
import { DiscordQrPanel } from '@/components/auth/discord-qr-panel';
import { CloseCrossGlyph } from '@/components/icons/nav-icons';
import { useDashboardAuth } from './dashboard-auth-context';

type AddAccountTab = 'credentials' | 'qr';

export function AddAccountModal() {
  const { addAccountModalOpen, closeAddAccountModal } = useDashboardAuth();

  if (!addAccountModalOpen) {
    return null;
  }

  return <AddAccountModalDialog onClose={closeAddAccountModal} />;
}

interface AddAccountModalDialogProps {
  onClose: () => void;
}

function AddAccountModalDialog({ onClose }: AddAccountModalDialogProps) {
  const { t } = useT(['dashboard', 'common']);
  const { applyConnectedAccountResult } = useDashboardAuth();
  const [activeTab, setActiveTab] = useState<AddAccountTab>('credentials');
  const [credentialsBusy, setCredentialsBusy] = useState(false);
  const [challengeExpanded, setChallengeExpanded] = useState(false);
  const [qrBusy, setQrBusy] = useState(false);
  const titleId = useId();
  const descriptionId = useId();
  const credentialsTabId = useId();
  const qrTabId = useId();
  const credentialsPanelId = useId();
  const qrPanelId = useId();

  const isLocked = credentialsBusy || qrBusy;
  const isExpanded = activeTab === 'credentials' && challengeExpanded;

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !isLocked) {
        onClose();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [onClose, isLocked]);

  const handleAccountConnected = useCallback(
    (result: AddConnectedAccountResponse) => {
      applyConnectedAccountResult(result);
      onClose();
    },
    [applyConnectedAccountResult, onClose],
  );

  const handleSwitchToCredentials = useCallback(() => {
    setActiveTab('credentials');
  }, []);

  const handleSwitchToQr = useCallback(() => {
    setChallengeExpanded(false);
    setActiveTab('qr');
  }, []);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      aria-describedby={descriptionId}
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
    >
      <button
        type="button"
        aria-label={t('addAccountModal.closeDialog')}
        disabled={isLocked}
        onClick={onClose}
        className="du-backdrop-in fixed inset-0 bg-black/75 backdrop-blur-[2px]"
      />

      <div
        className={`du-popover-in relative z-10 w-full overflow-hidden rounded-2xl bg-[#181920] shadow-[0_24px_64px_rgba(0,0,0,0.78)] transition-[max-width] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
          isExpanded ? 'max-w-[568px]' : 'max-w-[440px]'
        }`}
      >
        <button
          type="button"
          disabled={isLocked}
          onClick={onClose}
          aria-label={t('actions.closeModal', { ns: 'common' })}
          className="absolute top-4 end-4 flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-[#80848e] transition-colors hover:bg-white/[0.06] hover:text-[#dbdee1] active:scale-95 disabled:opacity-50"
        >
          <CloseCrossGlyph className="h-4 w-4" />
        </button>

        <div className="px-6 pt-6 pb-4 text-center">
          <h2
            id={titleId}
            className="text-[20px] font-semibold leading-tight tracking-[-0.02em] text-white"
          >
            {t('addAccountModal.title')}
          </h2>
          <p id={descriptionId} className="mt-1.5 text-[13.5px] leading-snug text-[#b5bac1]">
            {t('addAccountModal.description')}
          </p>
        </div>

        <div className="px-6 pb-5">
          <div
            role="tablist"
            aria-label={t('addAccountModal.methodLabel')}
            className="relative grid grid-cols-2 gap-1 rounded-xl bg-[#111218] p-1"
          >
            <span
              aria-hidden="true"
              className={`pointer-events-none absolute top-1 bottom-1 start-1 w-[calc(50%-6px)] rounded-lg bg-white/[0.09] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
                activeTab === 'qr'
                  ? 'translate-x-[calc(100%+4px)] rtl:-translate-x-[calc(100%+4px)]'
                  : 'translate-x-0'
              }`}
            />
            <button
              id={credentialsTabId}
              type="button"
              role="tab"
              aria-selected={activeTab === 'credentials'}
              aria-controls={credentialsPanelId}
              disabled={isLocked}
              onClick={handleSwitchToCredentials}
              className={`relative z-10 inline-flex h-9 cursor-pointer items-center justify-center gap-2 rounded-lg text-[13px] font-medium outline-none transition-colors focus-visible:outline-none disabled:opacity-50 ${
                activeTab === 'credentials' ? 'text-white' : 'text-[#80848e] hover:text-[#dbdee1]'
              }`}
            >
              <Lock className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t('addAccountModal.credentialsTab')}</span>
            </button>

            <button
              id={qrTabId}
              type="button"
              role="tab"
              aria-selected={activeTab === 'qr'}
              aria-controls={qrPanelId}
              disabled={isLocked}
              onClick={handleSwitchToQr}
              className={`relative z-10 inline-flex h-9 cursor-pointer items-center justify-center gap-2 rounded-lg text-[13px] font-medium outline-none transition-colors focus-visible:outline-none disabled:opacity-50 ${
                activeTab === 'qr' ? 'text-white' : 'text-[#80848e] hover:text-[#dbdee1]'
              }`}
            >
              <QrCode className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t('addAccountModal.scanQrTab')}</span>
            </button>
          </div>
        </div>

        {activeTab === 'credentials' ? (
          <div id={credentialsPanelId} role="tabpanel" aria-labelledby={credentialsTabId}>
            <DiscordCredentialsPanel
              onConnected={handleAccountConnected}
              onSwitchToQr={handleSwitchToQr}
              onCancel={onClose}
              onBusyChange={setCredentialsBusy}
              onChallengeExpandedChange={setChallengeExpanded}
            />
          </div>
        ) : (
          <div id={qrPanelId} role="tabpanel" aria-labelledby={qrTabId}>
            <DiscordQrPanel
              onConnected={handleAccountConnected}
              onSwitchToCredentials={handleSwitchToCredentials}
              onBusyChange={setQrBusy}
            />
            <div className="flex items-center justify-end bg-[#14151b] px-6 py-3.5">
              <button
                type="button"
                disabled={qrBusy}
                onClick={onClose}
                className="h-9 cursor-pointer rounded-lg px-4 text-[13.5px] font-medium text-[#dbdee1] transition-colors hover:bg-white/[0.06] hover:text-white active:scale-[0.98] disabled:opacity-50"
              >
                {t('actions.cancel', { ns: 'common' })}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
