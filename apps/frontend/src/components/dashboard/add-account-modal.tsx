'use client';

import { useCallback, useEffect, useId, useState, type FormEvent } from 'react';
import { KeyRound, QrCode } from 'lucide-react';
import {
  AddConnectedAccountRequestSchema,
  type AddConnectedAccountResponse,
} from '@discord-utils/shared';
import { useT } from 'next-i18next/client';
import { DiscordQrPanel } from '@/components/auth/discord-qr-panel';
import { CloseCrossGlyph } from '@/components/icons/nav-icons';
import { ApiClientError } from '@/lib/api-client';
import { DiscordLocalError } from '@/lib/discord-local-client';
import { useExecutionMode } from '@/lib/execution-mode-storage';
import { useDashboardAuth } from './dashboard-auth-context';

type AddAccountTab = 'token' | 'qr';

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
  const { addAccountByToken, applyConnectedAccountResult } = useDashboardAuth();
  const executionMode = useExecutionMode();
  const [activeTab, setActiveTab] = useState<AddAccountTab>('token');
  const [tokenInput, setTokenInput] = useState('');
  const [showToken, setShowToken] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [qrBusy, setQrBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputId = useId();
  const titleId = useId();
  const descriptionId = useId();
  const tokenTabId = useId();
  const qrTabId = useId();
  const tokenPanelId = useId();
  const qrPanelId = useId();

  const isLocked = submitting || qrBusy;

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

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setError(null);

    const parsed = AddConnectedAccountRequestSchema.safeParse({ token: tokenInput });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? t('addAccountModal.invalidToken'));
      return;
    }

    setSubmitting(true);
    try {
      await addAccountByToken(parsed.data.token);
      setTokenInput('');
      onClose();
    } catch (caught: unknown) {
      if (caught instanceof DiscordLocalError || caught instanceof ApiClientError) {
        setError(caught.message);
      } else {
        setError(t('addAccountModal.verifyBrowserError'));
      }
    } finally {
      setSubmitting(false);
    }
  }

  const handleQrConnected = useCallback(
    (result: AddConnectedAccountResponse) => {
      applyConnectedAccountResult(result);
      onClose();
    },
    [applyConnectedAccountResult, onClose],
  );

  const handleSwitchToToken = useCallback(() => {
    setActiveTab('token');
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

      <div className="du-popover-in relative z-10 w-full max-w-[440px] overflow-hidden rounded-2xl bg-[#181920] shadow-[0_24px_64px_rgba(0,0,0,0.78)]">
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
              id={tokenTabId}
              type="button"
              role="tab"
              aria-selected={activeTab === 'token'}
              aria-controls={tokenPanelId}
              disabled={isLocked}
              onClick={() => {
                setActiveTab('token');
              }}
              className={`relative z-10 inline-flex h-9 cursor-pointer items-center justify-center gap-2 rounded-lg text-[13px] font-medium outline-none transition-colors focus-visible:outline-none disabled:opacity-50 ${
                activeTab === 'token' ? 'text-white' : 'text-[#80848e] hover:text-[#dbdee1]'
              }`}
            >
              <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t('addAccountModal.pasteTokenTab')}</span>
            </button>

            <button
              id={qrTabId}
              type="button"
              role="tab"
              aria-selected={activeTab === 'qr'}
              aria-controls={qrPanelId}
              disabled={isLocked}
              onClick={() => {
                setError(null);
                setActiveTab('qr');
              }}
              className={`relative z-10 inline-flex h-9 cursor-pointer items-center justify-center gap-2 rounded-lg text-[13px] font-medium outline-none transition-colors focus-visible:outline-none disabled:opacity-50 ${
                activeTab === 'qr' ? 'text-white' : 'text-[#80848e] hover:text-[#dbdee1]'
              }`}
            >
              <QrCode className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t('addAccountModal.scanQrTab')}</span>
            </button>
          </div>
        </div>

        {activeTab === 'token' ? (
          <form
            id={tokenPanelId}
            role="tabpanel"
            aria-labelledby={tokenTabId}
            onSubmit={(event) => void handleSubmit(event)}
          >
            <div className="space-y-4 px-6 pb-5">
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor={inputId}
                    className="text-[11.5px] font-semibold uppercase tracking-[0.04em] text-[#b5bac1]"
                  >
                    {t('addAccountModal.tokenLabel')} <span className="text-[#f23f43]">*</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowToken((current) => !current)}
                    className="cursor-pointer text-[12px] font-medium text-[#949cf7] transition-colors hover:text-white hover:underline"
                  >
                    {showToken ? t('addAccountModal.hide') : t('addAccountModal.show')}
                  </button>
                </div>

                <input
                  id={inputId}
                  dir="ltr"
                  type={showToken ? 'text' : 'password'}
                  value={tokenInput}
                  onChange={(event) => {
                    setTokenInput(event.target.value);
                    if (error) {
                      setError(null);
                    }
                  }}
                  autoFocus
                  autoComplete="off"
                  spellCheck={false}
                  disabled={submitting}
                  placeholder={t('addAccountModal.tokenPlaceholder')}
                  className={`h-11 w-full rounded-lg px-3.5 text-[14px] text-[#f2f3f5] placeholder-[#6d717c] outline-none transition-colors focus-visible:outline-none disabled:opacity-60 ${
                    showToken ? 'font-mono text-[13px]' : ''
                  } ${
                    error
                      ? 'bg-[#f23f43]/10 focus:bg-[#f23f43]/15'
                      : 'bg-[#111218] focus:bg-[#1b1c23]'
                  }`}
                />

                {error ? (
                  <p role="alert" className="text-[12.5px] leading-snug text-[#fa777c]">
                    {error}
                  </p>
                ) : null}
              </div>

              <p className="text-[12px] leading-relaxed text-[#80848e]">
                {executionMode === 'local'
                  ? t('addAccountModal.localModeNote')
                  : t('addAccountModal.serverModeNote')}
              </p>
            </div>

            <div className="flex items-center justify-end gap-2.5 bg-[#14151b] px-6 py-3.5">
              <button
                type="button"
                disabled={submitting}
                onClick={onClose}
                className="h-9 cursor-pointer rounded-lg px-4 text-[13.5px] font-medium text-[#dbdee1] transition-colors hover:bg-white/[0.06] hover:text-white active:scale-[0.98] disabled:opacity-50"
              >
                {t('actions.cancel', { ns: 'common' })}
              </button>
              <button
                type="submit"
                disabled={submitting || tokenInput.trim().length === 0}
                className="du-btn du-btn-primary px-4 text-[13.5px]"
              >
                {submitting ? t('addAccountModal.verifying') : t('addAccountModal.submit')}
              </button>
            </div>
          </form>
        ) : (
          <div id={qrPanelId} role="tabpanel" aria-labelledby={qrTabId}>
            <DiscordQrPanel
              onConnected={handleQrConnected}
              onSwitchToToken={handleSwitchToToken}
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
