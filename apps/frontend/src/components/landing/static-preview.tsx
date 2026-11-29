'use client';

import type { ReactNode } from 'react';

export function StaticPreview({
  className = '',
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  return (
    <div
      className={`select-none [&_img]:[-webkit-user-drag:none] ${className}`}
      onContextMenu={(event) => event.preventDefault()}
      onDragStart={(event) => event.preventDefault()}
    >
      {children}
    </div>
  );
}
