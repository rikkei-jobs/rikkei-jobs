import React, { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

export interface TruncatedCellTextProps {
  readonly text: string;
  readonly displayText?: string;
  readonly className: string;
}

interface TooltipPosition {
  readonly top: number;
  readonly left: number;
  readonly placement: 'top' | 'bottom';
}

const VIEWPORT_PADDING = 8;
const TOOLTIP_GAP = 6;

export const TruncatedCellText: React.FC<TruncatedCellTextProps> = ({
  text,
  displayText,
  className,
}) => {
  const tooltipId = useId();
  const triggerRef = useRef<HTMLSpanElement | null>(null);
  const tooltipRef = useRef<HTMLSpanElement | null>(null);
  const [isHovered, setIsHovered] = useState(false);
  const [isFocused, setIsFocused] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [position, setPosition] = useState<TooltipPosition>({
    top: 0,
    left: VIEWPORT_PADDING,
    placement: 'bottom',
  });

  const shownText = displayText ?? text;
  const canRevealTooltip = text.trim().length > 0;

  const isOpen = (isHovered || isFocused) && !dismissed;

  useLayoutEffect(() => {
    if (!isOpen || !triggerRef.current || typeof window === 'undefined') {
      return;
    }
    const rect = triggerRef.current.getBoundingClientRect();
    const vw = document.documentElement.clientWidth || window.innerWidth;
    const vh = document.documentElement.clientHeight || window.innerHeight;
    const tooltipWidth = tooltipRef.current?.offsetWidth ?? 320;
    const tooltipHeight = tooltipRef.current?.offsetHeight ?? 48;

    const spaceBelow = vh - rect.bottom - VIEWPORT_PADDING - TOOLTIP_GAP;
    const placement: 'top' | 'bottom' =
      spaceBelow < tooltipHeight && rect.top > spaceBelow ? 'top' : 'bottom';
    const top =
      placement === 'bottom'
        ? Math.min(vh - VIEWPORT_PADDING - tooltipHeight, rect.bottom + TOOLTIP_GAP)
        : Math.max(VIEWPORT_PADDING, rect.top - tooltipHeight - TOOLTIP_GAP);
    const maxLeft = Math.max(VIEWPORT_PADDING, vw - tooltipWidth - VIEWPORT_PADDING);
    const left = Math.min(Math.max(rect.left, VIEWPORT_PADDING), maxLeft);

    setPosition({ top, left, placement });
  }, [isOpen, text]);

  useEffect(() => {
    if (!isOpen || typeof window === 'undefined') {
      return undefined;
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        setDismissed(true);
      }
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [isOpen]);

  return (
    <>
      <span
        ref={triggerRef}
        tabIndex={0}
        className={className}
        title={text}
        aria-describedby={isOpen ? tooltipId : undefined}
        onMouseEnter={() => {
          if (canRevealTooltip) {
            setDismissed(false);
            setIsHovered(true);
          }
        }}
        onMouseLeave={() => {
          setIsHovered(false);
          if (!isFocused) {
            setDismissed(false);
          }
        }}
        onFocus={() => {
          if (canRevealTooltip) {
            setDismissed(false);
            setIsFocused(true);
          }
        }}
        onBlur={() => {
          setIsFocused(false);
          setDismissed(false);
        }}
        onKeyDown={(event) => {
          if (event.key === 'Escape' && isOpen) {
            event.preventDefault();
            event.stopPropagation();
            setDismissed(true);
          }
        }}
      >
        {shownText}
      </span>
      {isOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <span
            ref={tooltipRef}
            id={tooltipId}
            role="tooltip"
            data-placement={position.placement}
            className="rec-cell-tooltip"
            style={{ top: `${position.top}px`, left: `${position.left}px` }}
          >
            {text}
          </span>,
          document.body,
        )}
    </>
  );
};
