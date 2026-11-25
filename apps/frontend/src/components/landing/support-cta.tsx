import { MessageQuestion } from 'iconsax-reactjs';
import { DiscordMark } from '@/components/icons/ui-icons';
import { SUPPORT_SERVER_LABEL, SUPPORT_SERVER_URL } from '@/lib/site-links';

export function SupportCta() {
  return (
    <section
      id="support"
      aria-labelledby="support-heading"
      className="mx-auto max-w-6xl scroll-mt-24 px-6 py-24"
    >
      <div className="rounded-2xl bg-[#0d0e12] px-6 py-14 text-center sm:px-12">
        <h2
          id="support-heading"
          className="text-[clamp(1.75rem,4vw,2.5rem)] font-semibold leading-[1.1] tracking-[-0.03em]"
          style={{ textWrap: 'balance' }}
        >
          Need help or have a <span className="text-[#5865f2]">question?</span>
        </h2>
        <p className="mx-auto mt-4 max-w-md text-base leading-relaxed text-white/55">
          Join our Discord server for support, questions and feature requests.
        </p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <a
            href={SUPPORT_SERVER_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="du-btn du-btn-primary du-btn-lg"
          >
            <DiscordMark className="size-4" />
            <span>Join {SUPPORT_SERVER_LABEL}</span>
          </a>
          <a href="#builders" className="du-btn du-btn-neutral du-btn-lg">
            <MessageQuestion size={16} variant="Bulk" aria-hidden="true" />
            <span>Try the tools</span>
          </a>
        </div>
      </div>
    </section>
  );
}
