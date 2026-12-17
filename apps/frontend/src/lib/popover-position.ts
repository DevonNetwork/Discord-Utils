const GAP = 8;

interface PopoverPlacementInput {
  trigger: Pick<DOMRect, 'left' | 'right' | 'top' | 'bottom'>;
  width: number;
  height: number;
  viewportWidth: number;
  viewportHeight: number;
  /** Line up with the trigger's right edge (right-to-left layouts). */
  alignEnd: boolean;
}

/**
 * Viewport coordinates for a popover: below the trigger, above it when there is no room below, and
 * otherwise pinned inside the viewport.
 */
export function placePopover({
  trigger,
  width,
  height,
  viewportWidth,
  viewportHeight,
  alignEnd,
}: PopoverPlacementInput): { left: number; top: number } {
  const preferredLeft = alignEnd ? trigger.right - width : trigger.left;
  const left = Math.max(GAP, Math.min(preferredLeft, viewportWidth - width - GAP));

  const below = trigger.bottom + GAP;
  const above = trigger.top - GAP - height;
  if (below + height + GAP <= viewportHeight) return { left, top: below };
  if (above >= GAP) return { left, top: above };
  return { left, top: Math.max(GAP, viewportHeight - height - GAP) };
}
