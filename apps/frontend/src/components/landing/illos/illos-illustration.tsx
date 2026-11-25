'use client';

import { useEffect, useRef, type CSSProperties } from 'react';

const BLUE_THEME = {
  '--illos-play': 'paused',
  '--illos-dark': '1',
  '--illos-ground': '#000000',
  '--illos-ink': '#c9cdf7',
  '--illos-accent': '#5865f2',
} as CSSProperties;

function playInView(host: HTMLElement): () => void {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return () => {};

  let started = false;
  let wasOut = true;
  let hovering = false;
  let waiting = false;
  const animations = () => host.getAnimations({ subtree: true });
  const rewind = () => {
    for (const animation of animations()) {
      animation.currentTime = 0;
    }
  };

  const play = () => {
    if (!started) {
      started = true;
      host.style.setProperty('--illos-play', 'running');
      return;
    }
    if (!animations().some((animation) => animation.playState === 'running')) rewind();
  };

  const loop = () => {
    const list = animations();
    if (waiting || !list.length) return;
    waiting = true;
    Promise.all(list.map((animation) => animation.finished)).then(
      () =>
        requestAnimationFrame(() => {
          waiting = false;
          if (!hovering) return;
          rewind();
          loop();
        }),
      () =>
        requestAnimationFrame(() => {
          waiting = false;
          if (hovering) loop();
        }),
    );
  };

  const observer = new IntersectionObserver(
    (entries) => {
      const inView = entries.some((entry) => entry.isIntersecting);
      if (inView && wasOut) play();
      wasOut = !inView;
    },
    { threshold: 0.5 },
  );
  observer.observe(host);

  const onEnter = () => {
    hovering = true;
    play();
    loop();
  };
  const onLeave = () => {
    hovering = false;
  };
  host.addEventListener('pointerenter', onEnter);
  host.addEventListener('pointerleave', onLeave);

  return () => {
    hovering = false;
    observer.disconnect();
    host.removeEventListener('pointerenter', onEnter);
    host.removeEventListener('pointerleave', onLeave);
  };
}

export function IllosIllustration({ svg, className }: { svg: string; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => (ref.current ? playInView(ref.current) : undefined), []);

  return (
    <div
      ref={ref}
      className={`[&>svg]:h-auto [&>svg]:w-full ${className ?? ''}`}
      style={BLUE_THEME}
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  );
}
