import { apiClient } from './api';

export interface AdminListParams {
  page: number;
  page_size: number;
  q?: string;
  created_from?: string;
  created_to?: string;
  sort?: 'asc' | 'desc';
  status?: string;
}

export interface PageMetadata {
  page: number;
  page_size: number;
  total: number;
  total_pages: number;
}

export interface PaginatedResponse<T> {
  items: T[];
  pagination: PageMetadata;
}

export interface UserComplaint {
  id: string;
  subject: string;
  message: string;
  business_name: string;
  listing_title: string;
  status: string;
  admin_note: string;
  created_at: string;
}

export interface AdminBusinessReview {
  id: string;
  business_id: string;
  business_name: string;
  reviewer_id: string;
  reviewer_name: string;
  reviewer_email: string;
  rating: number;
  comment: string;
  created_at: string;
  reservation_history: {
    business_name: string;
    listing_title: string;
    status: string;
    created_at: string;
  }[];
}

export const adminService = {
  getDashboard: () => apiClient.get('/admin/dashboard'),
  getBusinesses: (params: AdminListParams) =>
    apiClient.get<PaginatedResponse<Record<string, any>>>('/admin/businesses', { params }),
  setBusinessApproval: (id: string, status: 'pending' | 'approved' | 'rejected', reason = '') =>
    apiClient.patch(`/admin/businesses/${id}/approval`, { status, reason }),
  updateBusiness: (id: string, business: Record<string, unknown>) =>
    apiClient.put(`/admin/businesses/${id}`, business),
  getUsers: (params: AdminListParams) =>
    apiClient.get<PaginatedResponse<Record<string, any>>>('/admin/users', { params }),
  setUserBan: (id: string, banned: boolean) =>
    apiClient.patch(`/admin/users/${id}/ban`, { banned }),
  requirePasswordChange: (id: string, message?: string) =>
    apiClient.post(`/admin/users/${id}/password-change`, { message }),
  requirePasswordChangeForUsers: (userIds: string[], message?: string) =>
    apiClient.post('/admin/users/password-change', { user_ids: userIds, message }),
  getComplaints: (params: AdminListParams) =>
    apiClient.get<PaginatedResponse<Record<string, any>>>('/admin/complaints', { params }),
  getMyComplaints: (params: Pick<AdminListParams, 'page' | 'page_size'>) =>
    apiClient.get<PaginatedResponse<UserComplaint>>('/users/me/complaints', { params }),
  getBusinessReviews: (params: Pick<AdminListParams, 'page' | 'page_size' | 'q'>) =>
    apiClient.get<PaginatedResponse<AdminBusinessReview>>('/admin/reviews', { params }),
  deleteBusinessReview: (id: string) => apiClient.delete(`/admin/reviews/${id}`),
  getReservationAlerts: () => apiClient.get<{ alerts: ReservationAlert[] }>('/admin/reservation-alerts'),
  setReservationAlertAcknowledged: (id: string, acknowledged: boolean) =>
    apiClient.patch(`/admin/reservation-alerts/${id}`, { acknowledged }),
  updateComplaint: (id: string, status: 'open' | 'in_review' | 'resolved' | 'rejected', note = '') =>
    apiClient.patch(`/admin/complaints/${id}`, { status, note }),
  createComplaint: (subject: string, message: string, target: { businessId?: string; listingId?: string } = {}) =>
    apiClient.post('/complaints', { subject, message, business_id: target.businessId ?? '', listing_id: target.listingId ?? '' }),
  getBusinessStats: (id: string) => apiClient.get(`/admin/businesses/${id}/stats`),
  getNotifications: () => apiClient.get<{ notifications: Record<string, unknown>[] }>('/users/me/notifications'),
};

export interface ReservationAlert {
  id: string;
  user_id: string;
  user_name: string;
  user_email: string;
  incident_type: string;
  incident_date: string;
  incident_count: number;
  created_at: string;
  acknowledged: boolean;
}
