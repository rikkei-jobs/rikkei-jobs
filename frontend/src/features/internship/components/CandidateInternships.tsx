import React, { useContext, useEffect, useState } from 'react';
import { AuthContext } from '../../identity/context/authContextDef';
import { ApiError } from '../../../shared/api/auth';
import { fetchCandidateInternships, fetchMyInternships } from '../api/candidateInternships';
import type { CandidateInternshipsData } from '../types';
import { InternshipCard } from './InternshipCard';
import { EmptyState } from '../../../shared/components/EmptyState';
import { ErrorState } from '../../../shared/components/ErrorState';
import { ListSkeleton } from '../../../shared/components/ListSkeleton';
import { PageHeader } from '../../../shared/components/PageHeader';
import { hasPlayedMotionOnce, markMotionPlayed, useCountUp } from '../../../shared/utils/motion';
import '../styles/candidateInternships.css';

export interface CandidateInternshipsProps {
  /** Target candidate user ID; defaults to authenticated user via /me/internships. */
  readonly userId?: number;
  /** Optional candidate full name for personalized header. */
  readonly candidateName?: string;
}

interface InternshipErrorState {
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
        title: 'Không có quyền truy cập',
        message: 'Bạn không có quyền xem thông tin thực tập IOC này.',
        retryable: false,
      };
    }
    if (err.status === 404) {
      return {
        title: 'Không tìm thấy thông tin thực tập',
        message: 'Không tìm thấy hồ sơ thực tập IOC phù hợp hoặc hồ sơ chưa được công khai.',
        retryable: false,
      };
    }
    if (err.status === 400) {
      return {
        title: 'Yêu cầu không hợp lệ',
        message: err.message || 'Thông tin yêu cầu không hợp lệ.',
        retryable: false,
      };
    }
    if (err.status === 503 || err.code === 'EXTERNAL_UNAVAILABLE') {
      return {
        title: 'Dịch vụ đồng bộ tạm thời gián đoạn',
        message:
          'Hệ thống quản lý thực tập IOC tạm thời chưa phản hồi và chưa có dữ liệu lưu trữ. Vui lòng thử lại sau.',
        retryable: true,
      };
    }
    return {
      title: 'Không thể tải dữ liệu',
      message: err.message || 'Không thể tải danh sách thực tập IOC.',
      retryable: true,
    };
  }

  return {
    title: 'Không thể tải dữ liệu',
    message: 'Không thể kết nối đến máy chủ. Vui lòng thử lại.',
    retryable: true,
  };
}

export const CandidateInternships: React.FC<CandidateInternshipsProps> = ({
  userId: propUserId,
  candidateName,
}) => {
  const authContext = useContext(AuthContext);
  const authUserId = authContext?.user?.id;
  const effectiveUserId = propUserId ?? authUserId;

  const [playEntrance] = useState<boolean>(() => !hasPlayedMotionOnce(INTERNSHIPS_MOTION_KEY));
  const [data, setData] = useState<CandidateInternshipsData | null>(null);
  const [loading, setLoading] = useState<boolean>(() => Boolean(effectiveUserId));
  const [error, setError] = useState<InternshipErrorState | null>(null);
  const [retryCount, setRetryCount] = useState(0);

  useEffect(() => {
    markMotionPlayed(INTERNSHIPS_MOTION_KEY);
  }, []);

  useEffect(() => {
    if (propUserId === undefined && !authUserId) {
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
          setData(result);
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
  }, [propUserId, authUserId, retryCount]);

  const internships = data ?? [];
  const totalTasks = internships.reduce(
    (total, internship) => total + (internship.tasks?.length ?? 0),
    0,
  );
  const isReady = Boolean(effectiveUserId) && !loading && !error && internships.length > 0;

  const subtitle = candidateName
    ? `Theo dõi đợt thực tập IOC, đề tài, nhóm, mentor, điểm cuối kỳ và hạng mục nghiệm thu của ${candidateName}.`
    : 'Theo dõi đợt thực tập IOC, đề tài, nhóm, mentor, điểm cuối kỳ và số hạng mục nghiệm thu.';

  let body: React.ReactNode;

  if (!effectiveUserId) {
    body = (
      <ErrorState
        title="Không tìm thấy tài khoản"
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
          <ListSkeleton variant="card" count={2} />
        </div>
      </div>
    );
  } else if (error) {
    body = (
      <ErrorState
        title={error.title}
        message={error.message}
        onRetry={error.retryable ? () => setRetryCount((count) => count + 1) : undefined}
      />
    );
  } else if (internships.length === 0) {
    body = (
      <EmptyState
        icon="briefcase"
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
          />
        ))}
      </div>
    );
  }

  return (
    <section className="rj-stack-lg rj-page" aria-label="Thực tập IOC">
      <PageHeader title="Thực tập IOC" subtitle={subtitle} className="rj-mb-0" />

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
