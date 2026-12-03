import React, { useEffect, useState } from 'react';
import { Icon } from '../../../shared/components/Icon';
import type { OfferStatus } from '../types';

export interface OfferCountdownProps {
  readonly deadlineIso: string;
  readonly status: OfferStatus;
  readonly onExpired?: () => void;
}

function formatRemaining(ms: number): string {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  if (days > 0) {
    return `Còn ${days} ngày ${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
  }
  return `Còn ${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
}

export const OfferCountdown: React.FC<OfferCountdownProps> = ({
  deadlineIso,
  status,
  onExpired,
}) => {
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const deadlineMs = new Date(deadlineIso).getTime();
  const remainingMs = Number.isFinite(deadlineMs) ? deadlineMs - nowMs : 0;
  const isTimeOver = remainingMs <= 0;

  useEffect(() => {
    if (status !== 'SENT' || isTimeOver) {
      return undefined;
    }
    const timer = window.setInterval(() => {
      const current = Date.now();
      setNowMs(current);
      if (deadlineMs - current <= 0 && onExpired) {
        onExpired();
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [status, isTimeOver, deadlineMs, onExpired]);

  if (status === 'ACCEPTED') {
    return (
      <span className="rj-rec-badge rj-rec-badge-success">
        <Icon name="check-circle" size={14} />
        <span>Đã hoàn tất nhận Offer</span>
      </span>
    );
  }

  if (status === 'DECLINED') {
    return (
      <span className="rj-rec-badge rj-rec-badge-danger">
        <Icon name="x" size={14} />
        <span>Đã từ chối Offer</span>
      </span>
    );
  }

  if (status === 'EXPIRED' || isTimeOver) {
    return (
      <span className="rj-rec-countdown rj-rec-countdown-expired" role="status">
        <Icon name="clock" size={15} />
        <span>Đã hết hạn phản hồi (EXPIRED)</span>
      </span>
    );
  }

  return (
    <span className="rj-rec-countdown rj-rec-countdown-active" role="timer" aria-live="polite">
      <Icon name="clock" size={15} />
      <span>{formatRemaining(remainingMs)}</span>
    </span>
  );
};
