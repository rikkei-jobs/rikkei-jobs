import React, { useEffect, useMemo, useState } from 'react';
import { Icon, type IconName } from '../../../shared/components/Icon';
import { BrandMark } from '../../../shared/components/BrandMark';
import { hasPlayedMotionOnce, markMotionPlayed } from '../../../shared/utils/motion';
import { CompetencyRadarVisual } from './CompetencyRadarVisual';

function splitHeadingIntoLines(heading: string): [string, string] | [string] {
  const words = heading.trim().split(/\s+/);
  if (words.length < 4) {
    return [heading];
  }
  const mid = Math.ceil(words.length / 2);
  return [`${words.slice(0, mid).join(' ')} `, words.slice(mid).join(' ')];
}

export interface MetricItem {
  value: string;
  label: string;
  sublabel?: string;
}

export interface AuthWorkflowStep {
  label: string;
  state?: 'done' | 'current' | 'upcoming';
}

export interface AuthEditorialLayoutProps {
  layoutVariant?: 'showcase' | 'workflow';
  topBarAction?: React.ReactNode;
  workflowSteps?: AuthWorkflowStep[];
  pageTitle?: string;
  pageSubtitle?: string;
  badgeLabel?: string;
  badgeIcon?: IconName;
  storyHeading?: string;
  storyLead?: string;
  metrics?: MetricItem[];
  showRadar?: boolean;
  autoCycleRadar?: boolean;
  radarCaption?: string;
  storyPanelContent?: React.ReactNode;
  children: React.ReactNode;
}

export const AuthEditorialLayout: React.FC<AuthEditorialLayoutProps> = ({
  layoutVariant = 'showcase',
  topBarAction,
  workflowSteps,
  badgeLabel = 'Kết nối việc làm theo năng lực thực',
  badgeIcon = 'shield-check',
  storyHeading = 'Tuyển dụng dựa trên năng lực đã xác thực',
  storyLead = 'Học viên xem điểm kỹ năng từ kết quả LMS, khảo thí, thực tập IOC và đánh giá của mentor. Doanh nghiệp tiếp cận đúng ứng viên theo yêu cầu vị trí.',
  showRadar = true,
  autoCycleRadar = false,
  radarCaption,
  storyPanelContent,
  children,
}) => {
  const [playHeroEntrance] = useState<boolean>(() => !hasPlayedMotionOnce('auth-hero-entrance'));
  const [isTabHidden, setIsTabHidden] = useState<boolean>(
    () => typeof document !== 'undefined' && document.hidden === true,
  );

  useEffect(() => {
    markMotionPlayed('auth-hero-entrance');
  }, []);

  useEffect(() => {
    if (typeof document === 'undefined') {
      return undefined;
    }
    const handleVisibilityChange = () => {
      setIsTabHidden(document.hidden === true);
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, []);

  const headingLines = useMemo(() => splitHeadingIntoLines(storyHeading), [storyHeading]);

  const topBrandBar = (
    <header className="rj-auth-topbar">
      <div className="rj-auth-topbar-inner">
        <div className="rj-brand-lockup">
          <BrandMark size={32} sharedTransition />
          <div className="rj-brand-text">
            <span className="rj-brand-title">Rikkei Jobs</span>
            <span className="rj-brand-subline">Rikkei Education</span>
          </div>
        </div>
        <div className="rj-row">
          {topBarAction ?? (
            <span className="rj-badge rj-badge-brand">Cổng tuyển dụng &amp; năng lực</span>
          )}
        </div>
      </div>
    </header>
  );

  if (layoutVariant === 'workflow') {
    return (
      <div className="rj-workflow-shell">
        {topBrandBar}

        <main className="rj-auth-centered-flow">
          {workflowSteps && workflowSteps.length > 0 && (
            <nav className="rj-auth-stepper-bar" aria-label="Tiến trình xác thực">
              {workflowSteps.map((step, index) => (
                <div
                  key={step.label}
                  className={`rj-auth-stepper-node${
                    step.state === 'done'
                      ? ' is-done'
                      : step.state === 'current'
                        ? ' is-current'
                        : ''
                  }`}
                >
                  <span className="rj-kpi-label">{`Bước ${index + 1}`}</span>
                  <span className="rj-cmd-sub">{step.label}</span>
                </div>
              ))}
            </nav>
          )}

          {storyPanelContent !== undefined && (
            <section className="rj-auth-workflow-guide" aria-label="Hướng dẫn thực hiện">
              {storyPanelContent}
            </section>
          )}

          <div className="rj-auth-form-panel">
            <div className="rj-auth-form-container">{children}</div>
          </div>
        </main>

        <footer className="rj-story-footer rj-auth-topbar-inner">
          <div className="rj-trust-stamp">
            <Icon name="shield" size={14} />
            <span>Rikkei Jobs • Nền tảng kết nối năng lực và tuyển dụng của Rikkei Education</span>
          </div>
        </footer>
      </div>
    );
  }

  return (
    <div className={`rj-auth-top-shell${playHeroEntrance ? ' is-entering' : ''}`}>
      {topBrandBar}

      <div className="rj-auth-login-band">
        {/* Left Elevated Form Card */}
        <main className="rj-auth-form-panel">
          <div className="rj-auth-form-container">{children}</div>
        </main>

        {/* Right Dark Obsidian Showcase Panel */}
        <aside
          className="rj-auth-story-panel rj-auth-obsidian-showcase"
          aria-label="Thông tin giới thiệu Rikkei Jobs"
        >
          <div className={`rj-story-ambient${isTabHidden ? ' is-paused' : ''}`} aria-hidden="true">
            <span className="rj-story-ambient-arc rj-story-ambient-arc-1" />
            <span className="rj-story-ambient-arc rj-story-ambient-arc-2" />
          </div>

          <div className="rj-story-content-wrapper">
            {badgeLabel && (
              <div>
                <div className="rj-brand-badge rj-mb-0">
                  <Icon name={badgeIcon} size={15} />
                  <span>{badgeLabel}</span>
                </div>
              </div>
            )}

            {/* Story Messaging */}
            <div className="rj-story-narrative">
              <h2 className="rj-story-heading">
                {headingLines.map((line, index) => (
                  <span key={index} className="rj-line-mask">
                    <span
                      className="rj-line-mask-inner"
                      style={{ '--line-index': index } as React.CSSProperties}
                    >
                      {line}
                    </span>
                  </span>
                ))}
              </h2>
              <p className="rj-story-lead">{storyLead}</p>
            </div>

            {/* Bespoke Signature Visual: Competency Radar or Custom Story Content */}
            {storyPanelContent !== undefined ? (
              <div className="rj-story-visual-container">{storyPanelContent}</div>
            ) : (
              showRadar && (
                <div className="rj-story-visual-container">
                  <CompetencyRadarVisual autoCycle={autoCycleRadar} caption={radarCaption} />
                </div>
              )
            )}
          </div>

          {/* Brand Footer */}
          <footer className="rj-story-footer">
            <div className="rj-trust-stamp">
              <Icon name="shield" size={14} />
              <span>
                Rikkei Jobs • Nền tảng kết nối năng lực và tuyển dụng của Rikkei Education
              </span>
            </div>
          </footer>
        </aside>
      </div>
    </div>
  );
};

export default AuthEditorialLayout;
