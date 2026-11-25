import type { ComponentType, ReactNode } from 'react';
import { Calendar, SearchNormal1, type IconProps } from 'iconsax-reactjs';
import { SnowflakeDemo, TimestampDemo } from '@/components/landing/tool-demos';

interface ToolRow {
  id: string;
  Icon: ComponentType<IconProps>;
  eyebrow: string;
  title: ReactNode;
  intro: string;
  steps: readonly { title: string; body: string }[];
  demo: ReactNode;
  reverse: boolean;
}

const TOOLS: readonly ToolRow[] = [
  {
    id: 'snowflake',
    Icon: SearchNormal1,
    eyebrow: 'Snowflake decoder',
    title: (
      <>
        Look up <span className="text-[#5865f2]">any</span> Discord ID.
      </>
    ),
    intro:
      'Every user, server, channel and message on Discord has an ID called a Snowflake. It looks random, but it is a 64-bit number with a timestamp built into it.',
    steps: [
      {
        title: 'Paste an ID',
        body: 'Turn on Developer Mode in Discord, right-click anything, and choose Copy ID.',
      },
      {
        title: 'Read the bits',
        body: 'The first 42 bits are milliseconds since Discord’s epoch, 1 January 2015. The rest identify which server made it.',
      },
      {
        title: 'Know its age',
        body: 'See exactly when an account, server or message was created, down to the second.',
      },
    ],
    demo: <SnowflakeDemo />,
    reverse: false,
  },
  {
    id: 'timestamps',
    Icon: Calendar,
    eyebrow: 'Timestamp builder',
    title: (
      <>
        Smart <span className="text-[#5865f2]">Timestamps</span>.
      </>
    ),
    intro:
      'Writing “8 PM” in a server with members around the world causes confusion. Discord timestamps show every reader the time in their own time zone.',
    steps: [
      {
        title: 'Pick a moment',
        body: 'Choose the date and time of your event in your own time zone.',
      },
      {
        title: 'Choose a style',
        body: 'Relative (“in 2 hours”), short time, full date and more. Seven styles in total.',
      },
      {
        title: 'Paste the code',
        body: 'Copy the <t:…> code into any message. Discord turns it into a live, local time.',
      },
    ],
    demo: <TimestampDemo />,
    reverse: true,
  },
];

export function ToolsShowcase() {
  return (
    <section
      id="tools"
      aria-labelledby="tools-heading"
      className="mx-auto max-w-6xl scroll-mt-24 px-6 py-24"
    >
      <div className="mx-auto max-w-2xl text-center">
        <h2
          id="tools-heading"
          className="text-[clamp(2rem,4.5vw,3rem)] font-semibold leading-[1.1] tracking-[-0.035em]"
          style={{ textWrap: 'balance' }}
        >
          Small tools, <span className="text-[#5865f2]">big answers</span>
        </h2>
        <p className="mx-auto mt-4 max-w-md text-base leading-relaxed text-white/55">
          Try them right here. No sign-in needed.
        </p>
      </div>

      <div className="mt-20 space-y-28">
        {TOOLS.map(({ id, Icon, eyebrow, title, intro, steps, demo, reverse }) => (
          <article
            key={id}
            aria-labelledby={`tool-${id}-title`}
            className="grid items-center gap-12 lg:grid-cols-2 lg:gap-16"
          >
            <div className={reverse ? 'lg:order-last' : undefined}>
              <p className="flex items-center gap-2 text-sm font-medium text-[#aab1ff]">
                <Icon size={18} variant="Bulk" color="#5865f2" aria-hidden="true" />
                {eyebrow}
              </p>
              <h3
                id={`tool-${id}-title`}
                className="mt-3 text-[clamp(1.75rem,3.5vw,2.5rem)] font-semibold leading-[1.1] tracking-[-0.03em]"
              >
                {title}
              </h3>
              <p className="mt-4 max-w-lg text-base leading-relaxed text-white/60">{intro}</p>

              <ol className="mt-8 space-y-5">
                {steps.map((step, index) => (
                  <li key={step.title} className="flex gap-4">
                    <span
                      aria-hidden="true"
                      className="flex size-7 shrink-0 items-center justify-center rounded-md bg-[#5865f2]/15 font-mono text-xs text-[#aab1ff]"
                    >
                      {index + 1}
                    </span>
                    <div>
                      <p className="text-sm font-medium text-white">{step.title}</p>
                      <p className="mt-1 max-w-md text-sm leading-relaxed text-white/50">
                        {step.body}
                      </p>
                    </div>
                  </li>
                ))}
              </ol>
            </div>

            <div>{demo}</div>
          </article>
        ))}
      </div>
    </section>
  );
}
