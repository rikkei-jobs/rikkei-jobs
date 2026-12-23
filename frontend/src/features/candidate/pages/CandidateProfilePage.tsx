import React, { useCallback, useEffect, useState } from 'react';
import { Link, useInRouterContext } from 'react-router-dom';
import { ErrorState } from '../../../shared/components/ErrorState';
import { Icon } from '../../../shared/components/Icon';
import { ListSkeleton } from '../../../shared/components/ListSkeleton';
import { PageHeader } from '../../../shared/components/PageHeader';
import { formatDisplayDate } from '../../../shared/utils/dateFormat';
import { fetchMySkills, type SkillProfileItem } from '../api/skillProfile';
import {
  createCertificate,
  createEducation,
  deleteCertificate,
  deleteEducation,
  fetchMyCertificates,
  fetchMyEducations,
  fetchMyProfile,
  mapProfileError,
  updateCertificate,
  updateEducation,
  updateMyProfile,
  updateSelfSkills,
  uploadCandidateFile,
} from '../api/profileApi';
import type {
  CandidateProfile,
  Certificate,
  CertificatePayload,
  Education,
  EducationPayload,
  SelfSkillPayload,
  UpdateProfilePayload,
  UploadedFile,
} from '../api/profileTypes';
import type { ProfileVisibilityState } from '../api/visibilityTypes';
import { CertificateSection } from '../components/profile/CertificateSection';
import { EducationSection } from '../components/profile/EducationSection';
import { ProfileInfoSection } from '../components/profile/ProfileInfoSection';
import { ProfileVisibilitySection } from '../components/profile/ProfileVisibilitySection';
import { SelfSkillsSection } from '../components/profile/SelfSkillsSection';
import { CandidateWorkExperienceSection } from '../../recruitment';
import { CandidateInternships } from '../../internship';

type LoadState =
  | { readonly kind: 'loading' }
  | { readonly kind: 'error'; readonly message: string }
  | {
      readonly kind: 'ready';
      readonly profile: CandidateProfile;
      readonly educations: readonly Education[];
      readonly certificates: readonly Certificate[];
      readonly skills: readonly SkillProfileItem[];
    };

