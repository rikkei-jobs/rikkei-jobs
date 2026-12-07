import React, { useMemo, useState } from 'react';
import { Icon } from '../../../../shared/components/Icon';
import type { SkillProfileItem } from '../../api/skillProfile';
import type { SelfSkillPayload } from '../../api/profileTypes';

export interface SelfSkillsSectionProps {
  readonly items: readonly SkillProfileItem[];
  readonly busy: boolean;
  readonly error: string | null;
  readonly onSave: (payload: readonly SelfSkillPayload[]) => void;
}

interface DraftRow {
  readonly skillId: number;
  readonly code: string;
  readonly name: string;
  readonly verifiedScore: number | null;
  score: string;
}

/** HS-02 "Kỹ năng tự đánh giá" block: verified rows stay read-only, self rows are editable. */
export const SelfSkillsSection: React.FC<SelfSkillsSectionProps> = ({
  items,
  busy,
  error,
  onSave,
}) => {
  const [draft, setDraft] = useState<readonly DraftRow[] | null>(null);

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
  };

  const cancel = () => setDraft(null);

  const save = () => {
    const payload: SelfSkillPayload[] = [];
    for (const row of rows) {
      if (row.score.trim() === '') {
        continue;
      }
      const parsed = Number(row.score);
      if (Number.isNaN(parsed) || parsed < 0 || parsed > 100) {
        return;
      }
      payload.push({ skillId: row.skillId, selfScore: parsed });
    }
    onSave(payload);
    setDraft(null);
  };

  const invalid = rows.some((row) => {
    if (row.score.trim() === '') {
      return false;
    }
    const parsed = Number(row.score);
    return Number.isNaN(parsed) || parsed < 0 || parsed > 100;
  });

  return (
    <section className="hs02-card" aria-labelledby="hs02-self-skills-heading">
      <header className="hs02-card-head">
        <h2 id="hs02-self-skills-heading" className="hs02-card-title">
          Kỹ năng tự đánh giá
        </h2>
        {draft === null ? (
          <button type="button" className="rj-btn rj-btn-secondary" onClick={startEdit} disabled={busy}>
            <Icon name="pencil" size={16} aria-hidden />
            Cập nhật điểm tự đánh giá
          </button>
        ) : null}
      </header>

      {rows.length === 0 ? (
        <p className="hs02-empty">Chưa có kỹ năng nào trong hồ sơ.</p>
      ) : (
        <ul className="hs02-skill-list">
          {rows.map((row) => (
            <li key={row.skillId} className="hs02-skill-row">
              <div className="hs02-skill-name">
                <span>{row.name}</span>
                <span className="hs02-skill-code">{row.code}</span>
              </div>
              <div className="hs02-skill-scores">
                <span className="hs02-badge hs02-badge-verified">
                  Đã xác thực {row.verifiedScore === null ? '—' : Math.round(row.verifiedScore)}
                </span>
                {draft === null ? (
                  <span className="hs02-badge hs02-badge-self">
                    Tự khai {row.score === '' ? '—' : Math.round(Number(row.score))}
                  </span>
                ) : (
                  <label className="hs02-skill-input">
                    <span>Tự khai</span>
                    <input
                      className="rj-input"
                      inputMode="decimal"
                      value={row.score}
                      onChange={(event) => updateScore(row.skillId, event.target.value)}
                      aria-label={`Điểm tự đánh giá cho ${row.name}`}
                    />
                  </label>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}

      {invalid ? (
        <p className="hs02-alert" role="alert">
          Điểm tự đánh giá phải nằm trong khoảng 0 đến 100.
        </p>
      ) : null}

      {error ? (
        <p className="hs02-alert" role="alert">
          {error}
        </p>
      ) : null}

      {draft !== null ? (
        <div className="hs02-actions">
          <button type="button" className="rj-btn rj-btn-primary" onClick={save} disabled={busy || invalid}>
            Lưu kỹ năng tự đánh giá
          </button>
          <button type="button" className="rj-btn rj-btn-secondary" onClick={cancel} disabled={busy}>
            Huỷ
          </button>
        </div>
      ) : null}
    </section>
  );
};
