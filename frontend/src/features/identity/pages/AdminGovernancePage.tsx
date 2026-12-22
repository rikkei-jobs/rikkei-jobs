import React, { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ApiError } from '../../../shared/api/auth';
import { EmptyState } from '../../../shared/components/EmptyState';
import { ErrorState } from '../../../shared/components/ErrorState';
import { Icon } from '../../../shared/components/Icon';
import { ListSkeleton } from '../../../shared/components/ListSkeleton';
import { Pagination } from '../../../shared/components/Pagination';
import { useScrollLock } from '../../../shared/hooks/useScrollLock';
import { handleDialogTabTrap, restoreDialogFocus } from '../../../shared/utils/dialogFocusUtils';
import {
  createAdminSkill,
  createAdminTemplate,
  deleteAdminSkill,
  deleteAdminTemplate,
  listAdminDataReports,
  listAdminSkills,
  listAdminTemplates,
  listChangeLogs,
  listScoreWeights,
  resolveAdminDataReport,
  setAdminSkillActive,
  updateAdminSkill,
  updateAdminTemplate,
  updateScoreWeights,
} from '../api/adminGovernance';
import type {
  AdminDataReport,
  AdminDataReportStatus,
  AdminSkill,
  AdminTemplate,
  ChangeLogEntry,
  ScoreWeightItem,
} from '../api/adminGovernance';
import { RoleHomeLayout } from './role-homes/RoleHomeLayout';

type GovernanceTab = 'skills' | 'weights' | 'templates' | 'reports' | 'logs';

const TABS: readonly { id: GovernanceTab; label: string }[] = [
  { id: 'skills', label: 'Kỹ năng' },
  { id: 'weights', label: 'Trọng số' },
  { id: 'templates', label: 'Mẫu phiếu' },
  { id: 'reports', label: 'Báo sai' },
  { id: 'logs', label: 'Lịch sử thay đổi' },
];

const PAGE_SIZE = 20;
const WEIGHT_SOURCES = ['LMS', 'EXAM', 'INTERNSHIP', 'MENTOR'] as const;
const TEMPLATE_CONTEXTS = ['INTERNSHIP', 'INTERVIEW', 'SELF_ASSESSMENT'] as const;
const REPORT_STATUS_LABEL: Record<AdminDataReportStatus, string> = {
  OPEN: 'Đang chờ xử lý',
  RESOLVED: 'Đã xử lý',
  REJECTED: 'Đã từ chối',
};
const REPORT_STATUS_BADGE: Record<AdminDataReportStatus, string> = {
  OPEN: 'rj-badge-warning',
  RESOLVED: 'rj-badge-success',
  REJECTED: 'rj-badge-error',
};

function isAbortError(error: unknown): boolean {
  return error instanceof DOMException && error.name === 'AbortError';
}

function extractErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof ApiError && error.message.trim().length > 0) {
    return error.message;
  }
  if (error instanceof Error && error.message.trim().length > 0) {
    return error.message;
  }
  return fallback;
}

function formatDateTime(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString('vi-VN');
}

/* ------------------------------------------------------------------ Skills */

interface SkillForm {
  code: string;
  nameVi: string;
  nameEn: string;
  skillGroup: string;
  scale: string;
  description: string;
}

const EMPTY_SKILL_FORM: SkillForm = {
  code: '',
  nameVi: '',
  nameEn: '',
  skillGroup: 'GENERAL',
  scale: '0-100',
  description: '',
};