/** HS-02 "Hồ sơ của tôi" screen: identity summary, sticky LMS rail, and 4 profile sections. */
export const CandidateProfilePage: React.FC = () => {
  const inRouter = useInRouterContext();
  const [state, setState] = useState<LoadState>({ kind: 'loading' });
  const [visibilityState, setVisibilityState] = useState<ProfileVisibilityState | null>(null);
  const [busy, setBusy] = useState(false);
  const [infoError, setInfoError] = useState<string | null>(null);
  const [infoSaved, setInfoSaved] = useState(false);
  const [educationError, setEducationError] = useState<string | null>(null);
  const [certificateError, setCertificateError] = useState<string | null>(null);
  const [skillError, setSkillError] = useState<string | null>(null);

  const load = useCallback(async (signal?: AbortSignal) => {
    try {
      const [profile, educations, certificates, skills] = await Promise.all([
        fetchMyProfile(signal),
        fetchMyEducations(signal),
        fetchMyCertificates(signal),
        fetchMySkills(signal),
      ]);
      if (!signal?.aborted) {
        setState({ kind: 'ready', profile, educations, certificates, skills });
      }
    } catch (err: unknown) {
      const message = mapProfileError(err);
      if (message && !signal?.aborted) {
        setState({ kind: 'error', message });
      }
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const run = async () => {
      await load(controller.signal);
    };
    void run();
    return () => controller.abort();
  }, [load]);

  const refreshLists = useCallback(async () => {
    const [profile, educations, certificates, skills] = await Promise.all([
      fetchMyProfile(),
      fetchMyEducations(),
      fetchMyCertificates(),
      fetchMySkills(),
    ]);
    setState({ kind: 'ready', profile, educations, certificates, skills });
  }, []);

  const runAction = useCallback(
    async (
      action: () => Promise<unknown>,
      setError: (message: string | null) => void,
    ): Promise<boolean> => {
      setBusy(true);
      setError(null);
      try {
        await action();
        await refreshLists();
        return true;
      } catch (err: unknown) {
        setError(mapProfileError(err) || 'Thao tác không thành công. Vui lòng thử lại.');
        return false;
      } finally {
        setBusy(false);
      }
    },
    [refreshLists],
  );

  if (state.kind === 'loading') {
    return (
      <section className="rj-page rj-stack-lg" aria-busy="true">
        <ListSkeleton variant="card" count={3} label="Đang tải hồ sơ..." />
      </section>
    );
  }

  if (state.kind === 'error') {
    return (
      <section className="rj-page rj-stack-lg">
        <ErrorState
          headingLevel={1}
          message={state.message}
          onRetry={() => {
            setState({ kind: 'loading' });
            void load();
          }}
        />
      </section>
    );
  }

  const { profile, educations, certificates, skills } = state;

  const hasPersonalInfo = Boolean(
    profile.fullName?.trim() && profile.email?.trim() && profile.phone?.trim() && profile.dob,
  );
  const hasEducation = educations.length > 0;
  const hasSkills = skills.some((s) => s.selfScore !== null || s.verifiedScore !== null);
  const hasCertificates = certificates.length > 0;
  const completedCount = [hasPersonalInfo, hasEducation, hasSkills, hasCertificates].filter(
    Boolean,
  ).length;
  const completenessPercent = Math.round((completedCount / 4) * 100);
  const hasLmsData = Boolean(
    profile.program?.trim() || profile.classCode?.trim() || profile.courseName?.trim(),
  );

  const visibilitySummary = (() => {
    if (visibilityState === null) {
      return profile.publicProfile
        ? {
            badgeLabel: 'Đang kiểm tra...',
            badgeClass: 'rj-badge-neutral',
            hrLabel: 'Đang kiểm tra...',
          }
        : {
            badgeLabel: 'Riêng tư',
            badgeClass: 'rj-badge-neutral',
            hrLabel: 'Đang riêng tư',
          };
    }
    if (visibilityState.visibility === 'PUBLIC' && visibilityState.visibleToRecruiters) {
      return {
        badgeLabel: 'Công khai',
        badgeClass: 'rj-badge-success',
        hrLabel: 'Đang công khai',
      };
    }
    if (visibilityState.visibility === 'PENDING') {
      return {
        badgeLabel: 'Chờ duyệt',
        badgeClass: 'rj-badge-warning',
        hrLabel: 'Chưa công khai (chờ duyệt)',
      };
    }
    if (visibilityState.visibility === 'REJECTED') {
      return {
        badgeLabel: 'Bị trả lại',
        badgeClass: 'rj-badge-error',
        hrLabel: 'Chưa công khai (bị trả lại)',
      };
    }
    return {
      badgeLabel: 'Riêng tư',
      badgeClass: 'rj-badge-neutral',
      hrLabel: 'Đang riêng tư',
    };
  })();

  // Fallback to a plain anchor when rendered outside Router in isolated unit tests.
  const portfolioAction = inRouter ? (
    <Link to="/candidate/portfolio" className="rj-btn rj-btn-secondary">
      Mở Portfolio
    </Link>
  ) : (
    <a href="/candidate/portfolio" className="rj-btn rj-btn-secondary">
      Mở Portfolio
    </a>
  );

  const handleSaveInfo = async (payload: UpdateProfilePayload): Promise<boolean> => {
    setInfoSaved(false);
    const saved = await runAction(() => updateMyProfile(payload), setInfoError);
    setInfoSaved(saved);
    return saved;
  };

  const handleCreateEducation = (payload: EducationPayload): Promise<boolean> =>
    runAction(() => createEducation(payload), setEducationError);

  const handleUpdateEducation = (id: number, payload: EducationPayload): Promise<boolean> =>
    runAction(() => updateEducation(id, payload), setEducationError);

  const handleDeleteEducation = (id: number): Promise<boolean> =>
    runAction(() => deleteEducation(id), setEducationError);

  const handleCertificateCreate = (payload: CertificatePayload): Promise<boolean> =>
    runAction(() => createCertificate(payload), setCertificateError);

  const handleCertificateUpdate = (id: number, payload: CertificatePayload): Promise<boolean> =>
    runAction(() => updateCertificate(id, payload), setCertificateError);

  const handleCertificateDelete = (id: number): Promise<boolean> =>
    runAction(() => deleteCertificate(id), setCertificateError);

  const handleSelfSkills = (payload: readonly SelfSkillPayload[]): Promise<boolean> =>
    runAction(() => updateSelfSkills(payload), setSkillError);

  const handleUpload = async (file: File): Promise<UploadedFile> => uploadCandidateFile(file);

  return (
    <section className="rj-page rj-stack-lg" aria-label="Hồ sơ của tôi">
      <PageHeader
        headingLevel={1}
        title="Hồ sơ của tôi"
        subtitle="Quản lý thông tin cá nhân, học vấn, kỹ năng tự đánh giá và chứng chỉ của bạn."
        actions={portfolioAction}
      />

      <ProfileVisibilitySection onVisibilityChange={setVisibilityState} />

      <section
        className="rj-surface-card rj-card-accent-top rj-row-between"
        aria-label="Tóm tắt hồ sơ và mức độ hoàn thiện"
      >
        <div className="rj-stack-xs rj-flex-1 rj-min-w-0">
          <div className="rj-row">
            <strong className="rj-section-title-heading">
              {profile.fullName?.trim() || 'Ứng viên'}
            </strong>
            <span className={`rj-badge ${visibilitySummary.badgeClass}`}>
              {visibilitySummary.badgeLabel}
            </span>
            <span className={`rj-badge ${hasLmsData ? 'rj-badge-info' : 'rj-badge-neutral'}`}>
              {hasLmsData ? 'Đã đồng bộ LMS' : 'Chưa có dữ liệu LMS'}
            </span>
          </div>
          {profile.headline ? (
            <p className="rj-section-title-subtitle">{profile.headline}</p>
          ) : null}
          <p className="rj-form-hint rj-tabular-nums">
            Hoàn thiện hồ sơ: <strong>{completedCount}/4 mục</strong> ({completenessPercent}%)
          </p>
          <div
            className="rj-progress-track"
            role="progressbar"
            aria-label="Mức độ hoàn thiện hồ sơ"
            aria-valuemin={0}
            aria-valuemax={4}
            aria-valuenow={completedCount}
          >
            <div
              className="rj-progress-fill"
              style={{ transform: `scaleX(${completenessPercent / 100})` }}
            />
          </div>
        </div>
      </section>

      <div className="hs-profile-split">
        <aside className="rj-sticky-pane rj-stack-md" aria-label="Thông tin cố định và tóm tắt">
          <section
            className="rj-surface-card rj-surface-card--inset hs-lms-box hs-spec-stack rj-stack-sm"
            aria-label="Thông tin LMS"
          >
            <p className="rj-row rj-form-hint">
              <Icon name="lock" size={16} aria-hidden />
              <span>Lấy từ LMS</span>
            </p>
            <dl className="rj-spec-dl">
              <div className="rj-spec-row">
                <dt>Hệ</dt>
                <dd>{profile.program ?? 'Chưa có'}</dd>
              </div>
              <div className="rj-spec-row">
                <dt>Lớp</dt>
                <dd>{profile.classCode ?? 'Chưa có'}</dd>
              </div>
              <div className="rj-spec-row">
                <dt>Khoá</dt>
                <dd>{profile.courseName ?? 'Chưa có'}</dd>
              </div>
            </dl>
          </section>

          <section
            className="rj-surface-card hs-spec-stack rj-stack-sm"
            aria-label="Tóm tắt liên hệ"
          >
            <h2 className="rj-section-title-heading">Tóm tắt liên hệ</h2>
            <dl className="rj-spec-dl">
              <div className="rj-spec-row">
                <dt>Email</dt>
                <dd>{profile.email?.trim() || 'Chưa cập nhật'}</dd>
              </div>
              <div className="rj-spec-row">
                <dt>Số điện thoại</dt>
                <dd className="rj-tabular-nums">{profile.phone?.trim() || 'Chưa cập nhật'}</dd>
              </div>
              <div className="rj-spec-row">
                <dt>Ngày sinh</dt>
                <dd className="rj-tabular-nums">
                  {profile.dob ? formatDisplayDate(profile.dob) : 'Chưa cập nhật'}
                </dd>
              </div>
              <div className="rj-spec-row">
                <dt>Hiển thị với HR</dt>
                <dd>{visibilitySummary.hrLabel}</dd>
              </div>
            </dl>
          </section>
        </aside>

        <div className="rj-stack-md rj-min-w-0">
          <ProfileInfoSection
            key={profile.updatedAt ?? 'profile'}
            profile={profile}
            saving={busy}
            error={infoError}
            saved={infoSaved}
            onSave={handleSaveInfo}
          />

          <EducationSection
            items={educations}
            busy={busy}
            error={educationError}
            onCreate={handleCreateEducation}
            onUpdate={handleUpdateEducation}
            onDelete={handleDeleteEducation}
            onClearError={() => setEducationError(null)}
          />

          <SelfSkillsSection
            items={skills}
            busy={busy}
            error={skillError}
            onSave={handleSelfSkills}
          />

          <CertificateSection
            items={certificates}
            busy={busy}
            error={certificateError}
            onCreate={handleCertificateCreate}
            onUpdate={handleCertificateUpdate}
            onDelete={handleCertificateDelete}
            onUpload={handleUpload}
            onClearError={() => setCertificateError(null)}
          />

          <CandidateWorkExperienceSection />

          <CandidateInternships useMe selfUserId={profile.userId} headingLevel={2} quietNotFound />
        </div>
      </div>
    </section>
  );
};

export default CandidateProfilePage;
