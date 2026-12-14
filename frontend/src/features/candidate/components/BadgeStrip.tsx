import React, { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Icon, type IconName } from '../../../shared/components/Icon';
import { useScrollLock } from '../../../shared/hooks/useScrollLock';
import {
  getFocusableElements,
  handleDialogTabTrap,
  restoreDialogFocus,
} from '../../../shared/utils/dialogFocusUtils';
import type { BadgeRule, CandidateBadge } from '../api/skillProfile';
import { formatDate } from '../skillLabels';

interface BadgeStripProps {
  readonly badges: readonly CandidateBadge[];
  readonly headingLevel?: 2 | 3;
}

const CURATED_BADGE_ICONS: Readonly<Record<string, IconName>> = {
  award: 'award',
  'badge-check': 'badge-check',
  'shield-check': 'shield-check',
};

const resolveBadgeIcon = (icon: string | null | undefined): IconName => {
  if (!icon) {
    return 'award';
  }
  return CURATED_BADGE_ICONS[icon.trim()] ?? 'award';
};

const describeRule = (rule: BadgeRule | null): string[] => {
  if (!rule || !rule.type) {
    return ['Chưa có thông tin điều kiện đạt.'];
  }

  if (rule.type === 'SKILL_SCORE') {
    const skillCode = rule.skillCode?.trim() ? rule.skillCode.trim() : 'kỹ năng mục tiêu';
    const minScore = typeof rule.minScore === 'number' ? rule.minScore : null;
    const minSources = typeof rule.minSources === 'number' ? rule.minSources : null;
    return [
      `Kỹ năng: ${skillCode}`,
      ...(minScore === null ? [] : [`Điểm xác thực tối thiểu: ${minScore}/100`]),
      ...(minSources === null ? [] : [`Số nguồn bằng chứng tối thiểu: ${minSources} nguồn`]),
    ];
  }

  if (rule.type === 'INTERNSHIP_FINAL_SCORE') {
    const minScore = typeof rule.minScore === 'number' ? rule.minScore : 7;
    const prefix = rule.sourceCodePrefix?.trim() ?? '';
    return [
      `Có đợt thực tập đạt final_score >= ${minScore}/10`,
      ...(prefix ? [`Mã đợt thực tập bắt đầu bằng: ${prefix}`] : []),
    ];
  }

  return [`Loại điều kiện: ${rule.type}`];
};

interface BadgeRuleDialogProps {
  readonly badge: CandidateBadge;
  readonly triggerElement: HTMLElement | null;
  readonly onClose: () => void;
}

