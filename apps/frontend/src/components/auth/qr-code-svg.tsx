'use client';

import { useMemo } from 'react';
import QRCode from 'qrcode';
import { DiscordMark } from '@/components/icons/ui-icons';

export interface QrCodeSvgData {
  size: number;
  quietZone: number;
  viewBoxSize: number;
  pathData: string;
}

const DEFAULT_QUIET_ZONE = 2;

/**
 * Encodes a URL or text string into a deterministic QR module path using
 * Q-level error correction (25% recovery), leaving safe margin for a subtle
 * centered badge while keeping scan reliability high.
 */
export function buildQrCodeSvgData(
  value: string,
  quietZone: number = DEFAULT_QUIET_ZONE,
): QrCodeSvgData {
  const qr = QRCode.create(value, { errorCorrectionLevel: 'Q' });
  const size = qr.modules.size;
  const commands: string[] = [];

  for (let row = 0; row < size; row++) {
    for (let col = 0; col < size; col++) {
      if (qr.modules.get(row, col)) {
        commands.push(`M${col} ${row}h1v1h-1z`);
      }
    }
  }

  return {
    size,
    quietZone,
    viewBoxSize: size + quietZone * 2,
    pathData: commands.join(''),
  };
}

interface QrCodeSvgProps {
  value: string;
  sizePx?: number;
  label?: string;
}

export function QrCodeSvg({
  value,
  sizePx = 184,
  label = 'Discord account login QR code',
}: QrCodeSvgProps) {
  const svgData = useMemo(() => buildQrCodeSvgData(value), [value]);

  return (
    <div
      className="relative inline-flex items-center justify-center rounded-xl bg-white p-2.5 shadow-[0_8px_28px_rgba(0,0,0,0.45)]"
      style={{ width: sizePx + 20, height: sizePx + 20 }}
    >
      <svg
        role="img"
        aria-label={label}
        width={sizePx}
        height={sizePx}
        viewBox={`0 0 ${svgData.viewBoxSize} ${svgData.viewBoxSize}`}
        shapeRendering="crispEdges"
        className="block h-full w-full"
      >
        <rect width={svgData.viewBoxSize} height={svgData.viewBoxSize} fill="#ffffff" />
        <g transform={`translate(${svgData.quietZone}, ${svgData.quietZone})`}>
          <path d={svgData.pathData} fill="#111218" />
        </g>
      </svg>

      <span
        aria-hidden="true"
        className="pointer-events-none absolute flex h-8 w-8 items-center justify-center rounded-lg bg-[#181920] ring-[3px] ring-white"
      >
        <DiscordMark className="h-4 w-5 text-white" />
      </span>
    </div>
  );
}
