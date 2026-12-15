import React, { useRef, useState } from 'react';
import { Icon } from '../../../../shared/components/Icon';
import { HTTP_URL_PATTERN } from '../../api/portfolioApi';
import type { PortfolioProject, PortfolioProjectPayload } from '../../api/portfolioTypes';

export interface PortfolioFormProps {
  readonly initial?: PortfolioProject | null;
  readonly busy: boolean;
  readonly onCancel: () => void;
  readonly onSubmit: (payload: PortfolioProjectPayload) => void;
}

interface FormState {
  name: string;
  role: string;
  description: string;
  techStack: string;
  repoUrl: string;
  demoUrl: string;
  startDate: string;
  endDate: string;
  visible: boolean;
}

const toFormState = (project?: PortfolioProject | null): FormState => ({
  name: project?.name ?? '',
  role: project?.role ?? '',
  description: project?.description ?? '',
  techStack: project?.techStack ?? '',
  repoUrl: project?.repoUrl ?? '',
  demoUrl: project?.demoUrl ?? '',
  startDate: project?.startDate ?? '',
  endDate: project?.endDate ?? '',
  visible: project?.visible ?? true,
});

/** Add/edit form for a portfolio project. IOC rows lock the verified identity fields. */
export const PortfolioForm: React.FC<PortfolioFormProps> = ({
  initial,
  busy,
  onCancel,
  onSubmit,
}) => {
  const [form, setForm] = useState<FormState>(() => toFormState(initial));
  const [errors, setErrors] = useState<Partial<Record<keyof FormState, string>>>({});
  const locked = initial?.source === 'IOC';

  const nameRef = useRef<HTMLInputElement>(null);
  const repoRef = useRef<HTMLInputElement>(null);
  const demoRef = useRef<HTMLInputElement>(null);
  const endDateRef = useRef<HTMLInputElement>(null);

  const update = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm((current) => ({ ...current, [key]: value }));
    if (errors[key]) {
      setErrors((current) => {
        const next = { ...current };
        delete next[key];
        return next;
      });
    }
  };

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    const next: Partial<Record<keyof FormState, string>> = {};
    if (!form.name.trim()) {
      next.name = 'Tên dự án không được để trống';
    }
    if (form.repoUrl.trim() && !HTTP_URL_PATTERN.test(form.repoUrl.trim())) {
      next.repoUrl = 'Đường dẫn repository phải bắt đầu bằng http:// hoặc https://';
    }
    if (form.demoUrl.trim() && !HTTP_URL_PATTERN.test(form.demoUrl.trim())) {
      next.demoUrl = 'Đường dẫn demo phải bắt đầu bằng http:// hoặc https://';
    }
    if (form.startDate && form.endDate && form.endDate < form.startDate) {
      next.endDate = 'Ngày kết thúc phải sau hoặc bằng ngày bắt đầu';
    }
    setErrors(next);
    if (Object.keys(next).length > 0) {
      const firstInvalid = [
        { key: 'name' as const, ref: nameRef },
        { key: 'repoUrl' as const, ref: repoRef },
        { key: 'demoUrl' as const, ref: demoRef },
        { key: 'endDate' as const, ref: endDateRef },
      ].find(({ key, ref }) => Boolean(next[key]) && ref.current && !ref.current.disabled);
      firstInvalid?.ref.current?.focus();
      return;
    }
    onSubmit({
      name: form.name.trim(),
      role: form.role.trim() || null,
      description: form.description.trim() || null,
      techStack: form.techStack.trim() || null,
      repoUrl: form.repoUrl.trim() || null,
      demoUrl: form.demoUrl.trim() || null,
      startDate: form.startDate || null,
      endDate: form.endDate || null,
      visible: form.visible,
    });
  };

  const nameDescribedBy = [locked ? 'hs03-name-hint' : null, errors.name ? 'hs03-name-error' : null]
    .filter(Boolean)
    .join(' ');

  return (
    <form className="hs-form-grid" onSubmit={submit} noValidate>
      <div className="rj-stack-xs">
        <label htmlFor="hs03-name" className="rj-label">
          Tên dự án
        </label>
        <input
          ref={nameRef}
          id="hs03-name"
          className="rj-input"
          value={form.name}
          onChange={(event) => update('name', event.target.value)}
          disabled={locked || busy}
          aria-invalid={errors.name ? 'true' : undefined}
          aria-describedby={nameDescribedBy || undefined}
        />
        {locked ? (
          <p id="hs03-name-hint" className="rj-form-hint">
            Tên dự án thực tập IOC lấy từ dữ liệu đã xác thực và không sửa được.
          </p>
        ) : null}
        {errors.name ? (
          <p id="hs03-name-error" className="rj-field-error">
            <Icon name="alert-circle" size={14} aria-hidden />
            <span>{errors.name}</span>
          </p>
        ) : null}
      </div>

      <div className="rj-stack-xs">
        <label htmlFor="hs03-role" className="rj-label">
          Vai trò
        </label>
        <input
          id="hs03-role"
          className="rj-input"
          value={form.role}
          onChange={(event) => update('role', event.target.value)}
          disabled={busy}
        />
      </div>

      <div className="rj-stack-xs hs-field-wide">
        <label htmlFor="hs03-description" className="rj-label">
          Mô tả
        </label>
        <textarea
          id="hs03-description"
          className="rj-input hs-textarea"
          rows={4}
          value={form.description}
          onChange={(event) => update('description', event.target.value)}
          disabled={busy}
        />
      </div>

      <div className="rj-stack-xs">
        <label htmlFor="hs03-tech" className="rj-label">
          Công nghệ
        </label>
        <input
          id="hs03-tech"
          className="rj-input"
          value={form.techStack}
          onChange={(event) => update('techStack', event.target.value)}
          placeholder="React, TypeScript, Node.js"
          disabled={locked || busy}
        />
      </div>

      <div className="rj-stack-xs">
        <label htmlFor="hs03-repo" className="rj-label">
          Repository
        </label>
        <input
          ref={repoRef}
          id="hs03-repo"
          className="rj-input"
          value={form.repoUrl}
          onChange={(event) => update('repoUrl', event.target.value)}
          placeholder="https://github.com/..."
          disabled={locked || busy}
          aria-invalid={errors.repoUrl ? 'true' : undefined}
          aria-describedby={errors.repoUrl ? 'hs03-repo-error' : undefined}
        />
        {errors.repoUrl ? (
          <p id="hs03-repo-error" className="rj-field-error">
            <Icon name="alert-circle" size={14} aria-hidden />
            <span>{errors.repoUrl}</span>
          </p>
        ) : null}
      </div>

      <div className="rj-stack-xs">
        <label htmlFor="hs03-demo" className="rj-label">
          Demo
        </label>
        <input
          ref={demoRef}
          id="hs03-demo"
          className="rj-input"
          value={form.demoUrl}
          onChange={(event) => update('demoUrl', event.target.value)}
          placeholder="https://..."
          disabled={locked || busy}
          aria-invalid={errors.demoUrl ? 'true' : undefined}
          aria-describedby={errors.demoUrl ? 'hs03-demo-error' : undefined}
        />
        {errors.demoUrl ? (
          <p id="hs03-demo-error" className="rj-field-error">
            <Icon name="alert-circle" size={14} aria-hidden />
            <span>{errors.demoUrl}</span>
          </p>
        ) : null}
      </div>

      <div className="rj-stack-xs">
        <label htmlFor="hs03-start" className="rj-label">
          Bắt đầu
        </label>
        <input
          id="hs03-start"
          className="rj-input"
          type="date"
          value={form.startDate}
          onChange={(event) => update('startDate', event.target.value)}
          disabled={locked || busy}
        />
      </div>

      <div className="rj-stack-xs">
        <label htmlFor="hs03-end" className="rj-label">
          Kết thúc
        </label>
        <input
          ref={endDateRef}
          id="hs03-end"
          className="rj-input"
          type="date"
          value={form.endDate}
          onChange={(event) => update('endDate', event.target.value)}
          disabled={locked || busy}
          aria-invalid={errors.endDate ? 'true' : undefined}
          aria-describedby={errors.endDate ? 'hs03-end-error' : undefined}
        />
        {errors.endDate ? (
          <p id="hs03-end-error" className="rj-field-error">
            <Icon name="alert-circle" size={14} aria-hidden />
            <span>{errors.endDate}</span>
          </p>
        ) : null}
      </div>

      <div className="hs-field-wide">
        <label htmlFor="hs03-visible" className="rj-row hs-checkbox-row">
          <input
            id="hs03-visible"
            type="checkbox"
            checked={form.visible}
            onChange={(event) => update('visible', event.target.checked)}
            disabled={busy}
          />
          <span>Hiển thị dự án trên portfolio công khai</span>
        </label>
      </div>

      <div className="rj-dialog-actions hs-field-wide">
        <button
          type="button"
          className="rj-btn rj-btn-secondary"
          onClick={onCancel}
          disabled={busy}
        >
          Huỷ
        </button>
        <button type="submit" className="rj-btn rj-btn-primary" disabled={busy}>
          {initial ? 'Lưu dự án' : 'Thêm dự án'}
        </button>
      </div>
    </form>
  );
};
