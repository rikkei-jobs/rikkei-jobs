import React, { useState } from 'react';
import { Icon } from '../../../../shared/components/Icon';
import type { Education, EducationPayload } from '../../api/profileTypes';

export interface EducationSectionProps {
  readonly items: readonly Education[];
  readonly busy: boolean;
  readonly error: string | null;
  readonly onCreate: (payload: EducationPayload) => void;
  readonly onUpdate: (id: number, payload: EducationPayload) => void;
  readonly onDelete: (id: number) => void;
}

interface FormState {
  school: string;
  major: string;
  fromDate: string;
  toDate: string;
  gpa: string;
  note: string;
}

const EMPTY_FORM: FormState = {
  school: '',
  major: '',
  fromDate: '',
  toDate: '',
  gpa: '',
  note: '',
};

const toPayload = (form: FormState): EducationPayload => ({
  school: form.school.trim(),
  major: form.major.trim() || null,
  fromDate: form.fromDate || null,
  toDate: form.toDate || null,
  gpa: form.gpa.trim() ? Number(form.gpa) : null,
  note: form.note.trim() || null,
});

/** HS-02 "Học vấn" block: inline list with add/edit/delete. */
export const EducationSection: React.FC<EducationSectionProps> = ({
  items,
  busy,
  error,
  onCreate,
  onUpdate,
  onDelete,
}) => {
  const [editingId, setEditingId] = useState<number | 'new' | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [formError, setFormError] = useState<string | null>(null);

  const startCreate = () => {
    setEditingId('new');
    setForm(EMPTY_FORM);
    setFormError(null);
  };

  const startEdit = (item: Education) => {
    setEditingId(item.id);
    setForm({
      school: item.school,
      major: item.major ?? '',
      fromDate: item.fromDate ?? '',
      toDate: item.toDate ?? '',
      gpa: item.gpa === null ? '' : String(item.gpa),
      note: item.note ?? '',
    });
    setFormError(null);
  };

  const cancel = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setFormError(null);
  };

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!form.school.trim()) {
      setFormError('Tên trường không được để trống');
      return;
    }
    if (form.fromDate && form.toDate && form.toDate < form.fromDate) {
      setFormError('Ngày kết thúc phải sau hoặc bằng ngày bắt đầu');
      return;
    }
    if (form.gpa.trim()) {
      const gpa = Number(form.gpa);
      if (Number.isNaN(gpa) || gpa < 0 || gpa > 10) {
        setFormError('Điểm trung bình phải nằm trong khoảng 0 đến 10');
        return;
      }
    }
    const payload = toPayload(form);
    if (editingId === 'new') {
      onCreate(payload);
    } else if (typeof editingId === 'number') {
      onUpdate(editingId, payload);
    }
    cancel();
  };

  return (
    <section className="hs02-card" aria-labelledby="hs02-education-heading">
      <header className="hs02-card-head">
        <h2 id="hs02-education-heading" className="hs02-card-title">
          Học vấn
        </h2>
        {editingId === null ? (
          <button type="button" className="rj-btn rj-btn-secondary" onClick={startCreate} disabled={busy}>
            <Icon name="pencil" size={16} aria-hidden />
            Thêm học vấn
          </button>
        ) : null}
      </header>

      {items.length === 0 && editingId === null ? (
        <p className="hs02-empty">Chưa có thông tin học vấn.</p>
      ) : null}

      <ul className="hs02-list">
        {items.map((item) => (
          <li key={item.id} className="hs02-list-item">
            <div>
              <p className="hs02-item-title">{item.school}</p>
              <p className="hs02-item-meta">
                {[item.major, formatRange(item.fromDate, item.toDate), item.gpa !== null ? `GPA ${item.gpa}` : null]
                  .filter(Boolean)
                  .join(' · ') || 'Chưa cập nhật'}
              </p>
              {item.note ? <p className="hs02-item-note">{item.note}</p> : null}
            </div>
            <div className="hs02-item-actions">
              <button
                type="button"
                className="rj-btn rj-btn-ghost"
                onClick={() => startEdit(item)}
                disabled={busy}
                aria-label={`Sửa học vấn ${item.school}`}
              >
                Sửa
              </button>
              <button
                type="button"
                className="rj-btn rj-btn-ghost"
                onClick={() => onDelete(item.id)}
                disabled={busy}
                aria-label={`Xoá học vấn ${item.school}`}
              >
                Xoá
              </button>
            </div>
          </li>
        ))}
      </ul>

      {editingId !== null ? (
        <form className="hs02-form hs02-form-inline" onSubmit={submit} noValidate>
          <div className="hs02-field hs02-field-wide">
            <label htmlFor="hs02-edu-school">Trường</label>
            <input
              id="hs02-edu-school"
              className="rj-input"
              value={form.school}
              onChange={(event) => setForm({ ...form, school: event.target.value })}
              aria-invalid={formError && !form.school.trim() ? 'true' : undefined}
            />
          </div>
          <div className="hs02-field">
            <label htmlFor="hs02-edu-major">Chuyên ngành</label>
            <input
              id="hs02-edu-major"
              className="rj-input"
              value={form.major}
              onChange={(event) => setForm({ ...form, major: event.target.value })}
            />
          </div>
          <div className="hs02-field">
            <label htmlFor="hs02-edu-gpa">GPA (0-10)</label>
            <input
              id="hs02-edu-gpa"
              className="rj-input"
              inputMode="decimal"
              value={form.gpa}
              onChange={(event) => setForm({ ...form, gpa: event.target.value })}
            />
          </div>
          <div className="hs02-field">
            <label htmlFor="hs02-edu-from">Từ ngày</label>
            <input
              id="hs02-edu-from"
              className="rj-input"
              type="date"
              value={form.fromDate}
              onChange={(event) => setForm({ ...form, fromDate: event.target.value })}
            />
          </div>
          <div className="hs02-field">
            <label htmlFor="hs02-edu-to">Đến ngày</label>
            <input
              id="hs02-edu-to"
              className="rj-input"
              type="date"
              value={form.toDate}
              onChange={(event) => setForm({ ...form, toDate: event.target.value })}
            />
          </div>
          <div className="hs02-field hs02-field-wide">
            <label htmlFor="hs02-edu-note">Ghi chú</label>
            <input
              id="hs02-edu-note"
              className="rj-input"
              value={form.note}
              onChange={(event) => setForm({ ...form, note: event.target.value })}
            />
          </div>

          {formError ? (
            <p className="hs02-alert" role="alert">
              {formError}
            </p>
          ) : null}

          <div className="hs02-actions hs02-field-wide">
            <button type="submit" className="rj-btn rj-btn-primary" disabled={busy}>
              Lưu
            </button>
            <button type="button" className="rj-btn rj-btn-secondary" onClick={cancel} disabled={busy}>
              Huỷ
            </button>
          </div>
        </form>
      ) : null}

      {error ? (
        <p className="hs02-alert" role="alert">
          {error}
        </p>
      ) : null}
    </section>
  );
};

function formatRange(from: string | null, to: string | null): string | null {
  if (!from && !to) {
    return null;
  }
  return `${from ? formatYear(from) : '?'} - ${to ? formatYear(to) : 'hiện tại'}`;
}

function formatYear(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? iso : String(date.getFullYear());
}
