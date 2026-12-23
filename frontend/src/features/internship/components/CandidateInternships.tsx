import React, { useContext, useEffect, useState } from 'react';
import { AuthContext } from '../../identity/context/authContextDef';
import { ApiError } from '../../../shared/api/auth';
import { fetchCandidateInternships, fetchMyInternships } from '../api/candidateInternships';
import type { CandidateInternshipsData } from '../types';
import { InternshipCard } from './InternshipCard';
import { InternshipDetailPanel } from './InternshipDetailPanel';
import { EmptyState } from '../../../shared/components/EmptyState';
import { ErrorState } from '../../../shared/components/ErrorState';
import { ListSkeleton } from '../../../shared/components/ListSkeleton';
import { PageHeader } from '../../../shared/components/PageHeader';
import { SectionTitle } from '../../../shared/components/SectionTitle';
import { hasPlayedMotionOnce, markMotionPlayed, useCountUp } from '../../../shared/utils/motion';
import '../styles/candidateInternships.css';

export interface CandidateInternshipsProps {
  readonly userId?: number;
  readonly candidateName?: string;
  readonly headingLevel?: 1 | 2 | 3;
  readonly quietNotFound?: boolean;
  readonly useMe?: boolean;
  readonly selfUserId?: number;
}

interface InternshipErrorState {
  readonly kind: 'error' | 'private';
  readonly title: string;
  readonly message: string;
  readonly retryable: boolean;
}

interface AnimatedMetricProps {
  readonly value: number;
  readonly active: boolean;
  readonly animate: boolean;
}

const INTERNSHIPS_MOTION_KEY = 'candidate-internships-entrance';

const AnimatedMetric: React.FC<AnimatedMetricProps> = ({ value, active, animate }) => {
  const counted = useCountUp(value, active && animate);
  const display = animate ? counted : value;

  return (
    <span className="rj-metric-slot rj-tabular-nums">
      <span className="rj-metric-slot-reserve" aria-hidden="true">
        {value}
      </span>
      <span className="rj-metric-slot-live">{display}</span>
    </span>
  );
};

function mapInternshipError(err: unknown): InternshipErrorState {
  if (err instanceof ApiError) {
    if (err.status === 403) {
      return {
        kind: 'error',
        title: 'Không có quyền truy cập',
        message: 'Bạn không có quyền xem thông tin thực tập IOC này.',
        retryable: false,
      };
    }

    if (err.status === 404) {
      return {
        kind: 'private',
        title: 'Không tìm thấy thông tin thực tập',
        message: 'Không tìm thấy hồ sơ thực tập IOC phù hợp hoặc hồ sơ chưa được công khai.',
        retryable: false,
      };
    }

    if (err.status === 400) {
      return {
        kind: 'error',
        title: 'Yêu cầu không hợp lệ',
        message: err.message || 'Thông tin yêu cầu không hợp lệ.',
        retryable: false,
      };
    }

    if (err.status === 503 || err.code === 'EXTERNAL_UNAVAILABLE') {
      return {
        kind: 'error',
        title: 'Dịch vụ đồng bộ tạm thời gián đoạn',
        message:
          'Hệ thống quản lý thực tập IOC tạm thời chưa phản hồi và chưa có dữ liệu lưu trữ. Vui lòng thử lại sau.',
        retryable: true,
      };
    }

    return {
      kind: 'error',
      title: 'Không thể tải dữ liệu',
      message: err.message || 'Không thể tải danh sách thực tập IOC.',
      retryable: true,
    };
  }

  return {
    kind: 'error',
    title: 'Không thể tải dữ liệu',
    message: 'Không thể kết nối đến máy chủ. Vui lòng thử lại.',
    retryable: true,
  };
}

