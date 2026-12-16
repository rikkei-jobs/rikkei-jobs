import type { ApplicationStatus, BoardCardItem, JobBoardData } from '../types';

export const KANBAN_COLUMN_LABELS: Readonly<Record<string, string>> = {
  SUBMITTED: 'Đã gửi',
  SCREENING: 'Sàng lọc',
  INTERVIEW: 'Phỏng vấn',
  OFFER: 'Offer',
  HIRED: 'Nhận việc',
  REJECTED: 'Không đạt',
};

export function applyOptimisticMove(
  board: JobBoardData,
  applicationId: number,
  fromStatus: ApplicationStatus,
  toStatus: ApplicationStatus,
): JobBoardData {
  let movedCard: BoardCardItem | undefined;
  const nextColumns = board.columns.map((col) => {
    if (col.status === fromStatus) {
      const remaining = col.items.filter((item) => {
        if (item.applicationId === applicationId) {
          movedCard = item;
          return false;
        }
        return true;
      });
      return { ...col, items: remaining, count: remaining.length };
    }
    return col;
  });

  if (!movedCard) {
    return board;
  }

  const cardToInsert = movedCard;
  return {
    ...board,
    columns: nextColumns.map((col) => {
      if (col.status === toStatus) {
        const updatedItems = [cardToInsert, ...col.items];
        return { ...col, items: updatedItems, count: updatedItems.length };
      }
      return col;
    }),
  };
}
