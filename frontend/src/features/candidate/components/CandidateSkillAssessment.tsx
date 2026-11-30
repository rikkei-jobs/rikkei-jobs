import React, { useState } from 'react';

import { CandidateSelfAssessment } from './CandidateSelfAssessment';
import { CandidateSkillComparison } from './CandidateSkillComparison';

import '../styles/candidateSkillAssessment.css';

type AssessmentTab = 'comparison' | 'self-assessment';

interface CandidateSkillAssessmentProps {
  readonly headingLevel?: 2 | 3;
}

export const CandidateSkillAssessment: React.FC<
  CandidateSkillAssessmentProps
> = ({ headingLevel = 2 }) => {
  const [activeTab, setActiveTab] =
    useState<AssessmentTab>('comparison');

  const [refreshKey, setRefreshKey] = useState(0);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const HeadingTag = headingLevel === 2 ? 'h2' : 'h3';

  const handleTabChange = (tab: AssessmentTab) => {
    setActiveTab(tab);
    setSuccessMessage(null);
  };

  const handleSubmitted = () => {
    setRefreshKey((current) => current + 1);
    setSuccessMessage('Gửi phiếu tự đánh giá thành công.');
    setActiveTab('comparison');
  };

  return (
    <section
      className="csa-section"
      aria-labelledby="csa-heading"
    >
      <header className="csa-heading-area">
        <div>
          <HeadingTag id="csa-heading" className="csa-heading">
            Đánh giá năng lực
          </HeadingTag>

          <p className="csa-description">
            Theo dõi kết quả đo và tự đánh giá mức độ thành thạo
            của từng kỹ năng.
          </p>
        </div>
      </header>

      <div
        className="csa-tabs"
        role="tablist"
        aria-label="Đánh giá năng lực"
      >
        <button
          id="csa-tab-comparison"
          type="button"
          role="tab"
          aria-selected={activeTab === 'comparison'}
          aria-controls="csa-panel-comparison"
          className={`csa-tab ${
            activeTab === 'comparison' ? 'csa-tab-active' : ''
          }`}
          onClick={() => handleTabChange('comparison')}
        >
          So sánh
        </button>

        <button
          id="csa-tab-self-assessment"
          type="button"
          role="tab"
          aria-selected={activeTab === 'self-assessment'}
          aria-controls="csa-panel-self-assessment"
          className={`csa-tab ${
            activeTab === 'self-assessment' ? 'csa-tab-active' : ''
          }`}
          onClick={() => handleTabChange('self-assessment')}
        >
          Tự đánh giá
        </button>
      </div>

      {successMessage && (
        <div className="csa-status csa-status-success" role="status">
          {successMessage}
        </div>
      )}

      {activeTab === 'comparison' ? (
        <div
          id="csa-panel-comparison"
          role="tabpanel"
          aria-labelledby="csa-tab-comparison"
          className="csa-tab-panel"
        >
          <CandidateSkillComparison refreshKey={refreshKey} />
        </div>
      ) : (
        <div
          id="csa-panel-self-assessment"
          role="tabpanel"
          aria-labelledby="csa-tab-self-assessment"
          className="csa-tab-panel"
        >
          <CandidateSelfAssessment onSubmitted={handleSubmitted} />
        </div>
      )}
    </section>
  );
};