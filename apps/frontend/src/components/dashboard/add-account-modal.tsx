'use client';

import { useEffect, useId, useState, type FormEvent } from 'react';
import { AddConnectedAccountRequestSchema } from '@discord-utils/shared';
import { CloseCrossGlyph } from '@/components/icons/nav-icons';
import { ApiClientError } from '@/lib/api-client';
import { useDashboardAuth } from './dashboard-auth-context';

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
  const { addAccountByToken } = useDashboardAuth();
  const [tokenInput, setTokenInput] = useState('');
  const [showToken, setShowToken] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputId = useId();
  const titleId = useId();
  const descriptionId = useId();

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !submitting) {
        onClose();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [onClose, submitting]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setError(null);

    const parsed = AddConnectedAccountRequestSchema.safeParse({ token: tokenInput });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Enter a valid Discord account token.');
      return;
    }

    setSubmitting(true);
    try {
      await addAccountByToken(parsed.data.token);
      setTokenInput('');
      onClose();
    } catch (caught: unknown) {
      if (caught instanceof ApiClientError) {
        setError(caught.message);
      } else {
        setError('Could not connect to the backend to verify your token. Try again.');
      }
    } finally {
      setSubmitting(false);
    }
  }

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
        aria-label="Close add account dialog"
        disabled={submitting}
        onClick={onClose}
        className="du-backdrop-in fixed inset-0 bg-black/75 backdrop-blur-[2px]"
      />

      <div className="du-popover-in relative z-10 w-full max-w-[440px] overflow-hidden rounded-2xl border border-white/[0.08] bg-[#181920] shadow-[0_24px_64px_rgba(0,0,0,0.78)]">
        <button
          type="button"
          disabled={submitting}
          onClick={onClose}
          aria-label="Close modal"
          className="absolute top-4 right-4 flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-[#80848e] transition-colors hover:bg-white/[0.06] hover:text-[#dbdee1] active:scale-95 disabled:opacity-50"
        >
          <CloseCrossGlyph className="h-4 w-4" />
        </button>

        <div className="px-6 pt-6 pb-4 text-center">
          <h2
            id={titleId}
            className="text-[20px] font-semibold leading-tight tracking-[-0.02em] text-white"
          >
            Add an Account
          </h2>
          <p id={descriptionId} className="mt-1.5 text-[13.5px] leading-snug text-[#b5bac1]">
            Connect a Discord account token to switch accounts and load live Quests.
          </p>
        </div>

        <form onSubmit={(event) => void handleSubmit(event)}>
          <div className="space-y-4 px-6 pb-5">
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor={inputId}
                  className="text-[11.5px] font-semibold uppercase tracking-[0.04em] text-[#b5bac1]"
                >
                  Account Token <span className="text-[#f23f43]">*</span>
                </label>
                <button
                  type="button"
                  onClick={() => setShowToken((current) => !current)}
                  className="cursor-pointer text-[12px] font-medium text-[#949cf7] transition-colors hover:text-white hover:underline"
                >
                  {showToken ? 'Hide' : 'Show'}
                </button>
              </div>

              <input
                id={inputId}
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
                placeholder="Paste your Discord token"
                className={`w-full rounded-lg border bg-[#111218] px-3.5 py-2.5 text-[14px] text-[#f2f3f5] placeholder-[#6d717c] outline-none transition-colors disabled:opacity-60 ${
                  showToken ? 'font-mono text-[13px]' : ''
                } ${
                  error
                    ? 'border-[#f23f43]/70 focus:border-[#f23f43]'
                    : 'border-white/[0.08] focus:border-[#5865f2]'
                }`}
              />

              {error ? (
                <p role="alert" className="text-[12.5px] leading-snug text-[#fa777c]">
                  {error}
                </p>
              ) : null}
            </div>

            <p className="text-[12px] leading-relaxed text-[#80848e]">
              Tokens are verified directly with Discord, encrypted at rest on the backend, and never
              logged or stored in your browser.
            </p>
          </div>

          <div className="flex items-center justify-end gap-2.5 border-t border-white/[0.06] bg-[#14151b] px-6 py-3.5">
            <button
              type="button"
              disabled={submitting}
              onClick={onClose}
              className="h-9 cursor-pointer rounded-lg px-4 text-[13.5px] font-medium text-[#dbdee1] transition-colors hover:bg-white/[0.06] hover:text-white active:scale-[0.98] disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || tokenInput.trim().length === 0}
              className="h-9 cursor-pointer rounded-lg bg-[#5865f2] px-4 text-[13.5px] font-medium text-white transition-colors duration-150 hover:bg-[#4752c4] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {submitting ? 'Verifying...' : 'Add Account'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
