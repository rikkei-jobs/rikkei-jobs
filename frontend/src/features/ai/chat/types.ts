import type { InterviewPractice } from '../interview/types';

export type ChatConversationMode = 'CAREER' | 'INTERVIEW';
export type ChatMessageRole = 'USER' | 'ASSISTANT';

export interface AiQuotaStatus {
  readonly usedToday: number;
  readonly dailyLimit: number;
  readonly remainingToday: number;
  readonly resetAt: string;
  readonly aiEnabled: boolean;
  readonly provider: string;
}

export interface ChatConversation {
  readonly id: number;
  readonly title: string;
  readonly mode: ChatConversationMode;
  readonly jobId: number | null;
  readonly jobTitle: string | null;
  readonly companyName: string | null;
  readonly practiceId: number | null;
  readonly practiceStatus: string | null;
  readonly overallScore: number | null;
  readonly answeredCount: number | null;
  readonly totalQuestions: number | null;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly quota: AiQuotaStatus;
}

export interface ChatMessage {
  readonly id: number;
  readonly conversationId: number;
  readonly role: ChatMessageRole;
  readonly content: string;
  readonly tokens: number | null;
  readonly createdAt: string;
}

export interface ChatConversationListResponse {
  readonly items: readonly ChatConversation[];
  readonly quota: AiQuotaStatus;
}

export interface ChatConversationMessagesResponse {
  readonly conversation: ChatConversation;
  readonly messages: readonly ChatMessage[];
  readonly practice: InterviewPractice | null;
  readonly quota: AiQuotaStatus;
}

export interface SendChatMessageResponse {
  readonly userMessage: ChatMessage;
  readonly assistantMessage: ChatMessage;
  readonly conversation: ChatConversation;
  readonly practice: InterviewPractice | null;
  readonly quota: AiQuotaStatus;
}

export interface CreateConversationPayload {
  readonly mode: ChatConversationMode;
  readonly jobId?: number;
  readonly title?: string;
}