const BadgeRuleDialog: React.FC<BadgeRuleDialogProps> = ({ badge, triggerElement, onClose }) => {
  const titleId = useId();
  const descId = useId();
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLElement | null>(triggerElement);
  const onCloseRef = useRef(onClose);

  useScrollLock(true);

  useEffect(() => {
    triggerRef.current = triggerElement;
    onCloseRef.current = onClose;
  }, [triggerElement, onClose]);

  const handleClose = useCallback(() => {
    onCloseRef.current();
  }, []);

  useLayoutEffect(() => {
    const focusable = getFocusableElements(dialogRef.current);
    if (focusable.length > 0) {
      focusable[0].focus();
    } else {
      dialogRef.current?.focus();
    }
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented) {
        return;
      }
      if (event.key === 'Escape') {
        event.preventDefault();
        handleClose();
        return;
      }
      handleDialogTabTrap(event, dialogRef.current);
    };

    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      restoreDialogFocus(triggerRef.current);
    };
  }, [handleClose]);

  if (typeof document === 'undefined') {
    return null;
  }

  const active = badge.active ?? badge.revokedAt === null;

  const dialogTree = (
    <div
      className="rj-dialog-backdrop"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          handleClose();
        }
      }}
    >
      <div
        ref={dialogRef}
        className="rj-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descId}
        tabIndex={-1}
      >
        <header className="rj-dialog-header">
          <div className="rj-dialog-header-main">
            <p id={descId} className="rj-page-header-kicker">
              Điều kiện huy hiệu
            </p>
            <h2 id={titleId} className="rj-dialog-title">
              {badge.name}
            </h2>
          </div>
          <button
            type="button"
            className="rj-btn rj-btn-ghost rj-dialog-close"
            onClick={handleClose}
            aria-label="Đóng điều kiện huy hiệu"
          >
            <Icon name="x" size={18} />
          </button>
        </header>

        <div className="rj-dialog-body">
          <div className="rj-row">
            <span className={`rj-badge ${active ? 'rj-badge-success' : 'rj-badge-neutral'}`}>
              <Icon name={resolveBadgeIcon(badge.icon)} size={14} />
              <span>{active ? 'Đang đạt' : 'Đã thu hồi'}</span>
            </span>
          </div>

          <ul className="rj-list-reset rj-stack-xs">
            {describeRule(badge.rule).map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>

          <div className="rj-surface-card--inset rj-stack-xs">
            <p className="rj-role-card-desc rj-tabular-nums">
              Ngày cấp: {formatDate(badge.grantedAt)}
            </p>
            {badge.revokedAt && (
              <p className="rj-role-card-desc rj-tabular-nums">
                Ngày thu hồi: {formatDate(badge.revokedAt)}
              </p>
            )}
          </div>
        </div>

        <footer className="rj-dialog-actions">
          <button type="button" className="rj-btn rj-btn-secondary" onClick={handleClose}>
            Đóng
          </button>
        </footer>
      </div>
    </div>
  );

  return createPortal(dialogTree, document.body);
};

export const BadgeStrip: React.FC<BadgeStripProps> = ({ badges, headingLevel = 2 }) => {
  const [selectedBadge, setSelectedBadge] = useState<CandidateBadge | null>(null);
  const [triggerElement, setTriggerElement] = useState<HTMLElement | null>(null);
  const HeadingTag = headingLevel === 2 ? 'h2' : 'h3';
  const safeBadges = Array.isArray(badges) ? badges : [];

  return (
    <section className="rj-surface-card rj-stack-sm" aria-labelledby="sp-badges-title">
      <HeadingTag id="sp-badges-title" className="rj-role-card-title">
        Huy hiệu năng lực
      </HeadingTag>

      {safeBadges.length === 0 ? (
        <p className="rj-role-card-desc">
          Chưa có huy hiệu. Huy hiệu sẽ được cấp khi bạn đạt đủ điều kiện.
        </p>
      ) : (
        <ul className="rj-list-reset rj-row">
          {safeBadges.map((badge) => {
            const active = badge.active ?? badge.revokedAt === null;
            return (
              <li key={`${badge.id}-${badge.grantedAt}`}>
                <button
                  type="button"
                  className={
                    active ? 'rj-btn rj-btn-secondary rj-btn-sm' : 'rj-btn rj-btn-quiet rj-btn-sm'
                  }
                  style={{ flexWrap: 'wrap', maxWidth: '100%', textAlign: 'left' }}
                  onClick={(event) => {
                    setTriggerElement(event.currentTarget);
                    setSelectedBadge(badge);
                  }}
                  aria-label={`Xem điều kiện huy hiệu ${badge.name}${active ? '' : ', đã thu hồi'}`}
                >
                  <Icon name={resolveBadgeIcon(badge.icon)} size={16} />
                  <span>{badge.name}</span>
                  {!active && <span className="rj-badge rj-badge-neutral">Đã thu hồi</span>}
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {selectedBadge && (
        <BadgeRuleDialog
          key={`${selectedBadge.id}-${selectedBadge.grantedAt}`}
          badge={selectedBadge}
          triggerElement={triggerElement}
          onClose={() => setSelectedBadge(null)}
        />
      )}
    </section>
  );
};
