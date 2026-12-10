import React, { useLayoutEffect, useRef, useState } from 'react';
import { Icon } from '../../../shared/components/Icon';
import { CandidateSelfAssessment } from './CandidateSelfAssessment';
import { CandidateSkillComparison } from './CandidateSkillComparison';

type AssessmentTab = 'comparison' | 'self-assessment';

const TABS: readonly AssessmentTab[] = ['comparison', 'self-assessment'];

export interface CandidateSkillAssessmentProps {
  readonly headingLevel?: 2 | 3;
}

export const CandidateSkillAssessment: React.FC<CandidateSkillAssessmentProps> = ({
  headingLevel = 2,
}) => {
  const [activeTab, setActiveTab] = useState<AssessmentTab>('comparison');
  const [refreshKey, setRefreshKey] = useState(0);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [liveAnnouncement, setLiveAnnouncement] = useState('');

  const comparisonHeadingRef = useRef<HTMLHeadingElement | null>(null);
  const tabRefs = useRef<Partial<Record<AssessmentTab, HTMLButtonElement | null>>>({});
  const shouldFocusComparisonRef = useRef(false);

  const HeadingTag = headingLevel === 2 ? 'h2' : 'h3';
  const subHeadingLevel: 3 | 4 = headingLevel === 2 ? 3 : 4;

  useLayoutEffect(() => {
    if (activeTab === 'comparison' && shouldFocusComparisonRef.current) {
      shouldFocusComparisonRef.current = false;
      comparisonHeadingRef.current?.focus();
    }
  }, [activeTab, refreshKey]);

  const handleTabChange = (tab: AssessmentTab) => {
    setActiveTab(tab);
  };

  const handleSubmitted = () => {
    shouldFocusComparisonRef.current = true;
    setRefreshKey((current) => current + 1);
    setSuccessMessage('Đã gửi phiếu tự đánh giá.');
    setLiveAnnouncement('Đã gửi phiếu tự đánh giá.');
    setActiveTab('comparison');
  };

  const handleTabKeyDown = (
    event: React.KeyboardEvent<HTMLButtonElement>,
    currentIndex: number,
  ) => {
    let nextIndex: number | null = null;
    if (event.key === 'ArrowRight') {
      nextIndex = (currentIndex + 1) % TABS.length;
    } else if (event.key === 'ArrowLeft') {
      nextIndex = (currentIndex - 1 + TABS.length) % TABS.length;
    } else if (event.key === 'Home') {
      nextIndex = 0;
    } else if (event.key === 'End') {
      nextIndex = TABS.length - 1;
    } else if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      handleTabChange(TABS[currentIndex]!);
      return;
    }

    if (nextIndex !== null) {
      event.preventDefault();
      const nextTab = TABS[nextIndex]!;
      handleTabChange(nextTab);
      tabRefs.current[nextTab]?.focus();
    }
  };

  return (
    <section
      className="rj-surface-card rj-stack-md sp-assessment"
      aria-labelledby="sp-assessment-heading"
    >
      <div className="rj-section-title rj-mb-0">
        <div className="rj-section-title-group">
          <div className="rj-section-title-heading-wrap">
            <HeadingTag id="sp-assessment-heading" className="rj-section-title-heading">
              Đánh giá năng lực
            </HeadingTag>
            <p className="rj-section-title-subtitle">
              Theo dõi kết quả đo và tự đánh giá mức độ thành thạo của từng kỹ năng.
            </p>
          </div>
        </div>
      </div>

      <div className="rj-tabs" role="tablist" aria-label="Đánh giá năng lực">
        {TABS.map((tab, index) => {
          const isComparison = tab === 'comparison';
          const selected = activeTab === tab;
          return (
            <button
              key={tab}
              ref={(el) => {
                tabRefs.current[tab] = el;
              }}
              id={isComparison ? 'sp-tab-comparison' : 'sp-tab-self-assessment'}
              type="button"
              role="tab"
              aria-selected={selected}
              aria-controls={isComparison ? 'sp-panel-comparison' : 'sp-panel-self-assessment'}
              tabIndex={selected ? 0 : -1}
              className={`rj-tab${selected ? ' is-active' : ''}`}
              onClick={() => handleTabChange(tab)}
              onKeyDown={(event) => handleTabKeyDown(event, index)}
            >
              {isComparison ? 'So sánh' : 'Tự đánh giá'}
            </button>
          );
        })}
      </div>

      <div className="rj-sr-only" aria-live="polite">
        {successMessage && activeTab === 'comparison' ? '' : liveAnnouncement}
      </div>

      {successMessage && activeTab === 'comparison' && (
        <div
          className="rj-alert rj-alert-success rj-row-between rj-mb-0"
          role="status"
          aria-live="polite"
        >
          <span className="rj-row">
            <Icon name="check-circle" size={18} />
            <span>{successMessage}</span>
          </span>
          <button
            type="button"
            className="rj-btn rj-btn-ghost rj-btn-sm"
            aria-label="Đóng thông báo"
            onClick={() => setSuccessMessage(null)}
          >
            <Icon name="x" size={16} />
          </button>
        </div>
      )}

      <div
        id="sp-panel-comparison"
        role="tabpanel"
        aria-labelledby="sp-tab-comparison"
        hidden={activeTab !== 'comparison'}
      >
        <CandidateSkillComparison
          refreshKey={refreshKey}
          headingRef={comparisonHeadingRef}
          headingLevel={subHeadingLevel}
          onGoToSelfAssessment={() => handleTabChange('self-assessment')}
        />
      </div>

      <div
        id="sp-panel-self-assessment"
        role="tabpanel"
        aria-labelledby="sp-tab-self-assessment"
        hidden={activeTab !== 'self-assessment'}
      >
        <CandidateSelfAssessment
          headingLevel={subHeadingLevel}
          onSubmitted={handleSubmitted}
          onSwitchToComparison={() => handleTabChange('comparison')}
        />
      </div>
    </section>
  );
};
