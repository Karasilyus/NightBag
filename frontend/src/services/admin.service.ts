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

export interface AdminDashboard {
  users_total: number;
  businesses_total: number;
  pending_businesses: number;
  open_complaints: number;
  bags_sold_month: number;
  revenue_month: number;
}

export interface AdminBusiness {
  id: string;
  name: string;
  category: string;
  description: string;
  address: string;
  district: string;
  city: string;
  lat: number;
  lon: number;
  phone: string;
  owner_name: string;
  owner_email: string;
  approval_status: 'pending' | 'approved' | 'rejected';
  rejection_reason: string;
  is_active: boolean;
  bags_sold: number;
  revenue: number;
  customers: number;
  average_price: number;
  created_at: string;
}

export interface AdminBusinessUpdate {
  name: string;
  category: string;
  description: string;
  address: string;
  district: string;
  lat: number;
  lon: number;
  phone: string;
}

export interface AdminBusinessDraft extends Omit<AdminBusinessUpdate, 'lat' | 'lon'> {
  lat: string;
  lon: string;
}

export interface AdminUser {
  id: string;
  full_name: string;
  email: string;
  role: 'customer' | 'business_owner' | 'admin';
  phone: string;
  is_banned: boolean;
  password_change_required: boolean;
  created_at: string;
}

export interface AdminBusinessStats {
  bag_types: { category: string; bags_sold: number; revenue: number }[];
  monthly: { month: string; bags_sold: number; revenue: number }[];
}

export interface AdminComplaint {
  id: string;
  reporter_id: string;
  reporter_name: string;
  subject: string;
  message: string;
  business_id?: string;
  business_name?: string;
  listing_id?: string;
  listing_title?: string;
  status: 'open' | 'in_review' | 'resolved' | 'rejected';
  admin_note: string;
  created_at: string;
  review_id?: string;
  review_author_id?: string;
  review_author_name?: string;
  review_author_email?: string;
  review_comment?: string;
  review_rating?: number;
  review_history?: {
    business_name: string;
    listing_title: string;
    status: string;
    created_at: string;
  }[];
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
  getDashboard: () => apiClient.get<AdminDashboard>('/admin/dashboard'),
  getBusinesses: (params: AdminListParams) =>
    apiClient.get<PaginatedResponse<AdminBusiness>>('/admin/businesses', { params }),
  setBusinessApproval: (id: string, status: 'pending' | 'approved' | 'rejected', reason = '') =>
    apiClient.patch(`/admin/businesses/${id}/approval`, { status, reason }),
  updateBusiness: (id: string, business: AdminBusinessUpdate) =>
    apiClient.put(`/admin/businesses/${id}`, business),
  getUsers: (params: AdminListParams) =>
    apiClient.get<PaginatedResponse<AdminUser>>('/admin/users', { params }),
  setUserBan: (id: string, banned: boolean) =>
    apiClient.patch(`/admin/users/${id}/ban`, { banned }),
  requirePasswordChange: (id: string, message?: string) =>
    apiClient.post(`/admin/users/${id}/password-change`, { message }),
  requirePasswordChangeForUsers: (userIds: string[], message?: string) =>
    apiClient.post('/admin/users/password-change', { user_ids: userIds, message }),
  getComplaints: (params: AdminListParams) =>
    apiClient.get<PaginatedResponse<AdminComplaint>>('/admin/complaints', { params }),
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
  getBusinessStats: (id: string) => apiClient.get<AdminBusinessStats>(`/admin/businesses/${id}/stats`),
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
