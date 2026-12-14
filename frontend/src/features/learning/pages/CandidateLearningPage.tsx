import React, { useState } from 'react';
import { RoleHomeLayout } from '../../identity/pages/role-homes/RoleHomeLayout';
import { CourseSuggestionsSection } from '../components/CourseSuggestionsSection';
import { LearningPathSection } from '../components/LearningPathSection';

export const CandidateLearningPage: React.FC = () => {
  const [pathSyncKey, setPathSyncKey] = useState(0);
  const [suggestionsSyncKey, setSuggestionsSyncKey] = useState(0);

  return (
    <RoleHomeLayout
      roleTitle="Ứng viên"
      roleBadgeClass="rj-role-candidate"
      roleIcon="user"
      description="Lộ trình học bổ sung tới vị trí mục tiêu, khoá học LMS cho các kỹ năng còn thiếu và tiến độ ghi danh"
      hideAccountCard
    >
      <LearningPathSection
        headingLevel={1}
        syncKey={pathSyncKey}
        onLearningMutated={() => setSuggestionsSyncKey((key) => key + 1)}
      />
      <CourseSuggestionsSection
        syncKey={suggestionsSyncKey}
        onLearningMutated={() => setPathSyncKey((key) => key + 1)}
      />
    </RoleHomeLayout>
  );
};

export default CandidateLearningPage;
