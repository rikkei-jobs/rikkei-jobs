import React, { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ErrorState } from '../../../shared/components/ErrorState';
import { Icon } from '../../../shared/components/Icon';
import { ListSkeleton } from '../../../shared/components/ListSkeleton';
import { PageHeader } from '../../../shared/components/PageHeader';
import { SectionTitle } from '../../../shared/components/SectionTitle';
import {
  fetchInterviewPractice,
  finishInterviewPractice,
  mapInterviewPracticeError,
  submitInterviewAnswer,
} from './api';
import type { InterviewPractice, InterviewPracticeQuestion } from './types';

function formatScore(value: number): string {
  return String(Number(value.toFixed(2)));
}

function questionTypeLabel(type: InterviewPracticeQuestion['type']): string {
  return type === 'TECH' ? 'Kỹ thuật' : 'Hành vi';
}

export const InterviewPracticeSessionPage: React.FC = () => {
  const { practiceId: practiceIdParam } = useParams<{ practiceId: string }>();
  const practiceId = Number(practiceIdParam);
  const validId = Number.isInteger(practiceId) && practiceId > 0;

  const [practice, setPractice] = useState<InterviewPractice | null>(null);
  const [loadState, setLoadState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [loadError, setLoadError] = useState('');
  const [reloadSeq, setReloadSeq] = useState(0);
  const [answerText, setAnswerText] = useState('');
  const [answerError, setAnswerError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [finishBusy, setFinishBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    if (!validId) {
      return undefined;
    }
    const controller = new AbortController();
    const run = async () => {
      setLoadState('loading');
      setLoadError('');
      try {
        const data = await fetchInterviewPractice(practiceId, controller.signal);
        if (!controller.signal.aborted) {
          setPractice(data);
          setLoadState('ready');
          setAnswerText('');
          setAnswerError(null);
          setActionError(null);
        }
      } catch (err: unknown) {
        if (controller.signal.aborted) {
          return;
        }
        setLoadState('error');
        setLoadError(
          mapInterviewPracticeError(err) || 'Không thể tải bài luyện phỏng vấn. Vui lòng thử lại.',
        );
      }
    };
    void run();
    return () => controller.abort();
  }, [practiceId, validId, reloadSeq]);

  const questions = useMemo(
    () => (practice ? [...practice.questions].sort((a, b) => a.qOrder - b.qOrder) : []),
    [practice],
  );
  const activeQuestion =
    practice && practice.status === 'IN_PROGRESS'
      ? (questions.find((question) => question.score === null || question.answer === null) ?? null)
      : null;
  const answeredCount = questions.filter((question) => question.score !== null).length;
  const effectiveLoadState = validId ? loadState : 'error';
  const effectiveLoadError = validId ? loadError : 'Bài luyện phỏng vấn không hợp lệ.';

  const handleSubmitAnswer = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!practice || !activeQuestion || submitting) {
      return;
    }
    const trimmed = answerText.trim();
    if (!trimmed) {
      setAnswerError('Vui lòng nhập câu trả lời trước khi gửi.');
      return;
    }
    setSubmitting(true);
    setAnswerError(null);
    setActionError(null);
    try {
      const updated = await submitInterviewAnswer(practice.id, activeQuestion.id, trimmed);
      setPractice((prev) =>
        prev
          ? {
              ...prev,
              questions: prev.questions.map((question) =>
                question.id === updated.id ? updated : question,
              ),
            }
          : prev,
      );
      setAnswerText('');
    } catch (err: unknown) {
      setAnswerError(
        mapInterviewPracticeError(err) || 'Không thể gửi câu trả lời. Vui lòng thử lại.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleFinish = async () => {
    if (!practice || finishBusy) {
      return;
    }
    setFinishBusy(true);
    setActionError(null);
    try {
      const done = await finishInterviewPractice(practice.id);
      setPractice(done);
    } catch (err: unknown) {
      setActionError(
        mapInterviewPracticeError(err) || 'Không thể kết thúc bài luyện phỏng vấn. Vui lòng thử lại.',
      );
    } finally {
      setFinishBusy(false);
    }
  };

  return (
    <section className="rj-page rj-stack-lg" aria-label="Luyện phỏng vấn với AI">
      <PageHeader
        headingLevel={1}
        title="Luyện phỏng vấn với AI"
        subtitle="Trả lời lần lượt từng câu hỏi để nhận điểm, nhận xét và gợi ý câu trả lời tốt hơn."
        actions={
          <Link to="/candidate/interview-practice" className="rj-btn rj-btn-secondary">
            <Icon name="arrow-left" size={16} aria-hidden />
            <span>Danh sách lịch sử</span>
          </Link>
        }
      />

      {effectiveLoadState === 'loading' && (
        <ListSkeleton variant="card" count={2} label="Đang tải bài luyện phỏng vấn" />
      )}

      {effectiveLoadState === 'error' && (
        <ErrorState
          headingLevel={2}
          title="Không thể tải bài luyện phỏng vấn"
          message={effectiveLoadError}
          onRetry={() => setReloadSeq((seq) => seq + 1)}
        />
      )}

      {effectiveLoadState === 'ready' && practice && (
        <>
          {actionError && (
            <div className="rj-alert rj-alert-danger" role="alert">
              <Icon name="alert-circle" size={16} aria-hidden />
              <span>
                <strong className="rj-error-state-prefix">Lỗi:</strong> {actionError}
              </span>
            </div>
          )}

          <section
            className="rj-surface-card rj-stack-md"
            aria-labelledby="interview-practice-summary-heading"
          >
            <div className="rj-row-between">
              <div className="rj-min-w-0">
                <p className="rj-page-header-kicker">{practice.companyName}</p>
                <h2 id="interview-practice-summary-heading" className="rj-section-title-heading">
                  {practice.jobTitle}
                </h2>
              </div>
              <span
                className={
                  practice.status === 'DONE'
                    ? 'rj-badge rj-badge-success'
                    : 'rj-badge rj-badge-warning'
                }
              >
                <Icon
                  name={practice.status === 'DONE' ? 'check-circle' : 'clock'}
                  size={14}
                  aria-hidden
                />
                <span>{practice.status === 'DONE' ? 'Hoàn thành' : 'Đang làm'}</span>
              </span>
            </div>

            <div className="rj-row">
              <span className="rj-badge rj-badge-neutral rj-tabular-nums">
                Đã trả lời {answeredCount}/{questions.length} câu
              </span>
              {practice.overallScore !== null && (
                <span className="rj-badge rj-badge-success rj-tabular-nums">
                  Điểm trung bình: {formatScore(practice.overallScore)}/10
                </span>
              )}
            </div>

            {practice.status === 'DONE' && practice.summary && (
              <div className="rj-alert rj-alert-success" role="status">
                <Icon name="check-circle" size={18} aria-hidden />
                <span>{practice.summary}</span>
              </div>
            )}

            {practice.status === 'IN_PROGRESS' && activeQuestion === null && (
              <div className="rj-row">
                <button
                  type="button"
                  className="rj-btn rj-btn-primary"
                  onClick={() => void handleFinish()}
                  disabled={finishBusy}
                >
                  <Icon
                    name={finishBusy ? 'spinner' : 'check-circle'}
                    size={16}
                    className={finishBusy ? 'rj-spin' : undefined}
                    aria-hidden
                  />
                  <span>{finishBusy ? 'Đang tổng kết...' : 'Xem kết quả cuối'}</span>
                </button>
              </div>
            )}
          </section>

          <section className="rj-stack-md" aria-labelledby="interview-practice-questions-heading">
            <SectionTitle
              id="interview-practice-questions-heading"
              title={practice.status === 'DONE' ? 'Kết quả từng câu hỏi' : 'Câu hỏi phỏng vấn'}
              subtitle="Mỗi câu được chấm 0-10 theo 3 tiêu chí đúng, đủ, rõ ràng kèm nhận xét và gợi ý."
            />

            {questions.map((question) => {
              const answered = question.score !== null;
              const isActive = activeQuestion?.id === question.id;
              const answerFieldId = `interview-practice-answer-${question.id}`;
              const answerErrorId = `interview-practice-answer-error-${question.id}`;
              return (
                <article
                  key={question.id}
                  className="rj-surface-card rj-stack-sm"
                  aria-label={`Câu ${question.qOrder}`}
                >
                  <header className="rj-row-between">
                    <div className="rj-row">
                      <strong>Câu {question.qOrder}</strong>
                      <span className="rj-badge rj-badge-neutral">
                        <Icon
                          name={question.type === 'TECH' ? 'file-check' : 'network'}
                          size={14}
                          aria-hidden
                        />
                        <span>{questionTypeLabel(question.type)}</span>
                      </span>
                    </div>
                    {answered ? (
                      <span
                        className={`rj-badge rj-tabular-nums ${
                          (question.score ?? 0) < 5
                            ? 'rj-badge-error'
                            : (question.score ?? 0) < 7
                              ? 'rj-badge-warning'
                              : 'rj-badge-success'
                        }`}
                      >
                        {formatScore(question.score ?? 0)}/10
                      </span>
                    ) : isActive ? (
                      <span className="rj-badge rj-badge-brand">Đang trả lời</span>
                    ) : (
                      <span className="rj-badge rj-badge-neutral">Chưa trả lời</span>
                    )}
                  </header>

                  <p className="rj-mb-0">{question.question}</p>

                  {answered && (
                    <div className="rj-stack-xs">
                      <p className="rj-mb-0">
                        <strong>Câu trả lời của bạn:</strong> {question.answer}
                      </p>
                      {question.feedback && (
                        <p className="rj-mb-0">
                          <strong>Nhận xét:</strong> {question.feedback}
                        </p>
                      )}
                      {question.suggestion && (
                        <p className="rj-mb-0">
                          <strong>
                            {(question.score ?? 0) < 5
                              ? 'Đáp án tham khảo đúng & Gợi ý sửa:'
                              : 'Gợi ý câu trả lời tốt hơn:'}
                          </strong>{' '}
                          {question.suggestion}
                        </p>
                      )}
                    </div>
                  )}

                  {!answered && isActive && (
                    <form className="rj-stack-sm" onSubmit={handleSubmitAnswer} noValidate>
                      <div className="rj-form-group">
                        <label htmlFor={answerFieldId} className="rj-label">
                          Câu trả lời của bạn
                        </label>
                        <textarea
                          id={answerFieldId}
                          className="rj-input"
                          rows={5}
                          value={answerText}
                          onChange={(event) => {
                            setAnswerText(event.target.value);
                            if (answerError) {
                              setAnswerError(null);
                            }
                          }}
                          disabled={submitting}
                          placeholder="Trình bày câu trả lời của bạn..."
                          aria-invalid={answerError ? 'true' : undefined}
                          aria-describedby={answerError ? answerErrorId : undefined}
                        />
                        {answerError && (
                          <p id={answerErrorId} className="rj-field-error" role="alert">
                            <Icon name="alert-circle" size={14} aria-hidden />
                            <span>{answerError}</span>
                          </p>
                        )}
                      </div>
                      <div className="rj-row">
                        <button
                          type="submit"
                          className="rj-btn rj-btn-primary"
                          disabled={submitting}
                        >
                          <Icon
                            name={submitting ? 'spinner' : 'send'}
                            size={16}
                            className={submitting ? 'rj-spin' : undefined}
                            aria-hidden
                          />
                          <span>{submitting ? 'Đang chấm điểm...' : 'Gửi câu trả lời'}</span>
                        </button>
                      </div>
                    </form>
                  )}

                  {!answered && !isActive && (
                    <p className="rj-form-hint">
                      Hoàn thành câu trả lời trước để tiếp tục câu này.
                    </p>
                  )}
                </article>
              );
            })}
          </section>
        </>
      )}
    </section>
  );
};

export default InterviewPracticeSessionPage;
