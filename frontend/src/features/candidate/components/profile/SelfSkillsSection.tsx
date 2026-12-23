import React, { useMemo, useRef, useState } from 'react';
import { EmptyState } from '../../../../shared/components/EmptyState';
import { Icon } from '../../../../shared/components/Icon';
import { SectionTitle } from '../../../../shared/components/SectionTitle';
import type { SkillProfileItem } from '../../api/skillProfile';
import type { SelfSkillPayload } from '../../api/profileTypes';

export interface SelfSkillsSectionProps {
  readonly items: readonly SkillProfileItem[];
  readonly busy: boolean;
  readonly error: string | null;
  readonly onSave: (payload: readonly SelfSkillPayload[]) => Promise<boolean> | void;
}

interface DraftRow {
  readonly skillId: number;
  readonly code: string;
  readonly name: string;
  readonly verifiedScore: number | null;
  score: string;
}

const VALID_DECIMAL_PATTERN = /^\d+(\.\d+)?$/;

/** HS-02 "Kỹ năng tự đánh giá" block: verified rows stay read-only, self rows are editable. */
export const SelfSkillsSection: React.FC<SelfSkillsSectionProps> = ({
  items,
  busy,
  error,
  onSave,
}) => {
  const [draft, setDraft] = useState<readonly DraftRow[] | null>(null);
  const [errors, setErrors] = useState<Record<number, string>>({});
  const inputRefs = useRef<Record<number, HTMLInputElement | null>>({});

  const rows = useMemo<readonly DraftRow[]>(
    () =>
      draft ??
      items.map((item) => ({
        skillId: item.skill.id,
        code: item.skill.code,
        name: item.skill.name,
        verifiedScore: item.verifiedScore,
        score: item.selfScore === null ? '' : String(item.selfScore),
      })),
    [draft, items],
  );

  const startEdit = () => {
    setErrors({});
    setDraft(
      items.map((item) => ({
        skillId: item.skill.id,
        code: item.skill.code,
        name: item.skill.name,
        verifiedScore: item.verifiedScore,
        score: item.selfScore === null ? '' : String(item.selfScore),
      })),
    );
  };

  const updateScore = (skillId: number, value: string) => {
    setDraft((current) =>
      (current ?? []).map((row) => (row.skillId === skillId ? { ...row, score: value } : row)),
    );
    setErrors((current) => {
      if (!(skillId in current)) {
        return current;
      }
      const next = { ...current };
      delete next[skillId];
      return next;
    });
  };

  const cancel = () => {
    setDraft(null);
    setErrors({});
  };

  const save = async () => {
    const nextErrors: Record<number, string> = {};
    const payload: SelfSkillPayload[] = [];
    let firstInvalidSkillId: number | null = null;

    for (const row of rows) {
      const trimmed = row.score.trim();
      if (trimmed === '') {
        continue;
      }
      const parsed = Number(trimmed);
      if (
        !VALID_DECIMAL_PATTERN.test(trimmed) ||
        !Number.isFinite(parsed) ||
        parsed < 0 ||
        parsed > 100
      ) {
        nextErrors[row.skillId] = 'Điểm tự đánh giá phải nằm trong khoảng 0 đến 100.';
        if (firstInvalidSkillId === null) {
          firstInvalidSkillId = row.skillId;
        }
        continue;
      }
      payload.push({ skillId: row.skillId, selfScore: parsed });
    }

    setErrors(nextErrors);
    if (firstInvalidSkillId !== null) {
      inputRefs.current[firstInvalidSkillId]?.focus();
      return;
    }

    const ok = await onSave(payload);
    if (ok !== false) {
      setDraft(null);
      setErrors({});
    }
  };

  return (
    <section className="rj-surface-card rj-stack-md" aria-labelledby="hs02-self-skills-heading">
      <SectionTitle
        id="hs02-self-skills-heading"
        title="Kỹ năng tự đánh giá"
        count={rows.length}
        actions={
          draft === null ? (
            <button
              type="button"
              className="rj-btn rj-btn-secondary rj-btn-sm"
              onClick={startEdit}
              disabled={busy}
            >
              <Icon name="pencil" size={16} aria-hidden />
              Cập nhật điểm tự đánh giá
            </button>
          ) : undefined
        }
      />

      {rows.length === 0 ? (
        <EmptyState compact headingLevel={3} title="Chưa có kỹ năng nào trong hồ sơ." />
      ) : (
        <ul className="rj-list-reset rj-stack-2">
          {rows.map((row) => {
            const fieldError = errors[row.skillId];
            const errorId = `hs02-skill-error-${row.skillId}`;
            return (
              <li
                key={row.skillId}
                className="rj-surface-card--inset rj-row-between"
              >
                <div className="rj-row">
                  <strong>{row.name}</strong>
                  <span className="rj-mono rj-form-hint">{row.code}</span>
                </div>
                <div className="rj-stack-xs">
                  <div className="rj-row">
                    <span className="rj-badge rj-badge-success rj-tabular-nums">
                      Đã xác thực {row.verifiedScore === null ? '—' : Math.round(row.verifiedScore)}
                    </span>
                    {draft === null ? (
                      <span className="rj-badge rj-badge-warning rj-tabular-nums">
                        Tự khai {row.score === '' ? '—' : Math.round(Number(row.score))}
                      </span>
                    ) : (
                      <label className="rj-row">
                        <span className="rj-form-hint">Tự khai</span>
                        <input
                          ref={(el) => {
                            inputRefs.current[row.skillId] = el;
                          }}
                          className="rj-input hs-score-input"
                          inputMode="decimal"
                          value={row.score}
                          onChange={(event) => updateScore(row.skillId, event.target.value)}
                          aria-label={`Điểm tự đánh giá cho ${row.name}`}
                          aria-invalid={fieldError ? 'true' : undefined}
                          aria-describedby={fieldError ? errorId : undefined}
                        />
                      </label>
                    )}
                  </div>
                  {fieldError ? (
                    <p id={errorId} className="rj-field-error" role="alert">
                      {fieldError}
                    </p>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {error ? (
        <p className="rj-alert rj-alert-danger" role="alert">
          {error}
        </p>
      ) : null}

      {draft !== null ? (
        <div className="rj-row">
          <button
            type="button"
            className="rj-btn rj-btn-primary"
            onClick={() => void save()}
            disabled={busy}
          >
            Lưu kỹ năng tự đánh giá
          </button>
          <button
            type="button"
            className="rj-btn rj-btn-secondary"
            onClick={cancel}
            disabled={busy}
          >
            Huỷ
          </button>
        </div>
      ) : null}
    </section>
  );
};
