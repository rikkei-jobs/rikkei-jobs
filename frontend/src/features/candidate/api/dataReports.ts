import { request } from '../../../shared/api/httpClient';

export type DataReportStatusName = 'OPEN' | 'RESOLVED' | 'REJECTED';

export interface DataReport {
  readonly id: number;
  readonly userId: number;
  readonly evidenceId: number;
  readonly content: string;
  readonly status: DataReportStatusName;
  readonly resolution: string | null;
  readonly resolvedBy: number | null;
  readonly resolvedAt: string | null;
  readonly createdAt: string;
}

export interface DataReportPage {
  readonly items: DataReport[];
  readonly page: number;
  readonly size: number;
  readonly totalItems: number;
  readonly totalPages: number;
}

/** NT-12: candidate reports that one of their evidences holds wrong data. */
export const createDataReport = (
  payload: { evidenceId: number; content: string },
  signal?: AbortSignal,
): Promise<DataReport> =>
  request<DataReport>('/api/v1/me/data-reports', {
    method: 'POST',
    body: JSON.stringify(payload),
    signal,
  });

/** NT-12: candidate lists own reports with ADMIN resolution outcomes. */
export const fetchMyDataReports = (
  page = 1,
  size = 20,
  signal?: AbortSignal,
): Promise<DataReportPage> =>
  request<DataReportPage>(`/api/v1/me/data-reports?page=${page}&size=${size}`, {
    method: 'GET',
    signal,
  });
