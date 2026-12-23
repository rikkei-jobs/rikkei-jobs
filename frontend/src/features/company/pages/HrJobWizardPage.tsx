import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ApiError } from '../../../shared/api/auth';
import { ErrorState } from '../../../shared/components/ErrorState';
import { Icon } from '../../../shared/components/Icon';
import { ListSkeleton } from '../../../shared/components/ListSkeleton';
import {
  createHrJob,
  fetchJobDetail,
  fetchSkillCatalog,
  submitHrJob,
  updateHrJob,
  updateHrJobSkills,
} from '../api/hrJobsApi';
import { JobStatusBadge } from '../components/JobStatusBadge';
import {
  JOB_LEVEL_OPTIONS,
  JOB_TYPE_OPTIONS,
  WORK_MODE_OPTIONS,
  getEffectiveJobStatus,
  type HrJobDetail,
  type HrJobSkillDto,
  type HrJobSkillInput,
  type JobLevel,
  type JobType,
  type SaveHrJobRequest,
  type SkillCatalogItem,
  type WorkMode,
} from '../types/hrJob.types';

type WizardStep = 1 | 2;

interface SelectedSkillRow {
  readonly skillId: number;
  readonly skillCode: string;
  readonly skillName: string;
  readonly group: string;
  readonly required: boolean;
  readonly minScore: number;
}

interface WizardFormState {
  title: string;
  position: string;
  level: JobLevel;
  type: JobType;
  preferredBatch: string;
  durationWeeks: string;
  quantity: string;
  city: string;
  address: string;
  workMode: WorkMode;
  salaryMin: string;
  salaryMax: string;
  salaryRange: string;
  deadline: string;
  description: string;
  requirements: string;
  benefits: string;
}

type FieldErrorKey =
  | 'title'
  | 'position'
  | 'preferredBatch'
  | 'durationWeeks'
  | 'quantity'
  | 'city'
  | 'salaryMin'
  | 'salaryMax'
  | 'deadline'
  | 'description'
  | 'skills';

type FieldErrors = Partial<Record<FieldErrorKey, string>>;

function isAbortError(error: unknown): boolean {
  return error instanceof DOMException && error.name === 'AbortError';
}

function extractApiErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof ApiError && error.message.trim().length > 0) {
    return error.message;
  }
  if (error instanceof Error && error.message.trim().length > 0) {
    return error.message;
  }
  return fallback;
}

function getTodayHoChiMinhDate(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

function isoToHoChiMinhDate(iso: string | null | undefined): string {
  if (!iso) {
    return '';
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) {
    return iso;
  }
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) {
    return '';
  }
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(parsed);
}

function dateInputToHoChiMinhIso(dateValue: string): string {
  return `${dateValue}T23:59:59+07:00`;
}

function createEmptyFormState(): WizardFormState {
  return {
    title: '',
    position: '',
    level: 'FRESHER',
    type: 'FULLTIME',
    preferredBatch: '',
    durationWeeks: '',
    quantity: '1',
    city: '',
    address: '',
    workMode: 'ONSITE',
    salaryMin: '',
    salaryMax: '',
    salaryRange: '',
    deadline: '',
    description: '',
    requirements: '',
    benefits: '',
  };
}

function mapDetailToFormState(detail: HrJobDetail): WizardFormState {
  const matchedType = JOB_TYPE_OPTIONS.find((option) => option.value === detail.type);
  const normalizedType: JobType = matchedType ? matchedType.value : 'FULLTIME';

  return {
    title: detail.title ?? '',
    position: detail.position ?? '',
    level: detail.level ?? 'FRESHER',
    type: normalizedType,
    preferredBatch: detail.preferredBatch ?? '',
    durationWeeks: detail.durationWeeks != null ? String(detail.durationWeeks) : '',
    quantity: String(detail.quantity ?? 1),
    city: detail.city ?? detail.location ?? '',
    address: detail.address ?? '',
    workMode: detail.workMode ?? 'ONSITE',
    salaryMin: detail.salaryMin != null ? String(detail.salaryMin) : '',
    salaryMax: detail.salaryMax != null ? String(detail.salaryMax) : '',
    salaryRange: detail.salaryRange ?? '',
    deadline: isoToHoChiMinhDate(detail.deadline),
    description: detail.description ?? '',
    requirements: detail.requirements ?? '',
    benefits: detail.benefits ?? '',
  };
}

function mapDetailSkills(
  rawSkills: readonly HrJobSkillDto[] | undefined,
  catalog: readonly SkillCatalogItem[],
): SelectedSkillRow[] {
  if (!rawSkills || rawSkills.length === 0) {
    return [];
  }
  const byCode = new Map<string, SkillCatalogItem>(catalog.map((s) => [s.code, s]));
  const byId = new Map<number, SkillCatalogItem>(catalog.map((s) => [s.id, s]));

  const rows: SelectedSkillRow[] = [];
  for (const item of rawSkills) {
    const matched =
      (item.skillId != null ? byId.get(item.skillId) : undefined) ?? byCode.get(item.skillCode);
    const resolvedSkillId = item.skillId ?? matched?.id ?? null;
    if (resolvedSkillId == null) {
      continue;
    }
    rows.push({
      skillId: resolvedSkillId,
      skillCode: item.skillCode || matched?.code || '',
      skillName: item.skillName || matched?.name || item.skillCode,
      group: matched?.group ?? '',
      required: item.required ?? item.mandatory ?? true,
      minScore: Number.isFinite(item.minScore) ? item.minScore : (item.requiredLevel ?? 50),
    });
  }
  return rows;
}

