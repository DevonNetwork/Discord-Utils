import type { Metadata } from 'next';
import { PermissionsDemo } from '@/components/landing/builders/permissions-demo';

export const metadata: Metadata = {
  title: 'Permissions',
  description:
    'Calculate and inspect Discord role and bot permission bitfields with clear flag explanations.',
};

export default function PermissionsPage() {
  return (
    <div className="space-y-6">
      <header className="space-y-1.5">
        <div className="flex items-center gap-2.5">
          <h1 className="text-2xl font-medium tracking-[-0.03em] text-white sm:text-3xl">
            Permissions
          </h1>
          <span className="rounded-full bg-[#5865f2] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.04em] text-white">
            New
          </span>
        </div>
        <p className="text-sm text-[#867e8e]">
          Calculate and inspect Discord role and bot permission bitfields with clear flag
          explanations. Paste a number to decode it, or click flags to build one.
        </p>
      </header>
      <PermissionsDemo />
    </div>
  );
}
