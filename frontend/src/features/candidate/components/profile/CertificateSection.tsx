import React, { useRef, useState } from 'react';
import { Icon } from '../../../../shared/components/Icon';
import { requestBlob } from '../../../../shared/api/httpClient';
import type { Certificate, CertificatePayload, UploadedFile } from '../../api/profileTypes';

export interface CertificateSectionProps {
  readonly items: readonly Certificate[];
  readonly busy: boolean;
  readonly error: string | null;
  readonly onCreate: (payload: CertificatePayload) => void;
  readonly onUpdate: (id: number, payload: CertificatePayload) => void;
  readonly onDelete: (id: number) => void;
  readonly onUpload: (file: File) => Promise<UploadedFile>;
}

interface FormState {
  name: string;
  issuer: string;
  issuedAt: string;
  expiresAt: string;
  fileUrl: string;
  fileType: '' | 'PDF' | 'JPG' | 'PNG';
}

const EMPTY_FORM: FormState = {
  name: '',
  issuer: '',
  issuedAt: '',
  expiresAt: '',
  fileUrl: '',
  fileType: '',
};

/** HS-02 "Chứng chỉ" block with optional file attachment (PDF/JPG/PNG, max 5 MB). */
export const CertificateSection: React.FC<CertificateSectionProps> = ({
  items,
  busy,
  error,
  onCreate,
  onUpdate,
  onDelete,
  onUpload,
}) => {
  const [editingId, setEditingId] = useState<number | 'new' | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [formError, setFormError] = useState<string | null>(null);
  const [attachmentError, setAttachmentError] = useState<string | null>(null);
  const [openingId, setOpeningId] = useState<number | null>(null);
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const startCreate = () => {
    setEditingId('new');
    setForm(EMPTY_FORM);
    setFormError(null);
  };

  const startEdit = (item: Certificate) => {
    setEditingId(item.id);
    setForm({
      name: item.name,
      issuer: item.issuer ?? '',
      issuedAt: item.issuedAt ?? '',
      expiresAt: item.expiresAt ?? '',
      fileUrl: item.fileUrl ?? '',
      fileType: item.fileType ?? '',
    });
    setFormError(null);
  };

  const cancel = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setFormError(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) {
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setFormError('Tệp tải lên vượt quá dung lượng cho phép (tối đa 5 MB)');
      event.target.value = '';
      return;
    }
    setUploading(true);
    setFormError(null);
    try {
      const uploaded = await onUpload(file);
      setForm((current) => ({
        ...current,
        fileUrl: uploaded.url,
        fileType: uploaded.fileType,
      }));
    } catch {
      setFormError('Không thể tải tệp lên. Chỉ chấp nhận PDF, JPG hoặc PNG tối đa 5 MB.');
    } finally {
      setUploading(false);
    }
  };

  // The files endpoint requires the in-memory Bearer token, so a plain <a href> would 401.
  // Fetch the bytes through httpClient and open a short-lived object URL instead.
  const openAttachment = async (item: Certificate) => {
    if (!item.fileUrl || openingId !== null) {
      return;
    }
    setOpeningId(item.id);
    setAttachmentError(null);
    try {
      const { blob } = await requestBlob(item.fileUrl, { method: 'GET' });
      const objectUrl = URL.createObjectURL(blob);
      const opened = window.open(objectUrl, '_blank', 'noopener,noreferrer');
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 60_000);
      if (!opened) {
        setAttachmentError('Trình duyệt đã chặn thẻ mới. Vui lòng cho phép cửa sổ bật lên.');
      }
    } catch {
      setAttachmentError('Không thể mở tệp đính kèm. Vui lòng thử lại sau.');
    } finally {
      setOpeningId(null);
    }
  };

  const submit = (event: React.FormEvent) => {    event.preventDefault();
    if (!form.name.trim()) {
      setFormError('Tên chứng chỉ không được để trống');
      return;
    }
    if (form.issuedAt && form.expiresAt && form.expiresAt < form.issuedAt) {
      setFormError('Ngày hết hạn phải sau hoặc bằng ngày cấp');
      return;
    }
    const payload: CertificatePayload = {
      name: form.name.trim(),
      issuer: form.issuer.trim() || null,
      issuedAt: form.issuedAt || null,
      expiresAt: form.expiresAt || null,
      fileUrl: form.fileUrl || null,
      fileType: form.fileType || null,
    };
    if (editingId === 'new') {
      onCreate(payload);
    } else if (typeof editingId === 'number') {
      onUpdate(editingId, payload);
    }
    cancel();
  };

  return (
    <section className="hs02-card" aria-labelledby="hs02-certificate-heading">
      <header className="hs02-card-head">
        <h2 id="hs02-certificate-heading" className="hs02-card-title">
          Chứng chỉ
        </h2>
        {editingId === null ? (
          <button type="button" className="rj-btn rj-btn-secondary" onClick={startCreate} disabled={busy}>
            <Icon name="pencil" size={16} aria-hidden />
            Thêm chứng chỉ
          </button>
        ) : null}
      </header>

      {items.length === 0 && editingId === null ? (
        <p className="hs02-empty">Chưa có chứng chỉ nào.</p>
      ) : null}

      <ul className="hs02-list">
        {items.map((item) => (
          <li key={item.id} className="hs02-list-item">
            <div>
              <p className="hs02-item-title">{item.name}</p>
              <p className="hs02-item-meta">
                {[item.issuer, formatDate(item.issuedAt), item.expiresAt ? `Hết hạn ${formatDate(item.expiresAt)}` : null]
                  .filter(Boolean)
                  .join(' · ') || 'Chưa cập nhật'}
              </p>
              {item.fileUrl ? (
                <p className="hs02-item-note">
                  <button
                    type="button"
                    className="hs02-file-link"
                    onClick={() => void openAttachment(item)}
                    disabled={openingId !== null}
                    aria-busy={openingId === item.id}
                  >
                    <Icon name="file-text" size={16} aria-hidden />
                    {openingId === item.id ? 'Đang mở tệp...' : 'Xem tệp đính kèm'}
                    {item.fileType ? ` (${item.fileType})` : ''}
                  </button>
                </p>
              ) : null}
            </div>
            <div className="hs02-item-actions">
              <button
                type="button"
                className="rj-btn rj-btn-ghost"
                onClick={() => startEdit(item)}
                disabled={busy}
                aria-label={`Sửa chứng chỉ ${item.name}`}
              >
                Sửa
              </button>
              <button
                type="button"
                className="rj-btn rj-btn-ghost"
                onClick={() => onDelete(item.id)}
                disabled={busy}
                aria-label={`Xoá chứng chỉ ${item.name}`}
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
            <label htmlFor="hs02-cert-name">Tên chứng chỉ</label>
            <input
              id="hs02-cert-name"
              className="rj-input"
              value={form.name}
              onChange={(event) => setForm({ ...form, name: event.target.value })}
            />
          </div>
          <div className="hs02-field">
            <label htmlFor="hs02-cert-issuer">Đơn vị cấp</label>
            <input
              id="hs02-cert-issuer"
              className="rj-input"
              value={form.issuer}
              onChange={(event) => setForm({ ...form, issuer: event.target.value })}
            />
          </div>
          <div className="hs02-field">
            <label htmlFor="hs02-cert-issued">Ngày cấp</label>
            <input
              id="hs02-cert-issued"
              className="rj-input"
              type="date"
              value={form.issuedAt}
              onChange={(event) => setForm({ ...form, issuedAt: event.target.value })}
            />
          </div>
          <div className="hs02-field">
            <label htmlFor="hs02-cert-expires">Ngày hết hạn</label>
            <input
              id="hs02-cert-expires"
              className="rj-input"
              type="date"
              value={form.expiresAt}
              onChange={(event) => setForm({ ...form, expiresAt: event.target.value })}
            />
          </div>
          <div className="hs02-field hs02-field-wide">
            <label htmlFor="hs02-cert-file">Tệp đính kèm (PDF, JPG, PNG tối đa 5 MB)</label>
            <input
              id="hs02-cert-file"
              ref={fileInputRef}
              className="rj-input"
              type="file"
              accept="application/pdf,image/jpeg,image/png"
              onChange={handleFileChange}
              disabled={uploading}
            />
            {uploading ? <p className="hs02-item-meta">Đang tải tệp lên...</p> : null}
            {form.fileUrl ? <p className="hs02-item-meta">Đã đính kèm: {form.fileType}</p> : null}
          </div>

          {formError ? (
            <p className="hs02-alert" role="alert">
              {formError}
            </p>
          ) : null}

          <div className="hs02-actions hs02-field-wide">
            <button type="submit" className="rj-btn rj-btn-primary" disabled={busy || uploading}>
              Lưu
            </button>
            <button type="button" className="rj-btn rj-btn-secondary" onClick={cancel} disabled={busy}>
              Huỷ
            </button>
          </div>
        </form>
      ) : null}

      {attachmentError ? (
        <p className="hs02-alert" role="alert">
          {attachmentError}
        </p>
      ) : null}

      {error ? (
        <p className="hs02-alert" role="alert">
          {error}
        </p>
      ) : null}
    </section>
  );
};

function formatDate(iso: string | null): string | null {
  if (!iso) {
    return null;
  }
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return iso;
  }
  return new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(date);
}
