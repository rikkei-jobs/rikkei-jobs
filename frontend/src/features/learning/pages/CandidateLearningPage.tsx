import React from 'react';
import { RoleHomeLayout } from '../../identity/pages/role-homes/RoleHomeLayout';
import { CourseSuggestionsSection } from '../components/CourseSuggestionsSection';

export const CandidateLearningPage: React.FC = () => {
  return (
    <RoleHomeLayout
      roleTitle="Ứng viên"
      roleBadgeClass="rj-role-candidate"
      roleIcon="user"
      description="Khoá học LMS bổ sung cho các kỹ năng còn thiếu và tiến độ ghi danh"
      hideAccountCard
    >
      <CourseSuggestionsSection headingLevel={1} />
    </RoleHomeLayout>
  );
};

export default CandidateLearningPage;