export const CandidateInternships: React.FC<CandidateInternshipsProps> = ({
  userId: propUserId,
  candidateName,
  headingLevel = 1,
  quietNotFound = false,
  useMe = false,
  selfUserId,
}) => {
  const authContext = useContext(AuthContext);
  const authUserId = authContext?.user?.id;
  const canLoadMe = propUserId === undefined && (Boolean(authUserId) || useMe);
  const canFetch = propUserId !== undefined || canLoadMe;
  const detailUserId = propUserId ?? authUserId ?? selfUserId;

  const [playEntrance] = useState<boolean>(() => !hasPlayedMotionOnce(INTERNSHIPS_MOTION_KEY));

  const [data, setData] = useState<CandidateInternshipsData | null>(null);
  const [loading, setLoading] = useState<boolean>(() => canFetch);
  const [error, setError] = useState<InternshipErrorState | null>(null);
  const [retryCount, setRetryCount] = useState(0);
  const [selectedInternshipId, setSelectedInternshipId] = useState<number | null>(null);

  useEffect(() => {
    markMotionPlayed(INTERNSHIPS_MOTION_KEY);
  }, []);

  useEffect(() => {
    if (!canFetch) {
      return;
    }

    const controller = new AbortController();

    const loadInternships = async () => {
      try {
        setLoading(true);
        setError(null);

        const result =
          propUserId !== undefined
            ? await fetchCandidateInternships(propUserId, controller.signal)
            : await fetchMyInternships(controller.signal);

        if (!controller.signal.aborted) {
          setData(Array.isArray(result) ? result : []);
        }
      } catch (err) {
        if (controller.signal.aborted || (err instanceof Error && err.name === 'AbortError')) {
          return;
        }

        setError(mapInternshipError(err));
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    };

    void loadInternships();

    return () => controller.abort();
  }, [canFetch, propUserId, retryCount]);

  const internships = data ?? [];

  const totalTasks = internships.reduce(
    (total, internship) =>
      total + (internship.tasks?.filter((task) => task.acceptedAt != null).length ?? 0),
    0,
  );

  const isReady = canFetch && !loading && !error && internships.length > 0;
  const subHeadingLevel: 2 | 3 | 4 = headingLevel === 1 ? 2 : headingLevel === 2 ? 3 : 4;
  const detailPanelHeadingLevel: 3 | 4 = headingLevel === 1 ? 3 : 4;

  const subtitle = candidateName
    ? `Theo dõi đợt thực tập IOC, đề tài, nhóm, mentor, điểm cuối kỳ và hạng mục nghiệm thu của ${candidateName}.`
    : 'Theo dõi đợt thực tập IOC, đề tài, nhóm, mentor, điểm cuối kỳ và số hạng mục nghiệm thu.';

  let body: React.ReactNode;

  if (!canFetch) {
    body = (
      <ErrorState
        title="Không tìm thấy tài khoản"
        headingLevel={subHeadingLevel}
        message="Không tìm thấy thông tin tài khoản ứng viên. Vui lòng đăng nhập lại."
      />
    );
  } else if (loading) {
    body = (
      <div
        className="rj-stack-md"
        role="status"
        aria-live="polite"
        aria-label="Đang tải thông tin thực tập"
      >
        <span className="rj-sr-only">Đang tải thông tin thực tập...</span>
        <div aria-hidden="true">
          <ListSkeleton variant="card" count={headingLevel === 1 ? 2 : 1} />
        </div>
      </div>
    );
  } else if (error) {
    if (error.kind === 'private' && quietNotFound) {
      body = (
        <EmptyState
          compact
          icon={propUserId !== undefined ? 'lock' : 'briefcase'}
          headingLevel={headingLevel === 1 ? subHeadingLevel : 'none'}
          title={
            propUserId !== undefined
              ? 'Ứng viên chưa công khai hồ sơ'
              : 'Chưa có thông tin thực tập IOC'
          }
          description={
            propUserId !== undefined
              ? 'Ứng viên đang đặt hồ sơ ở chế độ riêng tư nên thông tin thực tập IOC không hiển thị.'
              : 'Thông tin đợt thực tập, đề tài, mentor và kết quả nghiệm thu sẽ hiển thị tại đây ngay khi hệ thống đào tạo đồng bộ dữ liệu của bạn.'
          }
        />
      );
    } else {
      body = (
        <ErrorState
          title={error.title}
          headingLevel={subHeadingLevel}
          message={error.message}
          onRetry={error.retryable ? () => setRetryCount((count) => count + 1) : undefined}
        />
      );
    }
  } else if (internships.length === 0) {
    body = (
      <EmptyState
        compact={headingLevel !== 1}
        icon="briefcase"
        headingLevel={headingLevel === 1 ? subHeadingLevel : 'none'}
        title="Chưa có thông tin thực tập IOC"
        description="Thông tin đợt thực tập, đề tài, mentor và kết quả nghiệm thu sẽ hiển thị tại đây ngay khi hệ thống đào tạo đồng bộ dữ liệu của bạn."
      />
    );
  } else {
    body = (
      <div className="rj-stack-md ci-list">
        {internships.map((internship) => (
          <InternshipCard
            key={internship.id}
            internship={internship}
            animateEntrance={playEntrance}
            headingLevel={subHeadingLevel}
            isExpanded={selectedInternshipId === internship.id}
            onViewDetails={
              detailUserId != null
                ? () =>
                    setSelectedInternshipId((current) =>
                      current === internship.id ? null : internship.id,
                    )
                : undefined
            }
          />
        ))}

        {selectedInternshipId !== null && detailUserId != null && (
          <InternshipDetailPanel
            key={`${detailUserId}-${selectedInternshipId}`}
            userId={detailUserId}
            internshipId={selectedInternshipId}
            headingLevel={detailPanelHeadingLevel}
            onClose={() => setSelectedInternshipId(null)}
          />
        )}
      </div>
    );
  }

  return (
    <section className="rj-stack-lg rj-page" aria-label="Thực tập IOC">
      {headingLevel === 1 ? (
        <PageHeader title="Thực tập IOC" subtitle={subtitle} className="rj-mb-0" />
      ) : (
        <SectionTitle
          title="Thực tập IOC"
          subtitle={subtitle}
          count={isReady ? internships.length : undefined}
          headingLevel={headingLevel}
          className="rj-mb-0"
        />
      )}

      {isReady && (
        <div className="rj-metrics-strip rj-metrics-strip--2" aria-label="Thống kê thực tập">
          <div className="rj-cand-tile rj-stack-xs">
            <span className="rj-page-header-kicker">Đợt thực tập</span>
            <strong className="rj-cand-metric-val rj-mono rj-tabular-nums">
              <AnimatedMetric value={internships.length} active={isReady} animate={playEntrance} />
            </strong>
          </div>

          <div className="rj-cand-tile rj-stack-xs">
            <span className="rj-page-header-kicker">Hạng mục nghiệm thu</span>
            <strong className="rj-cand-metric-val rj-mono rj-tabular-nums">
              <AnimatedMetric value={totalTasks} active={isReady} animate={playEntrance} />
            </strong>
          </div>
        </div>
      )}

      {body}
    </section>
  );
};

export default CandidateInternships;
