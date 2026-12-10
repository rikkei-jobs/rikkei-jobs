import React, { useCallback, useEffect, useState } from 'react';
import { ApiError } from '../../../shared/api/auth';
import { Icon } from '../../../shared/components/Icon';
import { fetchLearningPath, generateLearningPath } from '../api/learningPath';
import type { LearningPath, LearningPathStep } from '../types';
import '../learning.css';

export interface LearningPathSectionProps {
  /** Heading level for the section title; defaults to 2 for embedded use. */
  readonly headingLevel?: 1 | 2;
}

type LoadState =
  | { kind: 'loading' }
  | { kind: 'ready'; path: LearningPath }
  | { kind: 'none' }
  | { kind: 'error'; message: string };

const STEP_STATUS_LABELS: Record<LearningPathStep['status'], string> = {
  PENDING: 'Chưa bắt đầu',
  DOING: 'Đang học',
  DONE: 'Hoàn thành',
};

const describeLoadError = (err: unknown): string | null => {
  if (err instanceof Error && err.name === 'AbortError') {
    return null;
  }
  if (err instanceof ApiError) {
    if (err.status === 404) {
      return null;
    }
    return `Không tải được lộ trình học (${err.message})`;
  }
  return 'Không thể kết nối đến máy chủ. Vui lòng thử lại.';
};

const describeGenerateError = (err: unknown): string => {
  if (err instanceof ApiError) {
    if (err.status === 404) {
      return 'Bạn chưa chọn mục tiêu nghề nghiệp. Hãy chọn vị trí mục tiêu ở mục Lộ trình trước.';
    }
    return `Không sinh được lộ trình (${err.message})`;
  }
  return 'Không thể kết nối đến máy chủ. Vui lòng thử lại.';
};

