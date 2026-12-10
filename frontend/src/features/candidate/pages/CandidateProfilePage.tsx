import React, { useCallback, useEffect, useState } from 'react';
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
import { CertificateSection } from '../components/profile/CertificateSection';
import { EducationSection } from '../components/profile/EducationSection';
import { ProfileInfoSection } from '../components/profile/ProfileInfoSection';
import { ProfileVisibilitySection } from '../components/profile/ProfileVisibilitySection';
import { SelfSkillsSection } from '../components/profile/SelfSkillsSection';
import '../profile.css';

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

/** HS-02 "Hồ sơ của tôi" screen: info, education, self-assessed skills and certificates. */
export const CandidateProfilePage: React.FC = () => {
  const [state, setState] = useState<LoadState>({ kind: 'loading' });
  const [busy, setBusy] = useState(false);
  const [infoError, setInfoError] = useState<string | null>(null);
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
    async (action: () => Promise<unknown>, setError: (message: string | null) => void) => {
      setBusy(true);
      setError(null);
      try {
        await action();
        await refreshLists();
      } catch (err: unknown) {
        setError(mapProfileError(err) || 'Thao tác không thành công. Vui lòng thử lại.');
      } finally {
        setBusy(false);
      }
    },
    [refreshLists],
  );

  if (state.kind === 'loading') {
    return (
      <section className="hs02-page" aria-busy="true">
        <p className="hs02-empty">Đang tải hồ sơ...</p>
      </section>
    );
  }

  if (state.kind === 'error') {
    return (
      <section className="hs02-page">
        <p className="hs02-alert" role="alert">
          {state.message}
        </p>
        <button
          type="button"
          className="rj-btn rj-btn-secondary"
          onClick={() => {
            setState({ kind: 'loading' });
            void load();
          }}
        >
          Thử lại
        </button>
      </section>
    );
  }

  const { profile, educations, certificates, skills } = state;

  const handleSaveInfo = (payload: UpdateProfilePayload) =>
    void runAction(() => updateMyProfile(payload), setInfoError);

  const handleCreateEducation = (payload: EducationPayload) =>
    void runAction(() => createEducation(payload), setEducationError);

  const handleUpdateEducation = (id: number, payload: EducationPayload) =>
    void runAction(() => updateEducation(id, payload), setEducationError);

  const handleDeleteEducation = (id: number) =>
    void runAction(() => deleteEducation(id), setEducationError);

  const handleCertificateCreate = (payload: CertificatePayload) =>
    void runAction(() => createCertificate(payload), setCertificateError);

  const handleCertificateUpdate = (id: number, payload: CertificatePayload) =>
    void runAction(() => updateCertificate(id, payload), setCertificateError);

  const handleCertificateDelete = (id: number) =>
    void runAction(() => deleteCertificate(id), setCertificateError);

  const handleSelfSkills = (payload: readonly SelfSkillPayload[]) =>
    void runAction(() => updateSelfSkills(payload), setSkillError);

  const handleUpload = async (file: File): Promise<UploadedFile> => uploadCandidateFile(file);

  return (
    <section className="hs02-page" aria-labelledby="hs02-heading">
      <header className="hs02-page-head">
        <h1 id="hs02-heading" className="hs02-heading">
          Hồ sơ của tôi
        </h1>
        <p className="hs02-subtitle">
          Quản lý thông tin cá nhân, học vấn, kỹ năng tự đánh giá và chứng chỉ của bạn.
        </p>
      </header>

      <ProfileVisibilitySection />

      <ProfileInfoSection
        key={profile.updatedAt ?? 'profile'}
        profile={profile}
        saving={busy}
        error={infoError}
        onSave={handleSaveInfo}
      />

      <EducationSection
        items={educations}
        busy={busy}
        error={educationError}
        onCreate={handleCreateEducation}
        onUpdate={handleUpdateEducation}
        onDelete={handleDeleteEducation}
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
      />
    </section>
  );
};

export default CandidateProfilePage;
