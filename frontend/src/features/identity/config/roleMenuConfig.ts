import type { IconName } from '../../../shared/components/Icon';
import type { UserRole } from '../types';

export interface RoleMenuItem {
  readonly id: string;
  readonly label: string;
  readonly icon: IconName;
  readonly path?: string;
  readonly disabled?: boolean;
  readonly comingSoonLabel?: string;
}

export const ROLE_MENU_CONFIG: Readonly<Record<UserRole, readonly RoleMenuItem[]>> = {
  CANDIDATE: [
    {
      id: 'candidate-profile',
      label: 'Hồ sơ của tôi',
      path: '/candidate/profile',
      icon: 'user',
    },
    {
      id: 'candidate-portfolio',
      label: 'Portfolio',
      path: '/candidate/portfolio',
      icon: 'briefcase',
    },
    {
      id: 'candidate-skills',
      label: 'Hồ sơ',
      path: '/candidate/skills',
      icon: 'shield-check',
    },
    {
      id: 'candidate-jobs',
      label: 'Việc làm',
      path: '/candidate/jobs',
      icon: 'briefcase',
    },
    {
      id: 'candidate-applications',
      label: 'Ứng tuyển',
      path: '/candidate/applications',
      icon: 'file-check',
    },
    {
      id: 'candidate-interviews',
      label: 'Lịch phỏng vấn',
      path: '/candidate/interviews',
      icon: 'calendar',
    },
    {
      id: 'candidate-offers',
      label: 'Offer',
      path: '/candidate/offers',
      icon: 'mail',
    },
    {
      id: 'candidate-cvs',
      label: 'CV của tôi',
      path: '/candidate/cvs',
      icon: 'file-text',
    },
    {
      id: 'candidate-gap',
      label: 'Lộ trình',
      path: '/candidate/gap-analysis',
      icon: 'sparkles',
    },
    {
      id: 'candidate-learning',
      label: 'Khoá học',
      path: '/candidate/learning',
      icon: 'graduation-cap',
    },
    {
      id: 'candidate-internships',
      label: 'Thực tập IOC',
      path: '/candidate/internships',
      icon: 'graduation-cap',
    },
    {
      id: 'candidate-invitations',
      label: 'Lời mời ứng tuyển',
      path: '/candidate/invitations',
      icon: 'mail',
    },
    {
      id: 'candidate-interview-practice',
      label: 'Luyện phỏng vấn',
      path: '/candidate/interview-practice',
      icon: 'sparkles',
    },
    {
      id: 'candidate-contact-logs',
      label: 'Ai đã xem liên hệ',
      path: '/candidate/contact-logs',
      icon: 'eye',
    },
    {
      id: 'candidate-ai',
      label: 'Trợ lý AI',
      icon: 'network',
      disabled: true,
      comingSoonLabel: 'Sắp ra mắt',
    },
  ],
  HR: [
    {
      id: 'hr-company',
      label: 'Công ty',
      path: '/hr/company',
      icon: 'building',
    },
    {
      id: 'hr-jd',
      label: 'JD',
      path: '/hr/jobs',
      icon: 'briefcase',
    },
    {
      id: 'hr-recruitment',
      label: 'Tuyển dụng',
      path: '/hr/recruitment',
      icon: 'user-check',
    },
    {
      id: 'hr-board',
      label: 'Bảng Kanban',
      path: '/hr/board',
      icon: 'sliders',
    },
    {
      id: 'hr-interviews',
      label: 'Lịch phỏng vấn',
      path: '/hr/interviews',
      icon: 'calendar',
    },
    {
      id: 'hr-interns',
      label: 'Thực tập sinh',
      icon: 'graduation-cap',
      path: '/hr/interns',
    },
    {
      id: 'hr-candidates',
      label: 'Ứng viên',
      icon: 'search',
      path: '/hr/candidates',
    },
    {
      id: 'hr-reports',
      label: 'Báo cáo',
      icon: 'badge-check',
      path: '/hr/reports',
    },
  ],
  MENTOR: [
    {
      id: 'mentor-evaluations',
      label: 'Cần đánh giá',
      icon: 'badge-check',
      path: '/mentor/evaluations',
    },
  ],
  STAFF: [
    {
      id: 'staff-applications',
      label: 'Hồ sơ ứng tuyển',
      path: '/staff/applications',
      icon: 'file-text',
    },
    {
      id: 'staff-board',
      label: 'Bảng Kanban',
      path: '/staff/board',
      icon: 'sliders',
    },
    {
      id: 'staff-data-sync',
      label: 'Đồng bộ dữ liệu',
      path: '/staff/data-sync',
      icon: 'refresh',
    },
    {
      id: 'staff-profiles',
      label: 'Duyệt hồ sơ',
      path: '/staff/profile-reviews',
      icon: 'user-check',
    },
    {
      id: 'staff-jds',
      label: 'Duyệt JD',
      icon: 'file-check',
      disabled: true,
      comingSoonLabel: 'Sắp ra mắt',
    },
    {
      id: 'staff-companies',
      label: 'Doanh nghiệp',
      path: '/staff/companies',
      icon: 'building',
    },
    {
      id: 'staff-matching',
      label: 'Ghép thực tập',
      path: '/staff/internship-placements',
      icon: 'network',
    },
    {
      id: 'staff-contact-requests',
      label: 'Mở liên hệ',
      path: '/staff/contact-requests',
      icon: 'mail',
    },
    {
      id: 'staff-contact-logs',
      label: 'Nhật ký liên hệ',
      path: '/staff/contact-logs',
      icon: 'clock',
    },
    {
      id: 'staff-upskilling',
      label: 'Đào tạo bổ sung',
      path: '/staff/upskilling',
      icon: 'graduation-cap',
    },
    {
      id: 'staff-reports',
      label: 'Báo cáo',
      path: '/staff/reports',
      icon: 'badge-check',
    },
  ],
  ADMIN: [
    { id: 'admin-ai-config', label: 'Cấu hình AI', path: '/admin/ai-config', icon: 'shield-check' },
    { id: 'admin-ai-logs', label: 'Nhật ký AI', path: '/admin/ai-logs', icon: 'clock' },
    {
      id: 'admin-governance',
      label: 'Quản trị hệ thống',
      path: '/admin/governance',
      icon: 'shield-check',
    },
    {
      id: 'admin-portal',
      label: 'Quản trị',
      icon: 'shield-check',
      disabled: true,
      comingSoonLabel: 'Sắp ra mắt',
    },
  ],
};

export function getRoleMenuItems(role?: string | null): readonly RoleMenuItem[] {
  if (typeof role !== 'string') {
    return [];
  }
  const normalized = role.trim().toUpperCase();
  if (normalized in ROLE_MENU_CONFIG) {
    return ROLE_MENU_CONFIG[normalized as UserRole];
  }
  return [];
}
