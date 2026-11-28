import React, { useState } from 'react';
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

  const update = <K extends keyof FormState>(key: K, value: FormState[K]) =>
    setForm((current) => ({ ...current, [key]: value }));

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

  return (
    <form className="hs03-form" onSubmit={submit} noValidate>
      <div className="hs03-field">
        <label htmlFor="hs03-name">Tên dự án</label>
        <input
          id="hs03-name"
          className="rj-input"
          value={form.name}
          onChange={(event) => update('name', event.target.value)}
          disabled={locked}
          aria-invalid={errors.name ? 'true' : undefined}
        />
        {locked ? (
          <p className="hs03-hint">
            Tên dự án thực tập IOC lấy từ dữ liệu đã xác thực và không sửa được.
          </p>
        ) : null}
        {errors.name ? <p className="hs03-error">{errors.name}</p> : null}
      </div>

      <div className="hs03-field">
        <label htmlFor="hs03-role">Vai trò</label>
        <input
          id="hs03-role"
          className="rj-input"
          value={form.role}
          onChange={(event) => update('role', event.target.value)}
        />
      </div>

      <div className="hs03-field hs03-field-wide">
        <label htmlFor="hs03-description">Mô tả</label>
        <textarea
          id="hs03-description"
          className="rj-input hs03-textarea"
          rows={4}
          value={form.description}
          onChange={(event) => update('description', event.target.value)}
        />
      </div>

      <div className="hs03-field">
        <label htmlFor="hs03-tech">Công nghệ</label>
        <input
          id="hs03-tech"
          className="rj-input"
          value={form.techStack}
          onChange={(event) => update('techStack', event.target.value)}
          placeholder="React, TypeScript, Node.js"
          disabled={locked}
        />
      </div>

      <div className="hs03-field">
        <label htmlFor="hs03-repo">Repository</label>
        <input
          id="hs03-repo"
          className="rj-input"
          value={form.repoUrl}
          onChange={(event) => update('repoUrl', event.target.value)}
          placeholder="https://github.com/..."
          disabled={locked}
          aria-invalid={errors.repoUrl ? 'true' : undefined}
        />
        {errors.repoUrl ? <p className="hs03-error">{errors.repoUrl}</p> : null}
      </div>

      <div className="hs03-field">
        <label htmlFor="hs03-demo">Demo</label>
        <input
          id="hs03-demo"
          className="rj-input"
          value={form.demoUrl}
          onChange={(event) => update('demoUrl', event.target.value)}
          placeholder="https://..."
          disabled={locked}
          aria-invalid={errors.demoUrl ? 'true' : undefined}
        />
        {errors.demoUrl ? <p className="hs03-error">{errors.demoUrl}</p> : null}
      </div>

      <div className="hs03-field">
        <label htmlFor="hs03-start">Bắt đầu</label>
        <input
          id="hs03-start"
          className="rj-input"
          type="date"
          value={form.startDate}
          onChange={(event) => update('startDate', event.target.value)}
          disabled={locked}
        />
      </div>

      <div className="hs03-field">
        <label htmlFor="hs03-end">Kết thúc</label>
        <input
          id="hs03-end"
          className="rj-input"
          type="date"
          value={form.endDate}
          onChange={(event) => update('endDate', event.target.value)}
          disabled={locked}
          aria-invalid={errors.endDate ? 'true' : undefined}
        />
        {errors.endDate ? <p className="hs03-error">{errors.endDate}</p> : null}
      </div>

      <div className="hs03-field hs03-field-wide hs03-toggle">
        <label htmlFor="hs03-visible">
          <input
            id="hs03-visible"
            type="checkbox"
            checked={form.visible}
            onChange={(event) => update('visible', event.target.checked)}
          />
          Hiển thị dự án trên portfolio công khai
        </label>
      </div>

      <div className="hs03-actions hs03-field-wide">
        <button type="submit" className="rj-btn rj-btn-primary" disabled={busy}>
          {initial ? 'Lưu dự án' : 'Thêm dự án'}
        </button>
        <button type="button" className="rj-btn rj-btn-secondary" onClick={onCancel} disabled={busy}>
          Huỷ
        </button>
      </div>
    </form>
  );
};
