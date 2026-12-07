import React, { useState } from 'react';
import { Icon } from '../../../../shared/components/Icon';
import { EMAIL_PATTERN, VN_PHONE_PATTERN } from '../../api/profileApi';
import type { CandidateProfile, UpdateProfilePayload } from '../../api/profileTypes';

export interface ProfileInfoSectionProps {
  readonly profile: CandidateProfile;
  readonly saving: boolean;
  readonly error: string | null;
  readonly onSave: (payload: UpdateProfilePayload) => void;
}

interface FormState {
  fullName: string;
  dob: string;
  gender: '' | 'MALE' | 'FEMALE' | 'OTHER';
  phone: string;
  email: string;
  address: string;
  headline: string;
  summary: string;
  publicProfile: boolean;
}

const toFormState = (profile: CandidateProfile): FormState => ({
  fullName: profile.fullName ?? '',
  dob: profile.dob ?? '',
  gender: profile.gender ?? '',
  phone: profile.phone ?? '',
  email: profile.email ?? '',
  address: profile.address ?? '',
  headline: profile.headline ?? '',
  summary: profile.summary ?? '',
  publicProfile: profile.publicProfile,
});

/** HS-02 "Thông tin" block; LMS-owned fields render as locked read-only rows. */
export const ProfileInfoSection: React.FC<ProfileInfoSectionProps> = ({
  profile,
  saving,
  error,
  onSave,
}) => {
  const [form, setForm] = useState<FormState>(() => toFormState(profile));
  const [errors, setErrors] = useState<Partial<Record<keyof FormState, string>>>({});

  const update = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm((current) => ({ ...current, [key]: value }));
  };

  const validate = (): boolean => {
    const next: Partial<Record<keyof FormState, string>> = {};
    if (!form.fullName.trim()) {
      next.fullName = 'Họ và tên không được để trống';
    }
    if (form.email.trim() && !EMAIL_PATTERN.test(form.email.trim())) {
      next.email = 'Email không đúng định dạng';
    }
    if (form.phone.trim() && !VN_PHONE_PATTERN.test(form.phone.trim())) {
      next.phone = 'Số điện thoại phải gồm 10 chữ số và bắt đầu bằng 0';
    }
    if (form.dob) {
      const dob = new Date(form.dob);
      if (Number.isNaN(dob.getTime()) || dob.getTime() > Date.now()) {
        next.dob = 'Ngày sinh phải là ngày trong quá khứ';
      }
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!validate()) {
      return;
    }
    onSave({
      fullName: form.fullName.trim(),
      dob: form.dob || null,
      gender: form.gender || null,
      phone: form.phone.trim() || null,
      email: form.email.trim() || null,
      address: form.address.trim() || null,
      avatarUrl: profile.avatarUrl,
      headline: form.headline.trim() || null,
      summary: form.summary.trim() || null,
      publicProfile: form.publicProfile,
    });
  };

  return (
    <section className="hs02-card" aria-labelledby="hs02-info-heading">
      <header className="hs02-card-head">
        <h2 id="hs02-info-heading" className="hs02-card-title">
          Thông tin
        </h2>
      </header>

      <div className="hs02-lms-block">
        <p className="hs02-lms-label">
          <Icon name="lock" size={16} aria-hidden />
          Lấy từ LMS
        </p>
        <dl className="hs02-lms-list">
          <div>
            <dt>Hệ</dt>
            <dd>{profile.program ?? 'Chưa có'}</dd>
          </div>
          <div>
            <dt>Lớp</dt>
            <dd>{profile.classCode ?? 'Chưa có'}</dd>
          </div>
          <div>
            <dt>Khoá</dt>
            <dd>{profile.courseName ?? 'Chưa có'}</dd>
          </div>
        </dl>
      </div>

      <form className="hs02-form" onSubmit={handleSubmit} noValidate>
        <div className="hs02-field">
          <label htmlFor="hs02-fullname">Họ và tên</label>
          <input
            id="hs02-fullname"
            className="rj-input"
            value={form.fullName}
            onChange={(event) => update('fullName', event.target.value)}
            aria-invalid={errors.fullName ? 'true' : undefined}
            autoComplete="name"
          />
          {errors.fullName ? <p className="hs02-field-error">{errors.fullName}</p> : null}
        </div>

        <div className="hs02-field">
          <label htmlFor="hs02-email">Email</label>
          <input
            id="hs02-email"
            className="rj-input"
            type="email"
            value={form.email}
            onChange={(event) => update('email', event.target.value)}
            aria-invalid={errors.email ? 'true' : undefined}
            autoComplete="email"
          />
          {errors.email ? <p className="hs02-field-error">{errors.email}</p> : null}
        </div>

        <div className="hs02-field">
          <label htmlFor="hs02-phone">Số điện thoại</label>
          <input
            id="hs02-phone"
            className="rj-input"
            inputMode="numeric"
            value={form.phone}
            onChange={(event) => update('phone', event.target.value)}
            aria-invalid={errors.phone ? 'true' : undefined}
            autoComplete="tel"
          />
          {errors.phone ? <p className="hs02-field-error">{errors.phone}</p> : null}
        </div>

        <div className="hs02-field">
          <label htmlFor="hs02-dob">Ngày sinh</label>
          <input
            id="hs02-dob"
            className="rj-input"
            type="date"
            value={form.dob}
            onChange={(event) => update('dob', event.target.value)}
            aria-invalid={errors.dob ? 'true' : undefined}
          />
          {errors.dob ? <p className="hs02-field-error">{errors.dob}</p> : null}
        </div>

        <div className="hs02-field">
          <label htmlFor="hs02-gender">Giới tính</label>
          <select
            id="hs02-gender"
            className="rj-input"
            value={form.gender}
            onChange={(event) =>
              update('gender', event.target.value as FormState['gender'])
            }
          >
            <option value="">Chưa chọn</option>
            <option value="MALE">Nam</option>
            <option value="FEMALE">Nữ</option>
            <option value="OTHER">Khác</option>
          </select>
        </div>

        <div className="hs02-field hs02-field-wide">
          <label htmlFor="hs02-address">Địa chỉ</label>
          <input
            id="hs02-address"
            className="rj-input"
            value={form.address}
            onChange={(event) => update('address', event.target.value)}
            autoComplete="street-address"
          />
        </div>

        <div className="hs02-field hs02-field-wide">
          <label htmlFor="hs02-headline">Tiêu đề nghề nghiệp</label>
          <input
            id="hs02-headline"
            className="rj-input"
            value={form.headline}
            onChange={(event) => update('headline', event.target.value)}
            placeholder="Ví dụ: Lập trình viên Backend"
          />
        </div>

        <div className="hs02-field hs02-field-wide">
          <label htmlFor="hs02-summary">Giới thiệu</label>
          <textarea
            id="hs02-summary"
            className="rj-input hs02-textarea"
            rows={4}
            value={form.summary}
            onChange={(event) => update('summary', event.target.value)}
          />
        </div>

        <div className="hs02-field hs02-field-wide hs02-toggle">
          <label htmlFor="hs02-public">
            <input
              id="hs02-public"
              type="checkbox"
              checked={form.publicProfile}
              onChange={(event) => update('publicProfile', event.target.checked)}
            />
            Công khai hồ sơ cho nhà tuyển dụng
          </label>
        </div>

        {error ? (
          <p className="hs02-alert" role="alert">
            {error}
          </p>
        ) : null}

        <div className="hs02-actions hs02-field-wide">
          <button type="submit" className="rj-btn rj-btn-primary" disabled={saving}>
            {saving ? 'Đang lưu...' : 'Lưu thông tin'}
          </button>
        </div>
      </form>
    </section>
  );
};
