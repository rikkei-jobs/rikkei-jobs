import { formatRoleList } from '../../shared/i18n/enumLabels';

/**
 * Module 7: AI Career Assistant (Trợ lý nghề nghiệp AI)
 * Gợi ý vị trí việc làm phù hợp, góp ý CV, luyện phỏng vấn thử (bảo vệ thông tin PII).
 */
export interface AiRecommendationSummary {
  matchPercentage: number;
  recommendedRole: string;
  reasons: string[];
}

export const aiModuleConfig = {
  id: 'ai',
  code: 'MOD-07',
  name: 'Trợ lý nghề nghiệp AI (AI Assistant)',
  description:
    'Gợi ý vị trí việc làm theo hồ sơ năng lực, góp ý cải thiện CV, mô phỏng phỏng vấn thử theo JD (bảo mật dữ liệu PII).',
  roleTarget: formatRoleList(['CANDIDATE', 'HR']),
  badge: 'Module 7',
};

export { AiConfigPage } from './admin/AiConfigPage';
export { AiLogsPage } from './admin/AiLogsPage';
export { getAiConfig, getAiUsage } from './admin/api';
export { FEATURE_LABELS } from './admin/types';
export type { AiConfig, AiFeature, AiProvider, AiUsageSummary, UsageBucket } from './admin/types';
export { InterviewPracticePage } from './interview/InterviewPracticePage';
export { InterviewPracticeSessionPage } from './interview/InterviewPracticeSessionPage';
export { AiCareerAssistantPage } from './chat/AiCareerAssistantPage';
export type {
  AiQuotaStatus,
  ChatConversation,
  ChatConversationListResponse,
  ChatConversationMessagesResponse,
  ChatConversationMode,
  ChatMessage,
  ChatMessageRole,
  CreateConversationPayload,
  SendChatMessageResponse,
} from './chat/types';
export type {
  InterviewPractice,
  InterviewPracticePage as InterviewPracticeHistoryPage,
  InterviewPracticeQuestion,
  InterviewPracticeStatus,
  InterviewPracticeSummary,
  PracticeQuestionType,
} from './interview/types';