function formatSalaryDisplayValue(value: number): string {
  if (value >= 1_000_000 && value % 1_000_000 === 0) {
    return `${value / 1_000_000}`;
  }
  if (value >= 1_000_000) {
    return (value / 1_000_000).toFixed(1).replace(/\.0$/, '');
  }
  return String(value);
}

function buildAutoSalaryRange(
  explicitRange: string,
  salaryMin: number | null,
  salaryMax: number | null,
): string | null {
  if (salaryMin != null && salaryMax != null) {
    return `${formatSalaryDisplayValue(salaryMin)} - ${formatSalaryDisplayValue(salaryMax)} triệu`;
  }
  if (salaryMin != null) {
    return `Từ ${formatSalaryDisplayValue(salaryMin)} triệu`;
  }
  if (salaryMax != null) {
    return `Đến ${formatSalaryDisplayValue(salaryMax)} triệu`;
  }
  const trimmed = explicitRange.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function parseOptionalNumber(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) {
    return null;
  }
  const num = Number(trimmed);
  return Number.isFinite(num) ? num : Number.NaN;
}

export const HrJobWizardPage: React.FC = () => {
  const navigate = useNavigate();
  const { jobId: jobIdParam } = useParams<{ jobId?: string }>();

  const parsedRouteJobId = useMemo(() => {
    if (!jobIdParam) {
      return null;
    }
    if (!/^\d+$/.test(jobIdParam)) {
      return Number.NaN;
    }
    return Number.parseInt(jobIdParam, 10);
  }, [jobIdParam]);

  const isInvalidRouteId = parsedRouteJobId !== null && Number.isNaN(parsedRouteJobId);
  const [createdJobId, setCreatedJobId] = useState<number | null>(null);
  const persistedJobId =
    parsedRouteJobId !== null && !Number.isNaN(parsedRouteJobId) ? parsedRouteJobId : createdJobId;

  const [jobDetail, setJobDetail] = useState<HrJobDetail | null>(null);
  const [skillCatalog, setSkillCatalog] = useState<readonly SkillCatalogItem[]>([]);
  const [reloadNonce, setReloadNonce] = useState<number>(0);
  const currentLoadKey = `${parsedRouteJobId ?? 'new'}:${reloadNonce}`;
  const [loadedKey, setLoadedKey] = useState<string>('');
  const [loadErrorState, setLoadErrorState] = useState<{
    readonly key: string;
    readonly message: string;
  } | null>(null);

  const [step, setStep] = useState<WizardStep>(1);
  const [form, setForm] = useState<WizardFormState>(createEmptyFormState);
  const [selectedSkills, setSelectedSkills] = useState<readonly SelectedSkillRow[]>([]);
  const [pendingSkillId, setPendingSkillId] = useState<string>('');

  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [saveNotice, setSaveNotice] = useState<string | null>(null);
  const [savingMode, setSavingMode] = useState<'draft' | 'submit' | null>(null);

  const loading =
    !isInvalidRouteId && loadedKey !== currentLoadKey && loadErrorState?.key !== currentLoadKey;
  const loadError = isInvalidRouteId
    ? 'Mã tin tuyển dụng không hợp lệ.'
    : loadErrorState?.key === currentLoadKey
      ? loadErrorState.message
      : null;

  useEffect(() => {
    if (isInvalidRouteId) {
      return;
    }

    const controller = new AbortController();

    const catalogPromise = fetchSkillCatalog(controller.signal);
    const detailPromise =
      parsedRouteJobId !== null
        ? fetchJobDetail(parsedRouteJobId, controller.signal)
        : Promise.resolve(null);

    Promise.all([catalogPromise, detailPromise])
      .then(([catalog, detail]) => {
        setSkillCatalog(catalog);
        if (detail) {
          setJobDetail(detail);
          setForm(mapDetailToFormState(detail));
          setSelectedSkills(mapDetailSkills(detail.skills, catalog));
        } else {
          setJobDetail(null);
          setForm(createEmptyFormState());
          setSelectedSkills([]);
        }
        setLoadErrorState(null);
        setLoadedKey(currentLoadKey);
      })
      .catch((error: unknown) => {
        if (isAbortError(error)) {
          return;
        }
        setLoadErrorState({
          key: currentLoadKey,
          message: extractApiErrorMessage(error, 'Không thể tải dữ liệu tin tuyển dụng.'),
        });
      });

    return () => {
      controller.abort();
    };
  }, [isInvalidRouteId, parsedRouteJobId, currentLoadKey]);

  const effectiveStatus = jobDetail ? getEffectiveJobStatus(jobDetail) : null;
  const isReadOnly = effectiveStatus === 'PENDING' || effectiveStatus === 'CLOSED';
  const isApprovedEdit = jobDetail?.status === 'APPROVED';

  const availableSkills = useMemo(() => {
    const selectedIds = new Set(selectedSkills.map((item) => item.skillId));
    return skillCatalog.filter((skill) => !selectedIds.has(skill.id));
  }, [skillCatalog, selectedSkills]);

  const effectivePendingSkillId = useMemo(() => {
    if (availableSkills.length === 0) {
      return '';
    }
    return availableSkills.some((item) => String(item.id) === pendingSkillId)
      ? pendingSkillId
      : String(availableSkills[0].id);
  }, [availableSkills, pendingSkillId]);

  const updateFormField = <K extends keyof WizardFormState>(key: K, value: WizardFormState[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    setSubmitError(null);
    setSaveNotice(null);
    if (key in fieldErrors) {
      setFieldErrors((prev) => {
        const next = { ...prev };
        delete next[key as FieldErrorKey];
        return next;
      });
    }
  };

  const validateForm = (requireSubmitRules: boolean): FieldErrors => {
    const errors: FieldErrors = {};
    const todayHoChiMinh = getTodayHoChiMinhDate();

    if (!form.title.trim()) {
      errors.title = 'Vui lòng nhập tiêu đề tin tuyển dụng.';
    }
    if (!form.position.trim()) {
      errors.position = 'Vui lòng nhập vị trí tuyển dụng.';
    }
    if (!form.city.trim()) {
      errors.city = 'Vui lòng nhập thành phố làm việc.';
    }

    const quantityNum = Number(form.quantity);
    if (!form.quantity.trim() || !Number.isInteger(quantityNum) || quantityNum < 1) {
      errors.quantity = 'Số lượng tuyển phải là số nguyên lớn hơn hoặc bằng 1.';
    }

    if (form.type === 'INTERNSHIP') {
      if (!form.preferredBatch.trim()) {
        errors.preferredBatch = 'Vui lòng nhập đợt thực tập dự kiến.';
      }
      const weeksNum = Number(form.durationWeeks);
      if (!form.durationWeeks.trim() || !Number.isInteger(weeksNum) || weeksNum < 1) {
        errors.durationWeeks = 'Số tuần thực tập phải là số nguyên lớn hơn hoặc bằng 1.';
      }
    }

    const salaryMin = parseOptionalNumber(form.salaryMin);
    const salaryMax = parseOptionalNumber(form.salaryMax);
    if (salaryMin !== null && (Number.isNaN(salaryMin) || salaryMin < 0)) {
      errors.salaryMin = 'Mức lương tối thiểu không hợp lệ.';
    }
    if (salaryMax !== null && (Number.isNaN(salaryMax) || salaryMax < 0)) {
      errors.salaryMax = 'Mức lương tối đa không hợp lệ.';
    }
    if (
      salaryMin !== null &&
      salaryMax !== null &&
      !Number.isNaN(salaryMin) &&
      !Number.isNaN(salaryMax) &&
      salaryMin > salaryMax
    ) {
      errors.salaryMin = 'Mức lương tối thiểu không được lớn hơn mức lương tối đa.';
    }

    if (!form.deadline) {
      errors.deadline = 'Vui lòng chọn hạn nộp hồ sơ.';
    } else if (form.deadline < todayHoChiMinh) {
      errors.deadline = 'Hạn nộp hồ sơ phải từ hôm nay trở đi.';
    }

    if (requireSubmitRules && !form.description.trim()) {
      errors.description = 'Vui lòng nhập mô tả công việc trước khi gửi duyệt.';
    }

    if (requireSubmitRules) {
      const requiredCount = selectedSkills.filter((skill) => skill.required).length;
      if (requiredCount < 1) {
        errors.skills = 'Cần ít nhất 1 kỹ năng bắt buộc trước khi gửi duyệt.';
      }
    }

    return errors;
  };

  const buildPayload = (): SaveHrJobRequest => {
    const salaryMin = parseOptionalNumber(form.salaryMin);
    const salaryMax = parseOptionalNumber(form.salaryMax);
    const normalizedMin = salaryMin !== null && !Number.isNaN(salaryMin) ? salaryMin : null;
    const normalizedMax = salaryMax !== null && !Number.isNaN(salaryMax) ? salaryMax : null;
    const isInternship = form.type === 'INTERNSHIP';
    const weeksNum = Number.parseInt(form.durationWeeks, 10);

    return {
      title: form.title.trim(),
      position: form.position.trim(),
      level: form.level,
      type: form.type,
      preferredBatch: isInternship ? form.preferredBatch.trim() : null,
      durationWeeks: isInternship && Number.isInteger(weeksNum) ? weeksNum : null,
      quantity: Number.parseInt(form.quantity, 10),
      city: form.city.trim(),
      address: form.address.trim() || null,
      workMode: form.workMode,
      salaryMin: normalizedMin,
      salaryMax: normalizedMax,
      salaryRange: buildAutoSalaryRange(form.salaryRange, normalizedMin, normalizedMax),
      deadline: dateInputToHoChiMinhIso(form.deadline),
      description: form.description.trim(),
      requirements: form.requirements.trim() || null,
      benefits: form.benefits.trim() || null,
    };
  };

  const buildSkillsPayload = (): HrJobSkillInput[] =>
    selectedSkills.map((skill) => ({
      skillId: skill.skillId,
      required: skill.required,
      minScore: skill.minScore,
    }));

  const handleAddSkill = () => {
    if (isReadOnly || !effectivePendingSkillId) {
      return;
    }
    const idNum = Number.parseInt(effectivePendingSkillId, 10);
    const catalogItem = availableSkills.find((s) => s.id === idNum);
    if (!catalogItem) {
      return;
    }
    setSelectedSkills((prev) => [
      ...prev,
      {
        skillId: catalogItem.id,
        skillCode: catalogItem.code,
        skillName: catalogItem.name,
        group: catalogItem.group,
        required: true,
        minScore: 60,
      },
    ]);
    setFieldErrors((prev) => {
      const next = { ...prev };
      delete next.skills;
      return next;
    });
    setSubmitError(null);
  };

  const handleRemoveSkill = (skillId: number) => {
    if (isReadOnly) {
      return;
    }
    setSelectedSkills((prev) => prev.filter((item) => item.skillId !== skillId));
  };

  const handleToggleSkillRequired = (skillId: number, required: boolean) => {
    if (isReadOnly) {
      return;
    }
    setSelectedSkills((prev) =>
      prev.map((item) => (item.skillId === skillId ? { ...item, required } : item)),
    );
    setFieldErrors((prev) => {
      const next = { ...prev };
      delete next.skills;
      return next;
    });
  };

  const handleChangeSkillScore = (skillId: number, minScore: number) => {
    if (isReadOnly) {
      return;
    }
    const clamped = Math.max(0, Math.min(100, minScore));
    setSelectedSkills((prev) =>
      prev.map((item) => (item.skillId === skillId ? { ...item, minScore: clamped } : item)),
    );
  };

  const focusStepForErrors = (errors: FieldErrors) => {
    const step1Keys: FieldErrorKey[] = [
      'title',
      'position',
      'preferredBatch',
      'durationWeeks',
      'quantity',
      'city',
      'salaryMin',
      'salaryMax',
      'deadline',
      'description',
    ];
    if (step1Keys.some((key) => Boolean(errors[key]))) {
      setStep(1);
    } else if (errors.skills) {
      setStep(2);
    }
  };

  /** Step 2 opens only once the step 1 fields are valid. */
  const goToSkillsStep = () => {
    const errors = isReadOnly ? {} : validateForm(false);
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      setStep(1);
      return;
    }
    setStep(2);
  };

  const handleSaveDraft = async () => {
    if (isReadOnly || savingMode !== null) {
      return;
    }
    const errors = validateForm(isApprovedEdit);
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      setSubmitError('Vui lòng kiểm tra lại các trường thông tin trước khi lưu nháp.');
      focusStepForErrors(errors);
      return;
    }

    setSavingMode('draft');
    setSubmitError(null);
    setSaveNotice(null);
    try {
      const payload = buildPayload();

      if (isApprovedEdit && persistedJobId !== null) {
        const saved = await updateHrJob(persistedJobId, {
          ...payload,
          skills: buildSkillsPayload(),
        });
        setJobDetail(saved);
        setSaveNotice('Đã cập nhật JD và chuyển trạng thái về Chờ duyệt.');
        return;
      }

      let saved =
        persistedJobId !== null
          ? await updateHrJob(persistedJobId, payload)
          : await createHrJob(payload);
      if (parsedRouteJobId === null) {
        setCreatedJobId(saved.id);
      }

      if (selectedSkills.length > 0 || (jobDetail?.skills && jobDetail.skills.length > 0)) {
        saved = await updateHrJobSkills(saved.id, buildSkillsPayload());
      }

      setJobDetail(saved);
      setSaveNotice('Đã lưu tin tuyển dụng thành công.');
    } catch (error: unknown) {
      setSubmitError(extractApiErrorMessage(error, 'Không thể lưu tin tuyển dụng.'));
    } finally {
      setSavingMode(null);
    }
  };

  const handleSubmitForReview = async () => {
    if (isReadOnly || savingMode !== null) {
      return;
    }
    const errors = validateForm(true);
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      setSubmitError(
        errors.skills ?? 'Vui lòng hoàn thiện đầy đủ thông tin và kỹ năng bắt buộc trước khi gửi.',
      );
      focusStepForErrors(errors);
      return;
    }

    setSavingMode('submit');
    setSubmitError(null);
    setSaveNotice(null);
    try {
      const payload = buildPayload();
      const skillsPayload = buildSkillsPayload();

      if (isApprovedEdit && persistedJobId !== null) {
        await updateHrJob(persistedJobId, {
          ...payload,
          skills: skillsPayload,
        });
        navigate('/hr/jobs', {
          replace: true,
          state: { notice: 'Đã cập nhật JD và chuyển trạng thái về Chờ duyệt.' },
        });
        return;
      }

      const saved =
        persistedJobId !== null
          ? await updateHrJob(persistedJobId, payload)
          : await createHrJob(payload);
      if (parsedRouteJobId === null) {
        setCreatedJobId(saved.id);
      }
      await updateHrJobSkills(saved.id, skillsPayload);
      await submitHrJob(saved.id);

      navigate('/hr/jobs', {
        replace: true,
        state: { notice: 'Đã gửi JD để cán bộ Rikkei duyệt.' },
      });
    } catch (error: unknown) {
      setSubmitError(extractApiErrorMessage(error, 'Không thể gửi duyệt tin tuyển dụng.'));
    } finally {
      setSavingMode(null);
    }
  };

  if (loading) {
    return (
      <section className="rj-stack-md">
        <div className="rj-surface-card">
          <ListSkeleton count={4} label="Đang tải biểu mẫu tin tuyển dụng..." />
        </div>
      </section>
    );
  }

  if (loadError) {
    return (
      <section className="rj-stack-md">
        <ErrorState
          headingLevel={1}
          title="Không thể mở trình soạn thảo JD"
          message={loadError}
          onRetry={isInvalidRouteId ? undefined : () => setReloadNonce((n) => n + 1)}
        />
        <div>
          <Link to="/hr/jobs" className="rj-btn rj-btn-secondary">
            <Icon name="arrow-left" size={16} />
            Quay lại danh sách JD
          </Link>
        </div>
      </section>
    );
  }

  const pageTitle =
    persistedJobId !== null
      ? isReadOnly
        ? 'Chi tiết tin tuyển dụng'
        : 'Chỉnh sửa tin tuyển dụng'
      : 'Tạo tin tuyển dụng mới';

  return (
    <section className="rj-stack-md">
      <header className="rj-cmd-header">
        <div className="rj-cmd-header-main">
          <span className="rj-cmd-kicker">
            <Link to="/hr/jobs" className="rj-link">
              Quản lý JD
            </Link>
            <span>/</span>
            <span>{persistedJobId !== null ? `#${persistedJobId}` : 'Tạo mới'}</span>
          </span>
          <div className="rj-row">
            <h1 className="rj-cmd-title">{pageTitle}</h1>
            {effectiveStatus && <JobStatusBadge status={effectiveStatus} />}
          </div>
          <p className="rj-cmd-sub">
            Hoàn thành thông tin công việc và danh sách kỹ năng yêu cầu để gửi cán bộ Rikkei duyệt.
          </p>
        </div>
        <div className="rj-cmd-actions">
          <Link to="/hr/jobs" className="rj-btn rj-btn-secondary">
            <Icon name="arrow-left" size={16} />
            Danh sách JD
          </Link>
        </div>
      </header>

      {effectiveStatus === 'REJECTED' && jobDetail?.rejectionReason && (
        <div className="rj-alert rj-alert-danger" role="alert">
          <Icon name="alert-circle" size={16} />
          <span>JD bị trả lại: {jobDetail.rejectionReason}</span>
        </div>
      )}

      {effectiveStatus === 'PENDING' && (
        <div className="rj-alert rj-alert-info" role="status">
          <Icon name="info" size={16} />
          <span>
            JD đang ở trạng thái Chờ duyệt và tạm khóa chỉnh sửa cho đến khi có kết quả duyệt.
          </span>
        </div>
      )}

      {effectiveStatus === 'CLOSED' && (
        <div className="rj-alert rj-alert-warning" role="status">
          <Icon name="lock" size={16} />
          <span>JD đã đóng và chỉ hỗ trợ chế độ xem.</span>
        </div>
      )}

      {isApprovedEdit && (
        <div className="rj-alert rj-alert-warning" role="status">
          <Icon name="alert-circle" size={16} />
          <span>Chỉnh sửa JD đã duyệt sẽ chuyển trạng thái về Chờ duyệt sau khi lưu.</span>
        </div>
      )}

      {saveNotice && (
        <div className="rj-alert rj-alert-success" role="status">
          <Icon name="check-circle" size={16} />
          <span>{saveNotice}</span>
        </div>
      )}

      {submitError && (
        <div className="rj-alert rj-alert-danger" role="alert">
          <Icon name="alert-circle" size={16} />
          <span>{submitError}</span>
        </div>
      )}

      <div className="rj-docked-panel">
        <div className="rj-docked-tabs" role="tablist" aria-label="Các bước soạn thảo JD">
          <button
            type="button"
            role="tab"
            id="wizard-tab-step-1"
            aria-selected={step === 1}
            aria-controls="wizard-panel-step-1"
            className={step === 1 ? 'rj-docked-tab is-active' : 'rj-docked-tab'}
            onClick={() => setStep(1)}
          >
            1. Thông tin chung
          </button>
          <button
            type="button"
            role="tab"
            id="wizard-tab-step-2"
            aria-selected={step === 2}
            aria-controls="wizard-panel-step-2"
            className={step === 2 ? 'rj-docked-tab is-active' : 'rj-docked-tab'}
            onClick={goToSkillsStep}
          >
            2. Kỹ năng yêu cầu ({selectedSkills.length})
          </button>
        </div>

        <div className="rj-docked-panel-body rj-stack-md">
          {step === 1 ? (
            <div
              id="wizard-panel-step-1"
              role="tabpanel"
              aria-labelledby="wizard-tab-step-1"
              className="rj-stack-md"
            >
              <div className="cp-form-section">
                <div className="rj-form-group">
                  <label htmlFor="hr-job-title" className="rj-label">
                    Tiêu đề tin tuyển dụng <span aria-hidden="true">*</span>
                  </label>
                  <input
                    id="hr-job-title"
                    type="text"
                    className="rj-input"
                    value={form.title}
                    disabled={isReadOnly}
                    aria-invalid={Boolean(fieldErrors.title)}
                    placeholder="VD: Thực tập sinh Backend Java"
                    onChange={(event) => updateFormField('title', event.target.value)}
                  />
                  {fieldErrors.title && <p className="rj-field-error">{fieldErrors.title}</p>}
                </div>

                <div className="cp-form-row">
                  <div className="rj-form-group">
                    <label htmlFor="hr-job-position" className="rj-label">
                      Vị trí tuyển dụng <span aria-hidden="true">*</span>
                    </label>
                    <input
                      id="hr-job-position"
                      type="text"
                      className="rj-input"
                      value={form.position}
                      disabled={isReadOnly}
                      aria-invalid={Boolean(fieldErrors.position)}
                      placeholder="VD: Backend Developer"
                      onChange={(event) => updateFormField('position', event.target.value)}
                    />
                    {fieldErrors.position && (
                      <p className="rj-field-error">{fieldErrors.position}</p>
                    )}
                  </div>

                  <div className="rj-form-group">
                    <label htmlFor="hr-job-level" className="rj-label">
                      Cấp bậc <span aria-hidden="true">*</span>
                    </label>
                    <select
                      id="hr-job-level"
                      className="rj-select"
                      value={form.level}
                      disabled={isReadOnly}
                      onChange={(event) => updateFormField('level', event.target.value as JobLevel)}
                    >
                      {JOB_LEVEL_OPTIONS.map((option) => (
                        <option key={option.value} value={option.value}>
                          {option.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="cp-form-row">
                  <div className="rj-form-group">
                    <label htmlFor="hr-job-type" className="rj-label">
                      Loại hình công việc <span aria-hidden="true">*</span>
                    </label>
                    <select
                      id="hr-job-type"
                      className="rj-select"
                      value={form.type}
                      disabled={isReadOnly}
                      onChange={(event) => updateFormField('type', event.target.value as JobType)}
                    >
                      {JOB_TYPE_OPTIONS.map((option) => (
                        <option key={option.value} value={option.value}>
                          {option.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="rj-form-group">
                    <label htmlFor="hr-job-work-mode" className="rj-label">
                      Hình thức làm việc <span aria-hidden="true">*</span>
                    </label>
                    <select
                      id="hr-job-work-mode"
                      className="rj-select"
                      value={form.workMode}
                      disabled={isReadOnly}
                      onChange={(event) =>
                        updateFormField('workMode', event.target.value as WorkMode)
                      }
                    >
                      {WORK_MODE_OPTIONS.map((option) => (
                        <option key={option.value} value={option.value}>
                          {option.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {form.type === 'INTERNSHIP' && (
                  <div className="cp-form-row">
                    <div className="rj-form-group">
                      <label htmlFor="hr-job-preferred-batch" className="rj-label">
                        Đợt thực tập dự kiến <span aria-hidden="true">*</span>
                      </label>
                      <input
                        id="hr-job-preferred-batch"
                        type="text"
                        className="rj-input"
                        value={form.preferredBatch}
                        disabled={isReadOnly}
                        aria-invalid={Boolean(fieldErrors.preferredBatch)}
                        placeholder="VD: Batch 2026-Q3"
                        onChange={(event) => updateFormField('preferredBatch', event.target.value)}
                      />
                      {fieldErrors.preferredBatch && (
                        <p className="rj-field-error">{fieldErrors.preferredBatch}</p>
                      )}
                    </div>

                    <div className="rj-form-group">
                      <label htmlFor="hr-job-duration-weeks" className="rj-label">
                        Số tuần thực tập <span aria-hidden="true">*</span>
                      </label>
                      <input
                        id="hr-job-duration-weeks"
                        type="number"
                        min={1}
                        step={1}
                        className="rj-input"
                        value={form.durationWeeks}
                        disabled={isReadOnly}
                        aria-invalid={Boolean(fieldErrors.durationWeeks)}
                        placeholder="VD: 12"
                        onChange={(event) => updateFormField('durationWeeks', event.target.value)}
                      />
                      {fieldErrors.durationWeeks && (
                        <p className="rj-field-error">{fieldErrors.durationWeeks}</p>
                      )}
                    </div>
                  </div>
                )}

                <div className="cp-form-row">
                  <div className="rj-form-group">
                    <label htmlFor="hr-job-quantity" className="rj-label">
                      Số lượng tuyển <span aria-hidden="true">*</span>
                    </label>
                    <input
                      id="hr-job-quantity"
                      type="number"
                      min={1}
                      step={1}
                      className="rj-input"
                      value={form.quantity}
                      disabled={isReadOnly}
                      aria-invalid={Boolean(fieldErrors.quantity)}
                      onChange={(event) => updateFormField('quantity', event.target.value)}
                    />
                    {fieldErrors.quantity && (
                      <p className="rj-field-error">{fieldErrors.quantity}</p>
                    )}
                  </div>

                  <div className="rj-form-group">
                    <label htmlFor="hr-job-deadline" className="rj-label">
                      Hạn nộp hồ sơ <span aria-hidden="true">*</span>
                    </label>
                    <input
                      id="hr-job-deadline"
                      type="date"
                      className="rj-input"
                      value={form.deadline}
                      disabled={isReadOnly}
                      aria-invalid={Boolean(fieldErrors.deadline)}
                      onChange={(event) => updateFormField('deadline', event.target.value)}
                    />
                    {fieldErrors.deadline && (
                      <p className="rj-field-error">{fieldErrors.deadline}</p>
                    )}
                  </div>
                </div>

                <div className="cp-form-row">
                  <div className="rj-form-group">
                    <label htmlFor="hr-job-city" className="rj-label">
                      Thành phố / Khu vực <span aria-hidden="true">*</span>
                    </label>
                    <input
                      id="hr-job-city"
                      type="text"
                      className="rj-input"
                      value={form.city}
                      disabled={isReadOnly}
                      aria-invalid={Boolean(fieldErrors.city)}
                      placeholder="VD: Hà Nội"
                      onChange={(event) => updateFormField('city', event.target.value)}
                    />
                    {fieldErrors.city && <p className="rj-field-error">{fieldErrors.city}</p>}
                  </div>

                  <div className="rj-form-group">
                    <label htmlFor="hr-job-address" className="rj-label">
                      Địa chỉ làm việc
                    </label>
                    <input
                      id="hr-job-address"
                      type="text"
                      className="rj-input"
                      value={form.address}
                      disabled={isReadOnly}
                      placeholder="VD: Tầng 21, Tòa nhà Sông Đà, Nam Từ Liêm"
                      onChange={(event) => updateFormField('address', event.target.value)}
                    />
                  </div>
                </div>

                <div className="cp-form-row">
                  <div className="rj-form-group">
                    <label htmlFor="hr-job-salary-min" className="rj-label">
                      Lương tối thiểu (VNĐ)
                    </label>
                    <input
                      id="hr-job-salary-min"
                      type="number"
                      min={0}
                      step="any"
                      className="rj-input"
                      value={form.salaryMin}
                      disabled={isReadOnly}
                      aria-invalid={Boolean(fieldErrors.salaryMin)}
                      placeholder="VD: 15000000"
                      onChange={(event) => updateFormField('salaryMin', event.target.value)}
                    />
                    {fieldErrors.salaryMin && (
                      <p className="rj-field-error">{fieldErrors.salaryMin}</p>
                    )}
                  </div>

                  <div className="rj-form-group">
                    <label htmlFor="hr-job-salary-max" className="rj-label">
                      Lương tối đa (VNĐ)
                    </label>
                    <input
                      id="hr-job-salary-max"
                      type="number"
                      min={0}
                      step="any"
                      className="rj-input"
                      value={form.salaryMax}
                      disabled={isReadOnly}
                      aria-invalid={Boolean(fieldErrors.salaryMax)}
                      placeholder="VD: 25000000"
                      onChange={(event) => updateFormField('salaryMax', event.target.value)}
                    />
                    {fieldErrors.salaryMax && (
                      <p className="rj-field-error">{fieldErrors.salaryMax}</p>
                    )}
                  </div>
                </div>

                <div className="rj-form-group">
                  <label htmlFor="hr-job-description" className="rj-label">
                    Mô tả công việc <span aria-hidden="true">*</span>
                  </label>
                  <textarea
                    id="hr-job-description"
                    className="rj-input cp-textarea"
                    rows={4}
                    value={form.description}
                    disabled={isReadOnly}
                    aria-invalid={Boolean(fieldErrors.description)}
                    placeholder="Mô tả trách nhiệm chính, dự án và công nghệ sử dụng..."
                    onChange={(event) => updateFormField('description', event.target.value)}
                  />
                  {fieldErrors.description && (
                    <p className="rj-field-error">{fieldErrors.description}</p>
                  )}
                </div>

                <div className="rj-form-group">
                  <label htmlFor="hr-job-requirements" className="rj-label">
                    Yêu cầu ứng viên
                  </label>
                  <textarea
                    id="hr-job-requirements"
                    className="rj-input cp-textarea"
                    rows={3}
                    value={form.requirements}
                    disabled={isReadOnly}
                    placeholder="Kinh nghiệm, kiến thức chuyên môn, ngoại ngữ..."
                    onChange={(event) => updateFormField('requirements', event.target.value)}
                  />
                </div>

                <div className="rj-form-group">
                  <label htmlFor="hr-job-benefits" className="rj-label">
                    Quyền lợi &amp; Phúc lợi
                  </label>
                  <textarea
                    id="hr-job-benefits"
                    className="rj-input cp-textarea"
                    rows={3}
                    value={form.benefits}
                    disabled={isReadOnly}
                    placeholder="Thưởng hiệu suất, bảo hiểm, cơ hội đào tạo..."
                    onChange={(event) => updateFormField('benefits', event.target.value)}
                  />
                </div>
              </div>
            </div>
          ) : (
            <div
              id="wizard-panel-step-2"
              role="tabpanel"
              aria-labelledby="wizard-tab-step-2"
              className="rj-stack-md"
            >
              <div className="rj-surface-card rj-surface-card--inset rj-stack-sm">
                <div className="rj-row-between">
                  <div>
                    <h2 className="rj-docked-panel-title">Danh sách kỹ năng yêu cầu</h2>
                    <p className="rj-cmd-sub">
                      Cần ít nhất 1 kỹ năng Bắt buộc và mức điểm tối thiểu từ 0 đến 100 khi gửi
                      duyệt.
                    </p>
                  </div>
                </div>

                {!isReadOnly && (
                  <div className="rj-row">
                    <div className="rj-form-group" style={{ flex: '1 1 16rem' }}>
                      <label htmlFor="hr-job-skill-select" className="rj-label">
                        Chọn kỹ năng từ danh mục
                      </label>
                      <select
                        id="hr-job-skill-select"
                        className="rj-select"
                        value={effectivePendingSkillId}
                        disabled={availableSkills.length === 0}
                        onChange={(event) => setPendingSkillId(event.target.value)}
                      >
                        {availableSkills.length === 0 ? (
                          <option value="">Đã chọn hết kỹ năng trong danh mục</option>
                        ) : (
                          availableSkills.map((skill) => (
                            <option key={skill.id} value={String(skill.id)}>
                              {skill.name} ({skill.group})
                            </option>
                          ))
                        )}
                      </select>
                    </div>
                    <button
                      type="button"
                      className="rj-btn rj-btn-secondary"
                      disabled={!effectivePendingSkillId}
                      onClick={handleAddSkill}
                    >
                      <Icon name="plus" size={16} />
                      Thêm kỹ năng
                    </button>
                  </div>
                )}

                {fieldErrors.skills && (
                  <p className="rj-field-error" role="alert">
                    {fieldErrors.skills}
                  </p>
                )}
              </div>

              {selectedSkills.length === 0 ? (
                <div className="rj-alert rj-alert-info" role="status">
                  <Icon name="info" size={16} />
                  <span>
                    Chưa có kỹ năng nào được chọn. Hãy thêm kỹ năng từ danh mục phía trên.
                  </span>
                </div>
              ) : (
                <div className="rj-stack-sm">
                  {selectedSkills.map((skill) => (
                    <div key={skill.skillId} className="rj-surface-card rj-stack-sm">
                      <div className="rj-row-between">
                        <div className="rj-row">
                          <strong>{skill.skillName}</strong>
                          <span className="rj-badge rj-badge-neutral">{skill.skillCode}</span>
                          <span
                            className={
                              skill.required ? 'rj-badge rj-badge-brand' : 'rj-badge rj-badge-info'
                            }
                          >
                            {skill.required ? 'Bắt buộc' : 'Ưu tiên'}
                          </span>
                        </div>

                        {!isReadOnly && (
                          <button
                            type="button"
                            className="rj-btn rj-btn-ghost rj-btn-sm"
                            aria-label={`Xóa kỹ năng ${skill.skillName}`}
                            onClick={() => handleRemoveSkill(skill.skillId)}
                          >
                            <Icon name="trash" size={15} />
                            Xóa
                          </button>
                        )}
                      </div>

                      <div className="rj-row-between">
                        <label className="rj-row" htmlFor={`skill-required-${skill.skillId}`}>
                          <input
                            id={`skill-required-${skill.skillId}`}
                            type="checkbox"
                            checked={skill.required}
                            disabled={isReadOnly}
                            onChange={(event) =>
                              handleToggleSkillRequired(skill.skillId, event.target.checked)
                            }
                          />
                          <span>Kỹ năng bắt buộc (bỏ chọn để đặt là Ưu tiên)</span>
                        </label>

                        <div className="rj-row">
                          <label htmlFor={`skill-score-${skill.skillId}`} className="rj-cand-meta">
                            Mức tối thiểu:
                          </label>
                          <input
                            id={`skill-score-${skill.skillId}`}
                            type="range"
                            min={0}
                            max={100}
                            step={5}
                            value={skill.minScore}
                            disabled={isReadOnly}
                            aria-label={`Mức tối thiểu cho ${skill.skillName}`}
                            style={{ accentColor: 'var(--rj-color-brand-primary)' }}
                            onChange={(event) =>
                              handleChangeSkillScore(skill.skillId, Number(event.target.value))
                            }
                          />
                          <span className="rj-badge rj-badge-brand rj-tabular-nums">
                            {skill.minScore}/100
                          </span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          <div className="rj-row-between">
            <div className="rj-row">
              {step === 2 && (
                <button
                  type="button"
                  className="rj-btn rj-btn-secondary"
                  onClick={() => setStep(1)}
                >
                  <Icon name="arrow-left" size={16} />
                  Quay lại bước 1
                </button>
              )}
            </div>

            <div className="rj-row">
              {step === 1 && (
                <button type="button" className="rj-btn rj-btn-secondary" onClick={goToSkillsStep}>
                  Tiếp theo: Kỹ năng yêu cầu
                  <Icon name="arrow-right" size={16} />
                </button>
              )}

              {!isReadOnly && (
                <button
                  type="button"
                  className="rj-btn rj-btn-secondary"
                  disabled={savingMode !== null}
                  onClick={handleSaveDraft}
                >
                  {savingMode === 'draft' ? 'Đang lưu...' : 'Lưu nháp'}
                </button>
              )}

              {!isReadOnly && (
                <button
                  type="button"
                  className="rj-btn rj-btn-primary"
                  disabled={savingMode !== null}
                  onClick={handleSubmitForReview}
                >
                  <Icon name="send" size={16} />
                  {savingMode === 'submit'
                    ? 'Đang gửi...'
                    : isApprovedEdit
                      ? 'Lưu & gửi duyệt lại'
                      : 'Gửi duyệt'}
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};

export default HrJobWizardPage;
