'use client';

import { useEffect, useId, useState, type FormEvent } from 'react';
import { AddConnectedAccountRequestSchema } from '@discord-utils/shared';
import { AddAccountGlyph, CloseCrossGlyph } from '@/components/icons/nav-icons';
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
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
    >
      <button
        type="button"
        aria-label="Close add account dialog"
        disabled={submitting}
        onClick={onClose}
        className="du-backdrop-in fixed inset-0 bg-black/75 backdrop-blur-[3px]"
      />

      <div className="du-popover-in relative z-10 w-full max-w-[460px] overflow-hidden rounded-[14px] border border-white/[0.1] bg-[#14151c] shadow-[0_24px_64px_rgba(0,0,0,0.75)]">
        <div className="flex items-start justify-between gap-4 border-b border-white/[0.07] px-5 py-4">
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-[#5865f2]/18 text-[#949cf7] ring-1 ring-inset ring-[#5865f2]/35">
              <AddAccountGlyph className="h-[18px] w-[18px]" />
            </span>
            <div>
              <h2
                id={titleId}
                className="text-[16px] font-semibold leading-tight tracking-[-0.015em] text-white"
              >
                Add Discord account
              </h2>
              <p className="mt-0.5 text-[12.5px] text-[#949ba4]">
                Paste an account token to load live Quests from Discord.
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            aria-label="Close modal"
            className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg text-[#867e8e] transition-colors hover:bg-white/[0.06] hover:text-white active:scale-95 disabled:opacity-50"
          >
            <CloseCrossGlyph className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={(event) => void handleSubmit(event)} className="space-y-4 px-5 py-5">
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor={inputId} className="text-[13px] font-medium text-[#e4e6eb]">
                Discord account token
              </label>
              <button
                type="button"
                onClick={() => setShowToken((current) => !current)}
                className="cursor-pointer font-mono text-[11px] text-[#949cf7] transition-colors hover:text-white"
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
              placeholder="Paste your Discord token here"
              className="w-full rounded-[9px] border border-white/[0.12] bg-[#0e0f14] px-3.5 py-2.5 font-mono text-[13px] text-white placeholder-[#666977] outline-none transition-colors focus:border-[#5865f2] disabled:opacity-60"
            />

            {error ? (
              <p
                role="alert"
                className="rounded-[8px] border border-rose-500/25 bg-rose-500/10 px-3 py-2 text-[12px] leading-snug text-rose-200"
              >
                {error}
              </p>
            ) : null}
          </div>

          <div className="rounded-[10px] border border-white/[0.07] bg-[#1a1b24] px-3.5 py-3 text-[12px] leading-relaxed text-[#949ba4]">
            Your token is verified directly against Discord, encrypted at rest with{' '}
            <span className="font-mono text-[#d4d7e0]">AES-256-GCM</span> on the backend, and never
            logged, returned in API responses, or stored in browser storage.
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-1">
            <button
              type="button"
              disabled={submitting}
              onClick={onClose}
              className="h-9 cursor-pointer rounded-[8px] border border-white/[0.08] bg-[#24262d] px-4 text-[13px] font-medium text-[#f2f3f5] transition-colors hover:bg-[#2f323b] active:scale-[0.98] disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || tokenInput.trim().length === 0}
              className="h-9 cursor-pointer rounded-[8px] bg-[#5865f2] px-4 text-[13px] font-medium text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.14)] transition-[background-color,transform] duration-150 hover:bg-[#4752c4] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-55"
            >
              {submitting ? 'Verifying token...' : 'Connect account'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