export const LearningPathSection: React.FC<LearningPathSectionProps> = ({ headingLevel = 2 }) => {
  const [state, setState] = useState<LoadState>({ kind: 'loading' });
  const [retryCount, setRetryCount] = useState(0);
  const [generating, setGenerating] = useState(false);
  const [notice, setNotice] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

  const HeadingTag = headingLevel === 1 ? 'h1' : 'h2';

  const load = useCallback(async (signal?: AbortSignal) => {
    try {
      const path = await fetchLearningPath(signal);
      setState({ kind: 'ready', path });
    } catch (err: unknown) {
      const message = describeLoadError(err);
      if (err instanceof ApiError && err.status === 404) {
        setState({ kind: 'none' });
      } else if (message) {
        setState({ kind: 'error', message });
      }
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    const run = async () => {
      setState({ kind: 'loading' });
      if (active) {
        await load(controller.signal);
      }
    };
    void run();
    return () => {
      active = false;
      controller.abort();
    };
  }, [load, retryCount]);

  const handleGenerate = async () => {
    setGenerating(true);
    setNotice(null);
    try {
      const path = await generateLearningPath();
      setState({ kind: 'ready', path });
      setNotice({
        tone: 'success',
        text: `Đã sinh lộ trình với ${path.steps.length} bước tới mục tiêu "${path.targetName}".`,
      });
    } catch (err: unknown) {
      setNotice({ tone: 'error', text: describeGenerateError(err) });
    } finally {
      setGenerating(false);
    }
  };

  const path = state.kind === 'ready' ? state.path : null;
  const readinessDelta = path ? path.currentReadiness - path.readinessAtStart : 0;

  return (
    <section className="learn-section learn-path-section" aria-labelledby="learn-path-heading">
      <div className="learn-section-head">
        <div>
          <HeadingTag id="learn-path-heading" className="learn-title">
            Lộ trình học bổ sung
          </HeadingTag>
          <p className="learn-subtitle">
            Thứ tự học các khoá còn thiếu so với mục tiêu — kỹ năng bắt buộc và thiếu nhiều điểm lên
            trước. Tiến độ từng bước được cập nhật từ ghi danh LMS.
          </p>
        </div>
        <button
          type="button"
          className="rj-btn rj-btn-primary learn-generate-btn"
          onClick={handleGenerate}
          disabled={generating || state.kind === 'loading'}
        >
          <Icon name="graduation-cap" size={16} />
          <span>{generating ? 'Đang sinh lộ trình...' : 'Sinh lộ trình từ mục tiêu'}</span>
        </button>
      </div>

      {notice && (
        <div
          className={`learn-notice learn-notice-${notice.tone}`}
          role={notice.tone === 'error' ? 'alert' : 'status'}
        >
          <Icon name={notice.tone === 'error' ? 'alert-circle' : 'check-circle'} size={18} />
          <p className="learn-notice-text">{notice.text}</p>
        </div>
      )}

      {state.kind === 'loading' && (
        <div className="learn-status" role="status" aria-busy="true" aria-live="polite">
          Đang tải lộ trình học...
        </div>
      )}

      {state.kind === 'error' && (
        <div className="learn-status learn-status-error" role="alert">
          <Icon name="alert-circle" size={20} />
          <p className="learn-status-message">{state.message}</p>
          <button
            type="button"
            className="rj-btn rj-btn-primary learn-retry-btn"
            onClick={() => setRetryCount((count) => count + 1)}
          >
            <Icon name="refresh" size={16} />
            <span>Thử lại</span>
          </button>
        </div>
      )}

      {state.kind === 'none' && (
        <div className="learn-status">
          <p className="learn-status-message">
            Bạn chưa có lộ trình học bổ sung. Hãy sinh lộ trình từ mục tiêu đã chọn để xem thứ tự
            các khoá cần học.
          </p>
        </div>
      )}

      {path && (
        <>
          <div className="learn-path-summary">
            <div className="learn-path-summary-main">
              <span className="learn-path-target">
                Mục tiêu: <strong>{path.targetName}</strong>
                {path.targetCode ? ` (${path.targetCode})` : ''}
              </span>
              <div
                className="learn-path-progress-track"
                role="progressbar"
                aria-valuenow={path.completionPercent}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label={`Hoàn thành ${path.completionPercent}% lộ trình`}
              >
                <span
                  className="learn-path-progress-fill"
                  style={{ width: `${path.completionPercent}%` }}
                />
              </div>
              <span className="learn-path-completion">
                Đã hoàn thành {path.completionPercent}% lộ trình
              </span>
            </div>
            <dl className="learn-path-readiness">
              <div>
                <dt>Mức sẵn sàng lúc tạo</dt>
                <dd>{path.readinessAtStart}%</dd>
              </div>
              <div>
                <dt>Mức sẵn sàng hiện tại</dt>
                <dd>
                  {path.currentReadiness}%
                  {readinessDelta > 0 ? (
                    <span className="learn-path-delta"> (+{readinessDelta})</span>
                  ) : null}
                </dd>
              </div>
            </dl>
          </div>

          {path.steps.length === 0 ? (
            <div className="learn-status">
              Lộ trình chưa có bước học nào. Hãy kiểm tra lại khoảng thiếu hụt của mục tiêu.
            </div>
          ) : (
            <ol className="learn-path-steps">
              {path.steps.map((step) => (
                <li
                  key={step.stepOrder}
                  className={`learn-path-step learn-path-step-${step.status.toLowerCase()}`}
                >
                  <span className="learn-path-step-order" aria-hidden="true">
                    {step.stepOrder}
                  </span>
                  <div className="learn-path-step-main">
                    <span className="learn-path-step-course">{step.courseName}</span>
                    <span className="learn-path-step-meta">
                      {step.skillName} ({step.skillCode})
                      {step.gapAtStart != null ? ` · Thiếu ${step.gapAtStart} điểm` : ''}
                    </span>
                    <span className="learn-path-step-id">{step.lmsCourseId}</span>
                  </div>
                  <div className="learn-path-step-side">
                    <span
                      className={`learn-status-chip learn-path-chip-${step.status.toLowerCase()}`}
                    >
                      {STEP_STATUS_LABELS[step.status] ?? step.status}
                    </span>
                    {step.status === 'DOING' && (
                      <span className="learn-path-step-progress">Đang học {step.progress}%</span>
                    )}
                    {step.status === 'DONE' && step.doneAt && (
                      <span className="learn-path-step-done">
                        Hoàn thành {new Date(step.doneAt).toLocaleDateString('vi-VN')}
                      </span>
                    )}
                  </div>
                </li>
              ))}
            </ol>
          )}
        </>
      )}
    </section>
  );
};
