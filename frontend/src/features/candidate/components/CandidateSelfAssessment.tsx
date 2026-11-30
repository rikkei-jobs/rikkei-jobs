import React, { useEffect, useState } from 'react';

import { fetchSelfAssessmentTemplate, submitSelfAssessment } from '../api/selfAssessment';

import type { SelfAssessmentTemplate } from '../types/selfAssessment';

interface CandidateSelfAssessmentProps {
  readonly onSubmitted: () => void;
}

export const CandidateSelfAssessment: React.FC<CandidateSelfAssessmentProps> = ({
  onSubmitted,
}) => {
  const [template, setTemplate] = useState<SelfAssessmentTemplate | null>(null);

  const [scores, setScores] = useState<Record<number, number>>({});
  const [notes, setNotes] = useState<Record<number, string>>({});

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [retryCount, setRetryCount] = useState(0);

  useEffect(() => {
    const controller = new AbortController();

    const load = async () => {
      setLoading(true);
      setError(null);

      try {
        const result = await fetchSelfAssessmentTemplate(controller.signal);

        if (controller.signal.aborted) {
          return;
        }

        setTemplate(result);

        const initialScores: Record<number, number> = {};
        const initialNotes: Record<number, string> = {};

        result.criteria.forEach((criterion) => {
          initialScores[criterion.skillId] = 0;
          initialNotes[criterion.skillId] = '';
        });

        setScores(initialScores);
        setNotes(initialNotes);
      } catch (err: unknown) {
        if (!controller.signal.aborted) {
          setError(err instanceof Error ? err.message : 'Không thể tải mẫu tự đánh giá.');
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    };

    void load();

    return () => controller.abort();
  }, [retryCount]);

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (!template || submitting || template.criteria.length === 0) {
      return;
    }

    const confirmed = window.confirm(
      'Sau khi gửi, bạn sẽ không thể chỉnh sửa phiếu tự đánh giá. Bạn có chắc chắn muốn gửi?',
    );

    if (!confirmed) {
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      await submitSelfAssessment({
        templateId: template.templateId,
        scores: template.criteria.map((criterion) => ({
          skillId: criterion.skillId,
          score: scores[criterion.skillId] ?? 0,
          note: notes[criterion.skillId] ?? '',
        })),
      });

      onSubmitted();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Không thể gửi phiếu tự đánh giá.');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="csa-status" role="status">
        Đang tải mẫu tự đánh giá...
      </div>
    );
  }

  if (error && !template) {
    return (
      <div className="csa-status csa-status-error" role="alert">
        <p>{error}</p>

        <button
          type="button"
          className="csa-button"
          onClick={() => setRetryCount((count) => count + 1)}
        >
          Thử lại
        </button>
      </div>
    );
  }

  if (!template) {
    return null;
  }

  return (
    <div className="csa-self-assessment">
      <div className="csa-template-info">
        <h3>{template.templateName}</h3>
        <p>{template.position}</p>
        <p>Đánh giá từng kỹ năng theo thang điểm từ 0 đến 100.</p>
      </div>

      {template.criteria.length === 0 ? (
        <div className="csa-empty">Mẫu tự đánh giá chưa có kỹ năng nào.</div>
      ) : (
        <form className="csa-self-form" onSubmit={handleSubmit}>
          {template.criteria.map((criterion) => {
            const score = scores[criterion.skillId] ?? 0;

            return (
              <article className="csa-self-card" key={criterion.skillId}>
                <div className="csa-self-card-header">
                  <div>
                    <h3>{criterion.skillName}</h3>
                    <span>{criterion.skillCode}</span>
                  </div>

                  <strong>{score}/100</strong>
                </div>

                {criterion.description && (
                  <p className="csa-self-description">{criterion.description}</p>
                )}

                <label className="csa-field-label" htmlFor={`self-score-${criterion.skillId}`}>
                  Mức độ thành thạo
                </label>

                <input
                  id={`self-score-${criterion.skillId}`}
                  className="csa-range"
                  type="range"
                  min={0}
                  max={100}
                  step={1}
                  value={score}
                  disabled={submitting}
                  onChange={(event) => {
                    setScores((current) => ({
                      ...current,
                      [criterion.skillId]: Number(event.target.value),
                    }));
                  }}
                />

                <div className="csa-range-labels">
                  <span>0 - Chưa biết</span>
                  <span>100 - Thành thạo</span>
                </div>

                <label className="csa-field-label" htmlFor={`self-note-${criterion.skillId}`}>
                  Ghi chú
                </label>

                <textarea
                  id={`self-note-${criterion.skillId}`}
                  className="csa-note"
                  rows={3}
                  value={notes[criterion.skillId] ?? ''}
                  placeholder="Mô tả kinh nghiệm và khả năng của bạn..."
                  disabled={submitting}
                  onChange={(event) => {
                    setNotes((current) => ({
                      ...current,
                      [criterion.skillId]: event.target.value,
                    }));
                  }}
                />
              </article>
            );
          })}

          {error && (
            <div className="csa-status csa-status-error" role="alert">
              {error}
            </div>
          )}

          <div className="csa-submit-area">
            <p>
              Bạn chỉ được gửi một phiếu trong mỗi 7 ngày. Sau khi gửi, phiếu không thể chỉnh sửa.
            </p>

            <button type="submit" className="csa-button csa-button-primary" disabled={submitting}>
              {submitting ? 'Đang gửi...' : 'Gửi đánh giá'}
            </button>
          </div>
        </form>
      )}
    </div>
  );
};
