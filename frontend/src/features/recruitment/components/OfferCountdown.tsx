import React, { useEffect, useRef, useState } from 'react';
import { Icon } from '../../../shared/components/Icon';
import type { OfferStatus } from '../types';

export interface OfferCountdownProps {
  readonly deadlineIso: string;
  readonly status: OfferStatus;
  readonly onExpire?: () => void;
}

function formatRemaining(ms: number): string {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  if (days > 0) {
    return `Còn ${days} ngày ${hours} giờ ${minutes} phút`;
  }
  return `Còn ${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
}

export const OfferCountdown: React.FC<OfferCountdownProps> = ({
  deadlineIso,
  status,
  onExpire,
}) => {
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const onExpireRef = useRef(onExpire);
  const notifiedExpireRef = useRef(false);

  useEffect(() => {
    onExpireRef.current = onExpire;
  }, [onExpire]);

  useEffect(() => {
    notifiedExpireRef.current = false;
  }, [deadlineIso, status]);

  const deadlineMs = new Date(deadlineIso).getTime();
  const remainingMs = Number.isFinite(deadlineMs) ? deadlineMs - nowMs : 0;
  const isTimeOver = remainingMs <= 0;

  useEffect(() => {
    if (status !== 'SENT') {
      return undefined;
    }

    if (deadlineMs <= Date.now()) {
      if (!notifiedExpireRef.current) {
        notifiedExpireRef.current = true;
        onExpireRef.current?.();
      }
      return undefined;
    }

    const timer = window.setInterval(() => {
      const current = Date.now();
      setNowMs(current);
      if (deadlineMs - current <= 0 && !notifiedExpireRef.current) {
        notifiedExpireRef.current = true;
        onExpireRef.current?.();
      }
    }, 1000);

    return () => window.clearInterval(timer);
  }, [status, deadlineMs]);

  if (status === 'ACCEPTED') {
    return (
      <span className="rj-badge rj-badge-success">
        <Icon name="check-circle" size={14} />
        <span>Đã hoàn tất nhận Offer</span>
      </span>
    );
  }

  if (status === 'DECLINED') {
    return (
      <span className="rj-badge rj-badge-error">
        <Icon name="x" size={14} />
        <span>Đã từ chối Offer</span>
      </span>
    );
  }

  if (status === 'EXPIRED' || isTimeOver) {
    return (
      <span className="rj-badge rj-badge-neutral" role="status">
        <Icon name="clock" size={14} />
        <span>Đã hết hạn phản hồi</span>
      </span>
    );
  }

  return (
    <span className="rj-badge rj-badge-info rj-tabular-nums" role="timer" aria-live="off">
      <Icon name="clock" size={14} />
      <span>{formatRemaining(remainingMs)}</span>
    </span>
  );
};
