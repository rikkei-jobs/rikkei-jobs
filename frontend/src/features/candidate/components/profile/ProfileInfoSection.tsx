import React, { useRef, useState } from 'react';
import { SectionTitle } from '../../../../shared/components/SectionTitle';
import { Select } from '../../../../shared/components/Select';
import {
  getEffectiveMaxPastDateIso,
  isValidIsoCalendarDate,
} from '../../../../shared/utils/dateFormat';
import { EMAIL_PATTERN, VN_PHONE_PATTERN } from '../../api/profileApi';
import type { CandidateProfile, UpdateProfilePayload } from '../../api/profileTypes';

export interface ProfileInfoSectionProps {
  readonly profile: CandidateProfile;
  readonly saving: boolean;
  readonly error: string | null;
  readonly onSave: (payload: UpdateProfilePayload) => Promise<boolean> | void;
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

/** HS-02 "Thông tin" block; LMS-owned fields stay locked in the left rail. */
export const ProfileInfoSection: React.FC<ProfileInfoSectionProps> = ({
  profile,
  saving,
  error,
  onSave,
}) => {
  const [form, setForm] = useState<FormState>(() => toFormState(profile));
  const [errors, setErrors] = useState<Partial<Record<keyof FormState, string>>>({});

  const fullNameRef = useRef<HTMLInputElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const phoneRef = useRef<HTMLInputElement>(null);
  const dobRef = useRef<HTMLInputElement>(null);

  const update = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm((current) => ({ ...current, [key]: value }));
  };

  const validateAndFocus = (): boolean => {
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
      // Match backend @Past LocalDate (evaluated in UTC) by rejecting dates >= min(localToday, utcToday).
      if (!isValidIsoCalendarDate(form.dob) || form.dob >= getEffectiveMaxPastDateIso()) {
        next.dob = 'Ngày sinh phải là ngày trong quá khứ';
      }
    }
    setErrors(next);

    if (next.fullName) {
      fullNameRef.current?.focus();
    } else if (next.email) {
      emailRef.current?.focus();
    } else if (next.phone) {
      phoneRef.current?.focus();
    } else if (next.dob) {
      dobRef.current?.focus();
    }

    return Object.keys(next).length === 0;
  };

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!validateAndFocus()) {
      return;
    }
    void onSave({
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
    <section className="rj-surface-card rj-stack-md" aria-labelledby="hs02-info-heading">
      <SectionTitle id="hs02-info-heading" title="Thông tin" headingLevel={2} />

      <form className="hs-form-grid" onSubmit={handleSubmit} noValidate>
        <div className="rj-form-group">
          <label htmlFor="hs02-fullname" className="rj-label">
            Họ và tên
          </label>
          <input
            ref={fullNameRef}
            id="hs02-fullname"
            className="rj-input"
            value={form.fullName}
            onChange={(event) => update('fullName', event.target.value)}
            aria-invalid={errors.fullName ? 'true' : undefined}
            aria-describedby={errors.fullName ? 'hs02-fullname-error' : undefined}
            autoComplete="name"
          />
          {errors.fullName ? (
            <p id="hs02-fullname-error" className="rj-field-error">
              {errors.fullName}
            </p>
          ) : null}
        </div>

        <div className="rj-form-group">
          <label htmlFor="hs02-email" className="rj-label">
            Email
          </label>
          <input
            ref={emailRef}
            id="hs02-email"
            className="rj-input"
            type="email"
            value={form.email}
            onChange={(event) => update('email', event.target.value)}
            aria-invalid={errors.email ? 'true' : undefined}
            aria-describedby={errors.email ? 'hs02-email-error' : undefined}
            autoComplete="email"
          />
          {errors.email ? (
            <p id="hs02-email-error" className="rj-field-error">
              {errors.email}
            </p>
          ) : null}
        </div>

        <div className="rj-form-group">
          <label htmlFor="hs02-phone" className="rj-label">
            Số điện thoại
          </label>
          <input
            ref={phoneRef}
            id="hs02-phone"
            className="rj-input"
            inputMode="numeric"
            value={form.phone}
            onChange={(event) => update('phone', event.target.value)}
            aria-invalid={errors.phone ? 'true' : undefined}
            aria-describedby={errors.phone ? 'hs02-phone-error' : undefined}
            autoComplete="tel"
          />
          {errors.phone ? (
            <p id="hs02-phone-error" className="rj-field-error">
              {errors.phone}
            </p>
          ) : null}
        </div>

        <div className="rj-form-group">
          <label htmlFor="hs02-dob" className="rj-label">
            Ngày sinh
          </label>
          <input
            ref={dobRef}
            id="hs02-dob"
            className="rj-input"
            type="date"
            value={form.dob}
            onChange={(event) => update('dob', event.target.value)}
            aria-invalid={errors.dob ? 'true' : undefined}
            aria-describedby={errors.dob ? 'hs02-dob-error' : undefined}
          />
          {errors.dob ? (
            <p id="hs02-dob-error" className="rj-field-error">
              {errors.dob}
            </p>
          ) : null}
        </div>

        <Select
          id="hs02-gender"
          label="Giới tính"
          value={form.gender}
          onChange={(event) => update('gender', event.target.value as FormState['gender'])}
        >
          <option value="">Chưa chọn</option>
          <option value="MALE">Nam</option>
          <option value="FEMALE">Nữ</option>
          <option value="OTHER">Khác</option>
        </Select>

        <div className="rj-form-group hs-field-wide">
          <label htmlFor="hs02-address" className="rj-label">
            Địa chỉ
          </label>
          <input
            id="hs02-address"
            className="rj-input"
            value={form.address}
            onChange={(event) => update('address', event.target.value)}
            autoComplete="street-address"
          />
        </div>

        <div className="rj-form-group hs-field-wide">
          <label htmlFor="hs02-headline" className="rj-label">
            Tiêu đề nghề nghiệp
          </label>
          <input
            id="hs02-headline"
            className="rj-input"
            value={form.headline}
            onChange={(event) => update('headline', event.target.value)}
            placeholder="Ví dụ: Lập trình viên Backend"
          />
        </div>

        <div className="rj-form-group hs-field-wide">
          <label htmlFor="hs02-summary" className="rj-label">
            Giới thiệu
          </label>
          <textarea
            id="hs02-summary"
            className="rj-input hs-textarea"
            rows={4}
            value={form.summary}
            onChange={(event) => update('summary', event.target.value)}
          />
        </div>

        <div className="hs-field-wide">
          <label htmlFor="hs02-public" className="rj-row hs-checkbox-row">
            <input
              id="hs02-public"
              type="checkbox"
              checked={form.publicProfile}
              onChange={(event) => update('publicProfile', event.target.checked)}
            />
            <span>Công khai hồ sơ cho nhà tuyển dụng</span>
          </label>
        </div>

        {error ? (
          <p className="rj-alert rj-alert-danger hs-field-wide" role="alert">
            {error}
          </p>
        ) : null}

        <div className="rj-row hs-field-wide">
          <button type="submit" className="rj-btn rj-btn-primary" disabled={saving}>
            {saving ? 'Đang lưu...' : 'Lưu thông tin'}
          </button>
        </div>
      </form>
    </section>
  );
};
