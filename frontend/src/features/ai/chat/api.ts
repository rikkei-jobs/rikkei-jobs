import { ApiError } from '../../../shared/api/auth';
import { request, requestStream } from '../../../shared/api/httpClient';
import type {
  ChatConversation,
  ChatConversationListResponse,
  ChatConversationMessagesResponse,
  ChatMessage,
  CreateConversationPayload,
  SendChatMessageResponse,
} from './types';

const BASE = '/api/v1/me/conversations';

export const listConversations = (signal?: AbortSignal): Promise<ChatConversationListResponse> =>
  request<ChatConversationListResponse>(BASE, {
    method: 'GET',
    signal,
  });

export const createConversation = (
  payload: CreateConversationPayload,
  signal?: AbortSignal,
): Promise<ChatConversation> =>
  request<ChatConversation>(BASE, {
    method: 'POST',
    body: JSON.stringify(payload),
    signal,
  });

export const getConversationMessages = (
  conversationId: number,
  signal?: AbortSignal,
): Promise<ChatConversationMessagesResponse> =>
  request<ChatConversationMessagesResponse>(`${BASE}/${conversationId}/messages`, {
    method: 'GET',
    signal,
  });

export const sendConversationMessage = (
  conversationId: number,
  content: string,
  signal?: AbortSignal,
): Promise<SendChatMessageResponse> =>
  request<SendChatMessageResponse>(`${BASE}/${conversationId}/messages`, {
    method: 'POST',
    body: JSON.stringify({ content }),
    signal,
  });

export interface StreamChatCallbacks {
  readonly signal?: AbortSignal;
  readonly onUserMessage?: (message: ChatMessage) => void;
  readonly onDelta?: (delta: string) => void;
  readonly onDone?: (response: SendChatMessageResponse) => void;
}

export async function streamConversationMessage(
  conversationId: number,
  content: string,
  callbacks: StreamChatCallbacks = {},
): Promise<SendChatMessageResponse | null> {
  const response = await requestStream(
    `${BASE}/${conversationId}/messages/stream`,
    {
      method: 'POST',
      headers: { Accept: 'text/event-stream' },
      body: JSON.stringify({ content }),
      signal: callbacks.signal,
    },
    'text/event-stream',
  );

  // Fallback when a test stub returns JSON directly instead of an SSE stream.
  const contentType = response.headers.get('Content-Type') ?? '';
  if (contentType.includes('application/json')) {
    const json = (await response.json()) as SendChatMessageResponse;
    callbacks.onUserMessage?.(json.userMessage);
    callbacks.onDone?.(json);
    return json;
  }

  const reader = response.body?.getReader();
  if (!reader) {
    throw new Error('Trình duyệt không hỗ trợ đọc phản hồi trực tiếp từ máy chủ.');
  }

  const decoder = new TextDecoder('utf-8');
  let buffer = '';
  let finalResponse: SendChatMessageResponse | null = null;

  const dispatchEvent = (rawBlock: string) => {
    const lines = rawBlock.split(/\r?\n/);
    let eventName = 'message';
    const dataParts: string[] = [];

    for (const line of lines) {
      if (line.startsWith('event:')) {
        eventName = line.slice(6).trim();
      } else if (line.startsWith('data:')) {
        dataParts.push(line.slice(5).trim());
      }
    }
    if (dataParts.length === 0) {
      return;
    }
    const rawData = dataParts.join('\n');
    const parsed = JSON.parse(rawData) as Record<string, unknown>;

    if (eventName === 'user_message') {
      callbacks.onUserMessage?.(parsed as unknown as ChatMessage);
    } else if (eventName === 'delta') {
      const delta = typeof parsed.delta === 'string' ? parsed.delta : '';
      if (delta) {
        callbacks.onDelta?.(delta);
      }
    } else if (eventName === 'done') {
      finalResponse = parsed as unknown as SendChatMessageResponse;
      callbacks.onDone?.(finalResponse);
    } else if (eventName === 'error') {
      const code = typeof parsed.code === 'string' ? parsed.code : 'AI_STREAM_ERROR';
      const msg =
        typeof parsed.message === 'string'
          ? parsed.message
          : 'Không thể nhận phản hồi từ trợ lý AI.';
      throw new ApiError(502, msg, code, 'Stream Error');
    }
  };

  while (true) {
    const { value, done } = await reader.read();
    if (value) {
      buffer += decoder.decode(value, { stream: !done });
      let separatorIdx = buffer.search(/\r?\n\r?\n/);
      while (separatorIdx >= 0) {
        const block = buffer.slice(0, separatorIdx);
        const match = /\r?\n\r?\n/.exec(buffer.slice(separatorIdx));
        buffer = buffer.slice(separatorIdx + (match?.[0].length ?? 2));
        if (block.trim()) {
          dispatchEvent(block);
        }
        separatorIdx = buffer.search(/\r?\n\r?\n/);
      }
    }
    if (done) {
      if (buffer.trim()) {
        dispatchEvent(buffer);
      }
      break;
    }
  }

  return finalResponse;
}

export function mapAiChatError(err: unknown): string {
  if (err instanceof ApiError) {
    if (err.code === 'RATE_LIMITED' || err.status === 429) {
      return (
        err.message ||
        'Bạn đã đạt hạn mức sử dụng trợ lý AI trong ngày. Vui lòng thử lại vào ngày mai.'
      );
    }
    switch (err.code) {
      case 'AI_DISABLED':
        return err.message || 'Trợ lý AI đang tạm tắt bởi quản trị viên. Vui lòng thử lại sau.';
      case 'PRACTICE_ALREADY_DONE':
        return (
          err.message ||
          'Buổi luyện phỏng vấn này đã kết thúc. Hãy tạo cuộc hội thoại mới để luyện tiếp.'
        );
      case 'VALIDATION_ERROR':
        return err.message || 'Nội dung gửi lên chưa hợp lệ. Vui lòng kiểm tra lại.';
      case 'MUST_CHANGE_PASSWORD':
        return 'Bạn cần đổi mật khẩu trước khi tiếp tục.';
      default:
        break;
    }
    if (err.status === 400) {
      return err.message || 'Nội dung gửi lên chưa hợp lệ. Vui lòng kiểm tra lại.';
    }
    if (err.status === 401) {
      return 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.';
    }
    if (err.status === 403) {
      return 'Bạn không có quyền truy cập Trợ lý AI.';
    }
    if (err.status === 404) {
      return 'Không tìm thấy cuộc hội thoại hoặc tin tuyển dụng yêu cầu.';
    }
    if (err.status === 409) {
      return err.message || 'Không thể tiếp tục thao tác ở trạng thái hiện tại.';
    }
    if (err.status >= 500) {
      return err.message || 'Dịch vụ trợ lý AI đang tạm gián đoạn. Vui lòng thử lại sau.';
    }
  }
  if (err instanceof Error && err.message) {
    return err.message;
  }
  return 'Không thể kết nối đến trợ lý AI lúc này. Vui lòng thử lại.';
}