const SkillsTab: React.FC = () => {
  const [skills, setSkills] = useState<readonly AdminSkill[]>([]);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);
  const [form, setForm] = useState<SkillForm>(EMPTY_SKILL_FORM);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    listAdminSkills(controller.signal)
      .then((result) => {
        setSkills(result);
        setStatus('ready');
        setErrorMessage(null);
      })
      .catch((error: unknown) => {
        if (isAbortError(error)) return;
        setStatus('error');
        setErrorMessage(extractErrorMessage(error, 'Không thể tải danh mục kỹ năng.'));
      });
    return () => controller.abort();
  }, [reloadNonce]);

  const refresh = () => setReloadNonce((n) => n + 1);

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSaving(true);
    setActionError(null);
    try {
      const payload = {
        code: form.code.trim(),
        nameVi: form.nameVi.trim(),
        nameEn: form.nameEn.trim(),
        skillGroup: form.skillGroup.trim(),
        scale: form.scale.trim(),
        description: form.description.trim(),
      };
      if (editingId == null) {
        await createAdminSkill(payload);
      } else {
        await updateAdminSkill(editingId, payload);
      }
      setForm(EMPTY_SKILL_FORM);
      setEditingId(null);
      refresh();
    } catch (error: unknown) {
      setActionError(extractErrorMessage(error, 'Không thể lưu kỹ năng.'));
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (skill: AdminSkill) => {
    setActionError(null);
    try {
      await setAdminSkillActive(skill.id, !skill.active);
      refresh();
    } catch (error: unknown) {
      setActionError(extractErrorMessage(error, 'Không thể đổi trạng thái kỹ năng.'));
    }
  };

  const handleDelete = async (skill: AdminSkill) => {
    setActionError(null);
    try {
      await deleteAdminSkill(skill.id);
      setConfirmDeleteId(null);
      refresh();
    } catch (error: unknown) {
      setActionError(extractErrorMessage(error, 'Không thể xoá kỹ năng.'));
    }
  };

  if (status === 'loading') {
    return <ListSkeleton variant="table-row" count={5} columns={5} label="Đang tải danh mục kỹ năng..." />;
  }
  if (status === 'error') {
    return (
      <ErrorState
        headingLevel={3}
        title="Không thể tải danh mục kỹ năng"
        message={errorMessage ?? 'Đã xảy ra lỗi.'}
        onRetry={() => {
          setStatus('loading');
          refresh();
        }}
      />
    );
  }

  return (
    <div className="rj-stack-md">
      {actionError && (
        <div className="rj-alert rj-alert-danger" role="alert">
          <Icon name="alert-circle" size={16} />
          <span>Lỗi: {actionError}</span>
        </div>
      )}

      <form className="rj-docked-toolbar" onSubmit={(event) => void handleSubmit(event)}>
        <div className="rj-form-group" style={{ flex: '1 1 9rem' }}>
          <label htmlFor="gov-skill-code" className="rj-label">Mã kỹ năng</label>
          <input id="gov-skill-code" className="rj-input" value={form.code} required
            onChange={(e) => setForm({ ...form, code: e.target.value })} placeholder="VD: PYTHON" />
        </div>
        <div className="rj-form-group" style={{ flex: '1 1 12rem' }}>
          <label htmlFor="gov-skill-namevi" className="rj-label">Tên tiếng Việt</label>
          <input id="gov-skill-namevi" className="rj-input" value={form.nameVi} required
            onChange={(e) => setForm({ ...form, nameVi: e.target.value })} />
        </div>
        <div className="rj-form-group" style={{ flex: '1 1 12rem' }}>
          <label htmlFor="gov-skill-nameen" className="rj-label">Tên tiếng Anh</label>
          <input id="gov-skill-nameen" className="rj-input" value={form.nameEn} required
            onChange={(e) => setForm({ ...form, nameEn: e.target.value })} />
        </div>
        <div className="rj-form-group" style={{ flex: '1 1 9rem' }}>
          <label htmlFor="gov-skill-group" className="rj-label">Nhóm</label>
          <input id="gov-skill-group" className="rj-input" value={form.skillGroup}
            onChange={(e) => setForm({ ...form, skillGroup: e.target.value })} />
        </div>
        <div className="rj-row" style={{ alignSelf: 'flex-end' }}>
          <button type="submit" className="rj-btn rj-btn-primary" disabled={saving}>
            <Icon name="check" size={16} />
            <span>{saving ? 'Đang lưu...' : editingId == null ? 'Thêm kỹ năng' : 'Lưu thay đổi'}</span>
          </button>
          {editingId != null && (
            <button type="button" className="rj-btn rj-btn-secondary"
              onClick={() => { setEditingId(null); setForm(EMPTY_SKILL_FORM); }}>
              Hủy sửa
            </button>
          )}
        </div>
      </form>

      {skills.length === 0 ? (
        <EmptyState headingLevel={3} icon="graduation-cap" title="Chưa có kỹ năng nào"
          description="Thêm kỹ năng đầu tiên bằng biểu mẫu phía trên." />
      ) : (
        <div className="rj-table-wrap">
          <table className="rj-data-table">
            <thead>
              <tr>
                <th scope="col">Mã</th>
                <th scope="col">Tên</th>
                <th scope="col">Nhóm</th>
                <th scope="col">Trạng thái</th>
                <th scope="col">Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {skills.map((skill) => (
                <tr key={skill.id}>
                  <td className="rj-mono">{skill.code}</td>
                  <td>
                    <strong>{skill.nameVi}</strong>
                    <span className="rj-cand-meta">{' · '}{skill.nameEn}</span>
                  </td>
                  <td>{skill.skillGroup ?? 'GENERAL'}</td>
                  <td>
                    <span className={`rj-badge ${skill.active ? 'rj-badge-success' : 'rj-badge-neutral'}`}>
                      {skill.active ? 'Đang dùng' : 'Đã tắt'}
                    </span>
                  </td>
                  <td>
                    <div className="rj-row">
                      <button type="button" className="rj-btn rj-btn-secondary rj-btn-sm"
                        onClick={() => {
                          setEditingId(skill.id);
                          setForm({
                            code: skill.code,
                            nameVi: skill.nameVi,
                            nameEn: skill.nameEn,
                            skillGroup: skill.skillGroup ?? 'GENERAL',
                            scale: skill.scale ?? '0-100',
                            description: skill.description ?? '',
                          });
                        }}>
                        Sửa
                      </button>
                      <button type="button" className="rj-btn rj-btn-secondary rj-btn-sm"
                        onClick={() => void handleToggleActive(skill)}>
                        {skill.active ? 'Tắt' : 'Bật lại'}
                      </button>
                      {confirmDeleteId === skill.id ? (
                        <button type="button" className="rj-btn rj-btn-destructive rj-btn-sm"
                          onClick={() => void handleDelete(skill)}>
                          Xác nhận xoá
                        </button>
                      ) : (
                        <button type="button" className="rj-btn rj-btn-ghost rj-btn-sm"
                          onClick={() => setConfirmDeleteId(skill.id)}>
                          <Icon name="trash" size={14} />
                          <span>Xoá</span>
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

/* ------------------------------------------------------------------ Weights */

const WeightsTab: React.FC = () => {
  const [values, setValues] = useState<Record<string, string>>({});
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saveOk, setSaveOk] = useState(false);
  const [saving, setSaving] = useState(false);
  const [reloadNonce, setReloadNonce] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    listScoreWeights(controller.signal)
      .then((result) => {
        const next: Record<string, string> = {};
        for (const item of result) next[item.source] = String(item.weight);
        setValues(next);
        setStatus('ready');
        setErrorMessage(null);
      })
      .catch((error: unknown) => {
        if (isAbortError(error)) return;
        setStatus('error');
        setErrorMessage(extractErrorMessage(error, 'Không thể tải trọng số.'));
      });
    return () => controller.abort();
  }, [reloadNonce]);

  const total = WEIGHT_SOURCES.reduce((sum, source) => sum + (Number(values[source]) || 0), 0);
  const totalInvalid = total !== 100;

  const handleSave = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSaveOk(false);
    if (totalInvalid) {
      setSaveError(`Tổng trọng số phải bằng 100 (hiện tại: ${total})`);
      return;
    }
    setSaving(true);
    setSaveError(null);
    try {
      const weights: ScoreWeightItem[] = WEIGHT_SOURCES.map((source) => ({
        source,
        weight: Number(values[source]) || 0,
      }));
      await updateScoreWeights(weights);
      setSaveOk(true);
      setReloadNonce((n) => n + 1);
    } catch (error: unknown) {
      setSaveError(extractErrorMessage(error, 'Không thể lưu trọng số.'));
    } finally {
      setSaving(false);
    }
  };

  if (status === 'loading') {
    return <ListSkeleton variant="table-row" count={4} columns={2} label="Đang tải trọng số..." />;
  }
  if (status === 'error') {
    return (
      <ErrorState headingLevel={3} title="Không thể tải trọng số"
        message={errorMessage ?? 'Đã xảy ra lỗi.'}
        onRetry={() => { setStatus('loading'); setReloadNonce((n) => n + 1); }} />
    );
  }

  return (
    <form className="rj-stack-md" onSubmit={(event) => void handleSave(event)}>
      <p className="rj-cand-meta">
        Tổng 4 nguồn phải đúng <strong>100</strong>. Lưu hợp lệ sẽ tính lại điểm tổng hợp cho mọi ứng viên.
      </p>
      {saveError && (
        <div className="rj-alert rj-alert-danger" role="alert">
          <Icon name="alert-circle" size={16} />
          <span>Lỗi: {saveError}</span>
        </div>
      )}
      {saveOk && (
        <div className="rj-alert rj-alert-success" role="status">
          <Icon name="check-circle" size={16} />
          <span>Đã lưu trọng số mới.</span>
        </div>
      )}
      <div className="rj-docked-toolbar">
        {WEIGHT_SOURCES.map((source) => (
          <div key={source} className="rj-form-group" style={{ flex: '1 1 9rem' }}>
            <label htmlFor={`gov-weight-${source}`} className="rj-label">{source}</label>
            <input id={`gov-weight-${source}`} className="rj-input rj-tabular-nums" type="number" min={0} max={100}
              value={values[source] ?? ''}
              onChange={(e) => setValues({ ...values, [source]: e.target.value })} />
          </div>
        ))}
        <div className="rj-form-group" style={{ flex: '0 1 10rem' }}>
          <span className="rj-label">Tổng</span>
          <strong className="rj-tabular-nums" aria-live="polite">{total}</strong>
          {totalInvalid && <span className="rj-cand-meta">Chưa đạt 100</span>}
        </div>
      </div>
      <div className="rj-row">
        <button type="submit" className="rj-btn rj-btn-primary" disabled={saving}>
          <Icon name="check" size={16} />
          <span>{saving ? 'Đang lưu...' : 'Lưu trọng số'}</span>
        </button>
      </div>
    </form>
  );
};

/* ------------------------------------------------------------------ Templates */

interface CriterionDraft {
  skillId: string;
  description: string;
  weight: string;
}

const TemplatesTab: React.FC = () => {
  const [templates, setTemplates] = useState<readonly AdminTemplate[]>([]);
  const [skills, setSkills] = useState<readonly AdminSkill[]>([]);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [name, setName] = useState('');
  const [position, setPosition] = useState('');
  const [context, setContext] = useState<string>('INTERNSHIP');
  const [active, setActive] = useState(true);
  const [criteria, setCriteria] = useState<CriterionDraft[]>([
    { skillId: '', description: '', weight: '100' },
  ]);

  useEffect(() => {
    const controller = new AbortController();
    Promise.all([listAdminTemplates(controller.signal), listAdminSkills(controller.signal)])
      .then(([templateResult, skillResult]) => {
        setTemplates(templateResult);
        setSkills(skillResult);
        setStatus('ready');
        setErrorMessage(null);
      })
      .catch((error: unknown) => {
        if (isAbortError(error)) return;
        setStatus('error');
        setErrorMessage(extractErrorMessage(error, 'Không thể tải mẫu phiếu.'));
      });
    return () => controller.abort();
  }, [reloadNonce]);

  const refresh = () => setReloadNonce((n) => n + 1);
  const resetForm = () => {
    setEditingId(null);
    setName('');
    setPosition('');
    setContext('INTERNSHIP');
    setActive(true);
    setCriteria([{ skillId: '', description: '', weight: '100' }]);
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSaving(true);
    setActionError(null);
    try {
      const payload = {
        name: name.trim(),
        position: position.trim(),
        context,
        active,
        criteria: criteria.map((c) => ({
          skillId: Number(c.skillId),
          description: c.description.trim(),
          weight: Number(c.weight),
        })),
      };
      if (editingId == null) {
        await createAdminTemplate(payload);
      } else {
        await updateAdminTemplate(editingId, payload);
      }
      resetForm();
      refresh();
    } catch (error: unknown) {
      setActionError(extractErrorMessage(error, 'Không thể lưu mẫu phiếu.'));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (template: AdminTemplate) => {
    setActionError(null);
    try {
      await deleteAdminTemplate(template.id);
      setConfirmDeleteId(null);
      refresh();
    } catch (error: unknown) {
      setActionError(extractErrorMessage(error, 'Không thể xoá mẫu phiếu.'));
    }
  };

  if (status === 'loading') {
    return <ListSkeleton variant="table-row" count={4} columns={5} label="Đang tải mẫu phiếu..." />;
  }
  if (status === 'error') {
    return (
      <ErrorState headingLevel={3} title="Không thể tải mẫu phiếu"
        message={errorMessage ?? 'Đã xảy ra lỗi.'}
        onRetry={() => { setStatus('loading'); refresh(); }} />
    );
  }

  return (
    <div className="rj-stack-md">
      {actionError && (
        <div className="rj-alert rj-alert-danger" role="alert">
          <Icon name="alert-circle" size={16} />
          <span>Lỗi: {actionError}</span>
        </div>
      )}

      <form className="rj-stack-sm" onSubmit={(event) => void handleSubmit(event)}>
        <div className="rj-docked-toolbar">
          <div className="rj-form-group" style={{ flex: '1 1 12rem' }}>
            <label htmlFor="gov-tpl-name" className="rj-label">Tên mẫu phiếu</label>
            <input id="gov-tpl-name" className="rj-input" value={name} required
              onChange={(e) => setName(e.target.value)} />
          </div>
          <div className="rj-form-group" style={{ flex: '1 1 12rem' }}>
            <label htmlFor="gov-tpl-position" className="rj-label">Vị trí</label>
            <input id="gov-tpl-position" className="rj-input" value={position} required
              onChange={(e) => setPosition(e.target.value)} placeholder="VD: JAVA_BACKEND_FRESHER" />
          </div>
          <div className="rj-form-group" style={{ flex: '1 1 10rem' }}>
            <label htmlFor="gov-tpl-context" className="rj-label">Bối cảnh</label>
            <select id="gov-tpl-context" className="rj-select" value={context}
              onChange={(e) => setContext(e.target.value)}>
              {TEMPLATE_CONTEXTS.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>
          <div className="rj-form-group" style={{ flex: '0 1 auto' }}>
            <label htmlFor="gov-tpl-active" className="rj-label">Đang dùng</label>
            <input id="gov-tpl-active" type="checkbox" checked={active}
              onChange={(e) => setActive(e.target.checked)} />
          </div>
        </div>

        <div className="rj-stack-xs" aria-label="Tiêu chí">
          {criteria.map((criterion, index) => (
            <div key={index} className="rj-row" style={{ alignItems: 'flex-end' }}>
              <div className="rj-form-group" style={{ flex: '1 1 12rem' }}>
                <label htmlFor={`gov-crit-skill-${index}`} className="rj-label">Kỹ năng</label>
                <select id={`gov-crit-skill-${index}`} className="rj-select" required
                  value={criterion.skillId}
                  onChange={(e) => {
                    const next = [...criteria];
                    next[index] = { ...next[index], skillId: e.target.value };
                    setCriteria(next);
                  }}>
                  <option value="">Chọn kỹ năng</option>
                  {skills.map((skill) => (
                    <option key={skill.id} value={skill.id}>{skill.nameVi} ({skill.code})</option>
                  ))}
                </select>
              </div>
              <div className="rj-form-group" style={{ flex: '2 1 14rem' }}>
                <label htmlFor={`gov-crit-desc-${index}`} className="rj-label">Mô tả tiêu chí</label>
                <input id={`gov-crit-desc-${index}`} className="rj-input" required
                  value={criterion.description}
                  onChange={(e) => {
                    const next = [...criteria];
                    next[index] = { ...next[index], description: e.target.value };
                    setCriteria(next);
                  }} />
              </div>
              <div className="rj-form-group" style={{ flex: '0 1 7rem' }}>
                <label htmlFor={`gov-crit-weight-${index}`} className="rj-label">Trọng số</label>
                <input id={`gov-crit-weight-${index}`} className="rj-input rj-tabular-nums" type="number"
                  min="0.01" max="100" step="0.01" required value={criterion.weight}
                  onChange={(e) => {
                    const next = [...criteria];
                    next[index] = { ...next[index], weight: e.target.value };
                    setCriteria(next);
                  }} />
              </div>
              <button type="button" className="rj-btn rj-btn-ghost rj-btn-sm"
                disabled={criteria.length === 1}
                onClick={() => setCriteria(criteria.filter((_, i) => i !== index))}>
                <Icon name="trash" size={14} />
                <span>Xoá</span>
              </button>
            </div>
          ))}
          <div className="rj-row">
            <button type="button" className="rj-btn rj-btn-secondary rj-btn-sm"
              onClick={() => setCriteria([...criteria, { skillId: '', description: '', weight: '10' }])}>
              <Icon name="plus" size={14} />
              <span>Thêm tiêu chí</span>
            </button>
            <button type="submit" className="rj-btn rj-btn-primary" disabled={saving}>
              <Icon name="check" size={16} />
              <span>{saving ? 'Đang lưu...' : editingId == null ? 'Tạo mẫu phiếu' : 'Lưu thay đổi'}</span>
            </button>
            {editingId != null && (
              <button type="button" className="rj-btn rj-btn-secondary" onClick={resetForm}>
                Hủy sửa
              </button>
            )}
          </div>
        </div>
      </form>

      {templates.length === 0 ? (
        <EmptyState headingLevel={3} icon="file-text" title="Chưa có mẫu phiếu nào"
          description="Tạo mẫu phiếu đầu tiên bằng biểu mẫu phía trên." />
      ) : (
        <div className="rj-table-wrap">
          <table className="rj-data-table">
            <thead>
              <tr>
                <th scope="col">Tên mẫu</th>
                <th scope="col">Vị trí</th>
                <th scope="col">Bối cảnh</th>
                <th scope="col" className="is-numeric">Tiêu chí</th>
                <th scope="col">Trạng thái</th>
                <th scope="col">Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {templates.map((template) => (
                <tr key={template.id}>
                  <td><strong>{template.name}</strong></td>
                  <td className="rj-mono">{template.position}</td>
                  <td>{template.context}</td>
                  <td className="is-numeric rj-tabular-nums">{template.criteria.length}</td>
                  <td>
                    <span className={`rj-badge ${template.active ? 'rj-badge-success' : 'rj-badge-neutral'}`}>
                      {template.active ? 'Đang dùng' : 'Đã tắt'}
                    </span>
                  </td>
                  <td>
                    <div className="rj-row">
                      <button type="button" className="rj-btn rj-btn-secondary rj-btn-sm"
                        onClick={() => {
                          setEditingId(template.id);
                          setName(template.name);
                          setPosition(template.position);
                          setContext(template.context);
                          setActive(template.active);
                          setCriteria(
                            template.criteria.map((c) => ({
                              skillId: String(c.skillId),
                              description: c.description,
                              weight: String(c.weight),
                            })),
                          );
                        }}>
                        Sửa
                      </button>
                      {confirmDeleteId === template.id ? (
                        <button type="button" className="rj-btn rj-btn-destructive rj-btn-sm"
                          onClick={() => void handleDelete(template)}>
                          Xác nhận xoá
                        </button>
                      ) : (
                        <button type="button" className="rj-btn rj-btn-ghost rj-btn-sm"
                          onClick={() => setConfirmDeleteId(template.id)}>
                          <Icon name="trash" size={14} />
                          <span>Xoá</span>
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

/* ------------------------------------------------------------------ Reports */

const ResolveReportDialog: React.FC<{
  report: AdminDataReport;
  onClose: () => void;
  onResolved: () => void;
}> = ({ report, onClose, onResolved }) => {
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const [status, setStatus] = useState<'RESOLVED' | 'REJECTED'>('RESOLVED');
  const [resolution, setResolution] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useScrollLock(true);

  useEffect(() => {
    const trigger =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    dialogRef.current?.focus();
    return () => restoreDialogFocus(trigger);
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented) return;
      if (event.key === 'Escape' && !submitting) {
        event.preventDefault();
        onClose();
        return;
      }
      if (event.key === 'Tab') handleDialogTabTrap(event, dialogRef.current);
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [onClose, submitting]);

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSubmitting(true);
    setErrorMessage(null);
    try {
      await resolveAdminDataReport(report.id, { status, resolution: resolution.trim() });
      onResolved();
      onClose();
    } catch (error: unknown) {
      setErrorMessage(extractErrorMessage(error, 'Không thể xử lý báo cáo.'));
    } finally {
      setSubmitting(false);
    }
  };

  return createPortal(
    <div className="rj-dialog-backdrop" role="presentation"
      onClick={(event) => {
        if (event.target === event.currentTarget && !submitting) onClose();
      }}>
      <div ref={dialogRef} className="rj-dialog" role="dialog" aria-modal="true"
        aria-labelledby={titleId} tabIndex={-1}>
        <div className="rj-dialog-header">
          <div className="rj-dialog-header-main">
            <h2 id={titleId} className="rj-dialog-title">Xử lý báo dữ liệu sai</h2>
            <p className="rj-dialog-subtitle">{report.content}</p>
          </div>
          <button type="button" className="rj-btn rj-btn-ghost rj-btn-sm rj-dialog-close"
            aria-label="Đóng hộp thoại" disabled={submitting} onClick={onClose}>
            <Icon name="x" size={16} />
          </button>
        </div>
        <form onSubmit={(event) => void handleSubmit(event)}>
          <div className="rj-dialog-body rj-stack-sm">
            {errorMessage && (
              <div className="rj-alert rj-alert-danger" role="alert">
                <Icon name="alert-circle" size={16} />
                <span>Lỗi: {errorMessage}</span>
              </div>
            )}
            <div className="rj-form-group">
              <label htmlFor={`${titleId}-status`} className="rj-label">Kết quả xử lý</label>
              <select id={`${titleId}-status`} className="rj-select" value={status}
                onChange={(e) => setStatus(e.target.value as 'RESOLVED' | 'REJECTED')}>
                <option value="RESOLVED">Đã xử lý (đã sửa)</option>
                <option value="REJECTED">Từ chối báo cáo</option>
              </select>
            </div>
            <div className="rj-form-group">
              <label htmlFor={`${titleId}-resolution`} className="rj-label">Nội dung xử lý</label>
              <textarea id={`${titleId}-resolution`} className="rj-input" rows={4} maxLength={500} required
                value={resolution} onChange={(e) => setResolution(e.target.value)}
                placeholder="Ví dụ: Đã xác minh và sửa điểm bằng chứng" />
            </div>
          </div>
          <div className="rj-dialog-actions">
            <button type="button" className="rj-btn rj-btn-secondary" disabled={submitting} onClick={onClose}>
              Hủy
            </button>
            <button type="submit" className="rj-btn rj-btn-primary" disabled={submitting || resolution.trim().length === 0}>
              <Icon name="check" size={16} />
              <span>{submitting ? 'Đang xử lý...' : 'Lưu kết quả'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body,
  );
};

const ReportsTab: React.FC = () => {
  const [reports, setReports] = useState<readonly AdminDataReport[]>([]);
  const [totalItems, setTotalItems] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [statusFilter, setStatusFilter] = useState<AdminDataReportStatus | ''>('');
  const [appliedStatus, setAppliedStatus] = useState<AdminDataReportStatus | ''>('');
  const [page, setPage] = useState(1);
  const [reloadNonce, setReloadNonce] = useState(0);
  const [loadedKey, setLoadedKey] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [resolving, setResolving] = useState<AdminDataReport | null>(null);

  const queryKey = `${appliedStatus}::${page}::${reloadNonce}`;
  const loading = loadedKey !== queryKey && errorMessage === null;

  useEffect(() => {
    const controller = new AbortController();
    listAdminDataReports({ status: appliedStatus, page, size: PAGE_SIZE }, controller.signal)
      .then((result) => {
        setReports(result.items);
        setTotalItems(result.totalItems);
        setTotalPages(Math.max(1, result.totalPages));
        setErrorMessage(null);
        setLoadedKey(queryKey);
      })
      .catch((error: unknown) => {
        if (isAbortError(error)) return;
        setErrorMessage(extractErrorMessage(error, 'Không thể tải danh sách báo cáo.'));
      });
    return () => controller.abort();
  }, [appliedStatus, page, queryKey]);

  return (
    <div className="rj-stack-md">
      <form className="rj-docked-toolbar" onSubmit={(event) => {
        event.preventDefault();
        setAppliedStatus(statusFilter);
        setPage(1);
      }}>
        <div className="rj-form-group" style={{ minWidth: '12rem' }}>
          <label htmlFor="gov-report-status" className="rj-label">Trạng thái</label>
          <select id="gov-report-status" className="rj-select" value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as AdminDataReportStatus | '')}>
            <option value="">Tất cả</option>
            <option value="OPEN">Đang chờ xử lý</option>
            <option value="RESOLVED">Đã xử lý</option>
            <option value="REJECTED">Đã từ chối</option>
          </select>
        </div>
        <div className="rj-row" style={{ alignSelf: 'flex-end' }}>
          <button type="submit" className="rj-btn rj-btn-primary">
            <Icon name="search" size={16} />
            <span>Lọc</span>
          </button>
        </div>
      </form>

      {loading ? (
        <ListSkeleton variant="table-row" count={4} columns={5} label="Đang tải báo cáo..." />
      ) : errorMessage ? (
        <ErrorState headingLevel={3} title="Không thể tải danh sách báo cáo" message={errorMessage}
          onRetry={() => { setErrorMessage(null); setReloadNonce((n) => n + 1); }} />
      ) : reports.length === 0 ? (
        <EmptyState headingLevel={3} icon="file-text" title="Không có báo cáo nào"
          description="Chưa có ứng viên nào báo dữ liệu sai theo bộ lọc hiện tại." />
      ) : (
        <div className="rj-stack-md">
          <div className="rj-table-wrap">
            <table className="rj-data-table">
              <thead>
                <tr>
                  <th scope="col">Nội dung báo</th>
                  <th scope="col">Ứng viên</th>
                  <th scope="col">Bằng chứng</th>
                  <th scope="col">Trạng thái</th>
                  <th scope="col">Kết quả xử lý</th>
                  <th scope="col">Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {reports.map((report) => (
                  <tr key={report.id}>
                    <td>
                      <strong>{report.content}</strong>
                      <span className="rj-cand-meta">{formatDateTime(report.createdAt)}</span>
                    </td>
                    <td className="rj-tabular-nums">#{report.userId}</td>
                    <td className="rj-tabular-nums">#{report.evidenceId}</td>
                    <td>
                      <span className={`rj-badge ${REPORT_STATUS_BADGE[report.status]}`}>
                        {REPORT_STATUS_LABEL[report.status]}
                      </span>
                    </td>
                    <td>{report.resolution ?? '—'}</td>
                    <td>
                      {report.status === 'OPEN' ? (
                        <button type="button" className="rj-btn rj-btn-secondary rj-btn-sm"
                          onClick={() => setResolving(report)}>
                          Xử lý
                        </button>
                      ) : (
                        <span className="rj-cand-meta">Đã xử lý</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination currentPage={page} totalPages={totalPages} totalItems={totalItems}
            onPageChange={setPage} ariaLabel="Phân trang báo cáo dữ liệu sai" />
        </div>
      )}

      {resolving && (
        <ResolveReportDialog
          report={resolving}
          onClose={() => setResolving(null)}
          onResolved={() => setReloadNonce((n) => n + 1)}
        />
      )}
    </div>
  );
};

/* ------------------------------------------------------------------ Change logs */

const ChangeLogsTab: React.FC = () => {
  const [logs, setLogs] = useState<readonly ChangeLogEntry[]>([]);
  const [totalItems, setTotalItems] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [entityInput, setEntityInput] = useState('');
  const [fromInput, setFromInput] = useState('');
  const [toInput, setToInput] = useState('');
  const [applied, setApplied] = useState({ entity: '', from: '', to: '' });
  const [page, setPage] = useState(1);
  const [reloadNonce, setReloadNonce] = useState(0);
  const [loadedKey, setLoadedKey] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const queryKey = `${applied.entity}::${applied.from}::${applied.to}::${page}::${reloadNonce}`;
  const loading = loadedKey !== queryKey && errorMessage === null;

  useEffect(() => {
    const controller = new AbortController();
    listChangeLogs(
      {
        entity: applied.entity || undefined,
        from: applied.from ? new Date(applied.from).toISOString() : undefined,
        to: applied.to ? new Date(applied.to).toISOString() : undefined,
        page,
        size: PAGE_SIZE,
      },
      controller.signal,
    )
      .then((result) => {
        setLogs(result.items);
        setTotalItems(result.totalItems);
        setTotalPages(Math.max(1, result.totalPages));
        setErrorMessage(null);
        setLoadedKey(queryKey);
      })
      .catch((error: unknown) => {
        if (isAbortError(error)) return;
        setErrorMessage(extractErrorMessage(error, 'Không thể tải lịch sử thay đổi.'));
      });
    return () => controller.abort();
  }, [applied, page, queryKey]);

  return (
    <div className="rj-stack-md">
      <form className="rj-docked-toolbar" onSubmit={(event) => {
        event.preventDefault();
        setApplied({ entity: entityInput, from: fromInput, to: toInput });
        setPage(1);
      }}>
        <div className="rj-form-group" style={{ minWidth: '11rem' }}>
          <label htmlFor="gov-log-entity" className="rj-label">Đối tượng</label>
          <select id="gov-log-entity" className="rj-select" value={entityInput}
            onChange={(e) => setEntityInput(e.target.value)}>
            <option value="">Tất cả</option>
            <option value="PROFILE">Hồ sơ</option>
            <option value="EVIDENCE">Bằng chứng</option>
            <option value="DATA_REPORT">Báo cáo</option>
          </select>
        </div>
        <div className="rj-form-group" style={{ flex: '1 1 12rem' }}>
          <label htmlFor="gov-log-from" className="rj-label">Từ thời điểm</label>
          <input id="gov-log-from" className="rj-input" type="datetime-local" value={fromInput}
            onChange={(e) => setFromInput(e.target.value)} />
        </div>
        <div className="rj-form-group" style={{ flex: '1 1 12rem' }}>
          <label htmlFor="gov-log-to" className="rj-label">Đến thời điểm</label>
          <input id="gov-log-to" className="rj-input" type="datetime-local" value={toInput}
            onChange={(e) => setToInput(e.target.value)} />
        </div>
        <div className="rj-row" style={{ alignSelf: 'flex-end' }}>
          <button type="submit" className="rj-btn rj-btn-primary">
            <Icon name="search" size={16} />
            <span>Lọc</span>
          </button>
        </div>
      </form>

      {loading ? (
        <ListSkeleton variant="table-row" count={4} columns={5} label="Đang tải lịch sử thay đổi..." />
      ) : errorMessage ? (
        <ErrorState headingLevel={3} title="Không thể tải lịch sử thay đổi" message={errorMessage}
          onRetry={() => { setErrorMessage(null); setReloadNonce((n) => n + 1); }} />
      ) : logs.length === 0 ? (
        <EmptyState headingLevel={3} icon="clock" title="Chưa có thay đổi nào"
          description="Các lần sửa hồ sơ/bằng chứng có lý do sẽ được ghi tại đây." />
      ) : (
        <div className="rj-stack-md">
          <div className="rj-table-wrap">
            <table className="rj-data-table">
              <thead>
                <tr>
                  <th scope="col">Đối tượng</th>
                  <th scope="col">Trường</th>
                  <th scope="col">Giá trị cũ → mới</th>
                  <th scope="col">Lý do</th>
                  <th scope="col">Quản trị viên</th>
                  <th scope="col">Thời điểm</th>
                </tr>
              </thead>
              <tbody>
                {logs.map((log) => (
                  <tr key={log.id}>
                    <td>
                      <strong>{log.entity}</strong>
                      <span className="rj-cand-meta">#{log.entityId}</span>
                    </td>
                    <td className="rj-mono">{log.field}</td>
                    <td>
                      {log.oldValue ?? '—'} → {log.newValue ?? '—'}
                    </td>
                    <td>{log.reason}</td>
                    <td className="rj-tabular-nums">#{log.adminId}</td>
                    <td className="rj-tabular-nums">{formatDateTime(log.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination currentPage={page} totalPages={totalPages} totalItems={totalItems}
            onPageChange={setPage} ariaLabel="Phân trang lịch sử thay đổi" />
        </div>
      )}
    </div>
  );
};

/* ------------------------------------------------------------------ Page shell */

export const AdminGovernancePage: React.FC = () => {
  const [activeTab, setActiveTab] = useState<GovernanceTab>('skills');
  const tabRefs = useRef<Partial<Record<GovernanceTab, HTMLButtonElement | null>>>({});

  const handleTabKeyDown = (event: React.KeyboardEvent, index: number) => {
    if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') {
      return;
    }
    event.preventDefault();
    const delta = event.key === 'ArrowRight' ? 1 : -1;
    const nextIndex = (index + delta + TABS.length) % TABS.length;
    const nextTab = TABS[nextIndex];
    setActiveTab(nextTab.id);
    tabRefs.current[nextTab.id]?.focus();
  };

  return (
    <RoleHomeLayout
      roleTitle="Quản trị viên"
      roleBadgeClass="rj-role-admin"
      roleIcon="shield"
      hideAccountCard
      density="dense"
    >
      <div className="rj-page rj-stack-md">
        <header className="rj-cmd-header">
          <div className="rj-cmd-header-main">
            <span className="rj-cmd-kicker">Quản trị hệ thống</span>
            <h1 className="rj-cmd-title">Quản trị danh mục và dữ liệu</h1>
            <p className="rj-cmd-sub">
              Cấu hình kỹ năng, trọng số, mẫu phiếu; xem và xử lý báo cáo dữ liệu sai; mọi thay đổi
              đều có lý do và lịch sử.
            </p>
          </div>
        </header>

        <section className="rj-docked-panel" aria-label="Quản trị hệ thống">
          <div className="rj-tabs rj-docked-tabs" role="tablist" aria-label="Nhóm quản trị">
            {TABS.map((tab, index) => {
              const selected = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  ref={(el) => {
                    tabRefs.current[tab.id] = el;
                  }}
                  type="button"
                  role="tab"
                  id={`gov-tab-${tab.id}`}
                  aria-selected={selected}
                  aria-controls={`gov-panel-${tab.id}`}
                  tabIndex={selected ? 0 : -1}
                  className={`rj-tab${selected ? ' is-active' : ''}`}
                  onClick={() => setActiveTab(tab.id)}
                  onKeyDown={(event) => handleTabKeyDown(event, index)}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
          <div
            className="rj-docked-panel-body"
            role="tabpanel"
            id={`gov-panel-${activeTab}`}
            aria-labelledby={`gov-tab-${activeTab}`}
          >
            {activeTab === 'skills' && <SkillsTab />}
            {activeTab === 'weights' && <WeightsTab />}
            {activeTab === 'templates' && <TemplatesTab />}
            {activeTab === 'reports' && <ReportsTab />}
            {activeTab === 'logs' && <ChangeLogsTab />}
          </div>
        </section>
      </div>
    </RoleHomeLayout>
  );
};

export default AdminGovernancePage;
