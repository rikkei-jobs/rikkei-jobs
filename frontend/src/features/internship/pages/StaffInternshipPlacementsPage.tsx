import React, {
  useCallback,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { Icon } from '../../../shared/components/Icon';
import { listStaffApplications } from '../../recruitment/api/recruitmentApi';
import type { StaffApplicationSummaryResponse } from '../../recruitment/types';
import { RoleHomeLayout } from '../../identity/pages/role-homes/RoleHomeLayout';
import {
  createInternshipPlacement,
  fetchInternshipDemands,
  type InternshipDemand,
} from '../api/internshipPlacementApi';
import '../styles/internshipPlacement.css';

const formatDate = (value: string | null): string => {
  if (!value) return 'Chưa xác định';

  const date = new Date(value);

  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleDateString('vi-VN');
};

const fetchHiredApplications = async (
  jobId: number,
  signal?: AbortSignal,
) => {
  const firstPage = await listStaffApplications(
    {
      jobId,
      status: 'HIRED',
      page: 1,
      size: 100,
    },
    signal,
  );

  if (firstPage.totalPages <= 1) {
    return [...firstPage.items];
  }

  const remainingPages = await Promise.all(
    Array.from(
      { length: firstPage.totalPages - 1 },
      (_, index) =>
        listStaffApplications(
          {
            jobId,
            status: 'HIRED',
            page: index + 2,
            size: 100,
          },
          signal,
        ),
    ),
  );

  return [
    ...firstPage.items,
    ...remainingPages.flatMap((page) => page.items),
  ];
};

export const StaffInternshipPlacementsPage: React.FC = () => {
  const [demands, setDemands] = useState<InternshipDemand[]>([]);
  const [selectedJobId, setSelectedJobId] = useState<number | null>(null);
  const [applications, setApplications] = useState<
    StaffApplicationSummaryResponse[]
  >([]);
  const [selectedUserId, setSelectedUserId] = useState<number | null>(null);
  const [batchId, setBatchId] = useState('');
  const [loadingDemands, setLoadingDemands] = useState(true);
  const [loadingApplications, setLoadingApplications] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  const selectedDemand = useMemo(
    () =>
      demands.find((demand) => demand.jobId === selectedJobId) ?? null,
    [demands, selectedJobId],
  );

  const loadDemands = useCallback(async (signal?: AbortSignal) => {
    setLoadingDemands(true);

    try {
      const result = await fetchInternshipDemands(signal);

      if (!signal?.aborted) {
        setDemands(Array.isArray(result) ? result : []);
        setError(null);
      }
    } catch (cause) {
      if (!signal?.aborted) {
        setError(
          cause instanceof Error
            ? cause.message
            : 'Không thể tải nhu cầu thực tập.',
        );
      }
    } finally {
      if (!signal?.aborted) {
        setLoadingDemands(false);
      }
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();

    void loadDemands(controller.signal);

    return () => controller.abort();
  }, [loadDemands, reloadKey]);

  useEffect(() => {
    if (!selectedDemand) {
      setApplications([]);
      setSelectedUserId(null);
      setBatchId('');
      setLoadingApplications(false);

      return undefined;
    }

    const controller = new AbortController();

    setLoadingApplications(true);
    setError(null);
    setSelectedUserId(null);
    setBatchId(selectedDemand.preferredBatch ?? '');

    void fetchHiredApplications(
      selectedDemand.jobId,
      controller.signal,
    )
      .then((items) => {
        if (!controller.signal.aborted) {
          setApplications(items);
        }
      })
      .catch((cause: unknown) => {
        if (!controller.signal.aborted) {
          setApplications([]);
          setError(
            cause instanceof Error
              ? cause.message
              : 'Không thể tải ứng viên đã nhận việc.',
          );
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoadingApplications(false);
        }
      });

    return () => controller.abort();
  }, [selectedDemand]);

  const handlePlace = async () => {
    if (!selectedDemand || !selectedUserId || !batchId.trim()) {
      setError('Vui lòng chọn ứng viên và nhập mã đợt IOC.');
      return;
    }

    setSubmitting(true);
    setError(null);
    setSuccess(null);

    try {
      await createInternshipPlacement({
        jobId: selectedDemand.jobId,
        userId: selectedUserId,
        batchId: batchId.trim(),
      });

      setSuccess('Đã ghép ứng viên vào đợt IOC thành công.');
      setSelectedUserId(null);
      setReloadKey((key) => key + 1);

      try {
        setApplications(
          await fetchHiredApplications(selectedDemand.jobId),
        );
      } catch {
        setError(
          'Đã ghép thành công nhưng chưa thể tải lại danh sách ứng viên. Vui lòng làm mới.',
        );
      }
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : 'Không thể ghép ứng viên. Vui lòng thử lại.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <RoleHomeLayout
      roleTitle="Nhân viên"
      roleBadgeClass="rj-role-staff"
      roleIcon="briefcase"
      density="dense"
      hideAccountCard
    >
      <main className="ip-page">
        <header className="ip-page-header">
          <div>
            <h1 className="rj-page-title">Ghép thực tập</h1>
            <p className="rj-page-subtitle">
              Chọn nhu cầu thực tập đã duyệt, ứng viên đã nhận việc và đợt IOC
              để thực hiện ghép.
            </p>
          </div>

          <button
            type="button"
            className="rj-btn rj-btn-secondary"
            onClick={() => setReloadKey((key) => key + 1)}
            disabled={loadingDemands}
          >
            <Icon name="refresh" size={16} />
            <span>Làm mới</span>
          </button>
        </header>

        {error && (
          <div className="rj-alert rj-alert-danger" role="alert">
            {error}
          </div>
        )}

        {success && (
          <div className="rj-alert rj-alert-success" role="status">
            {success}
          </div>
        )}

        <section
          className="ip-layout"
          aria-label="Danh sách nhu cầu thực tập và biểu mẫu ghép"
        >
          <div className="ip-panel">
            <div className="ip-panel-heading">
              <div>
                <h2>Nhu cầu thực tập</h2>
                <p>JD INTERNSHIP đã được duyệt</p>
              </div>

              <span className="ip-count">{demands.length}</span>
            </div>

            {loadingDemands ? (
              <div className="ip-state" role="status">
                Đang tải danh sách nhu cầu...
              </div>
            ) : demands.length === 0 ? (
              <div className="ip-state">
                Chưa có nhu cầu thực tập đã duyệt.
              </div>
            ) : (
              <div className="ip-demand-list">
                {demands.map((demand) => (
                  <button
                    type="button"
                    key={demand.jobId}
                    className={`ip-demand-item${
                      selectedJobId === demand.jobId ? ' is-selected' : ''
                    }`}
                    onClick={() => {
                      setSelectedJobId(demand.jobId);
                      setSuccess(null);
                    }}
                    aria-pressed={selectedJobId === demand.jobId}
                  >
                    <span className="ip-demand-main">
                      <strong>{demand.title}</strong>
                      <span>{demand.companyName}</span>
                      <small>
                        Đợt đề xuất: {demand.preferredBatch || 'Chưa cấu hình'}
                        {' · '}
                        {demand.durationWeeks
                          ? `${demand.durationWeeks} tuần`
                          : 'Chưa rõ thời lượng'}
                      </small>
                    </span>

                    <span className="ip-demand-count">
                      <strong>{demand.hiredWaitingPlacement}</strong>
                      <small>Chờ ghép</small>
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="ip-panel ip-placement-panel">
            <div className="ip-panel-heading">
              <div>
                <h2>Thông tin ghép</h2>
                <p>
                  Chỉ chọn ứng viên có trạng thái HIRED thuộc JD đang chọn
                </p>
              </div>
            </div>

            {!selectedDemand ? (
              <div className="ip-state">
                Chọn một nhu cầu thực tập ở danh sách bên trái để bắt đầu.
              </div>
            ) : (
              <div className="ip-form">
                <div className="ip-selected-job">
                  <span>JD đang chọn</span>
                  <strong>{selectedDemand.title}</strong>
                  <small>{selectedDemand.companyName}</small>
                </div>

                <label className="ip-field">
                  <span>Ứng viên đã nhận việc</span>

                  <select
                    value={selectedUserId ?? ''}
                    onChange={(event) =>
                      setSelectedUserId(
                        event.target.value
                          ? Number(event.target.value)
                          : null,
                      )
                    }
                    disabled={
                      loadingApplications || applications.length === 0
                    }
                  >
                    <option value="">
                      {loadingApplications
                        ? 'Đang tải ứng viên...'
                        : applications.length
                          ? 'Chọn ứng viên'
                          : 'Không có ứng viên chờ ghép'}
                    </option>

                    {applications.map((application) => (
                      <option
                        key={application.id}
                        value={application.candidateUserId}
                      >
                        {application.candidateName} —{' '}
                        {application.candidateEmail}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="ip-field">
                  <span>Mã đợt IOC</span>

                  <input
                    value={batchId}
                    onChange={(event) => setBatchId(event.target.value)}
                    placeholder="Ví dụ: IOC-JB-2026-09"
                    maxLength={255}
                  />

                  <small>
                    {selectedDemand.preferredBatch
                      ? `Đã điền theo đợt đề xuất: ${selectedDemand.preferredBatch}`
                      : 'Nhập mã đợt IOC do PM cung cấp.'}
                  </small>
                </label>

                <div className="ip-placement-meta">
                  <span>Hạn JD: {formatDate(selectedDemand.deadline)}</span>
                  <span>
                    {applications.length} ứng viên HIRED được tải
                  </span>
                </div>

                <button
                  type="button"
                  className="rj-btn rj-btn-primary ip-submit"
                  onClick={() => void handlePlace()}
                  disabled={
                    submitting ||
                    loadingApplications ||
                    !selectedUserId ||
                    !batchId.trim()
                  }
                >
                  <Icon name="check-circle" size={16} />
                  <span>
                    {submitting ? 'Đang ghép...' : 'Ghép thực tập'}
                  </span>
                </button>

                <p className="ip-note">
                  Hệ thống chỉ ghi nhận lượt ghép sau khi dịch vụ PM xác nhận
                  thêm thành viên vào đợt IOC.
                </p>
              </div>
            )}
          </div>
        </section>
      </main>
    </RoleHomeLayout>
  );
};

export default StaffInternshipPlacementsPage;