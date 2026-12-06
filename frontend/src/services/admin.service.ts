import { apiClient } from './api';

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
  getBusinesses: () => apiClient.get('/admin/businesses'),
  setBusinessApproval: (id: string, status: 'pending' | 'approved' | 'rejected', reason = '') =>
    apiClient.patch(`/admin/businesses/${id}/approval`, { status, reason }),
  updateBusiness: (id: string, business: Record<string, unknown>) =>
    apiClient.put(`/admin/businesses/${id}`, business),
  getUsers: () => apiClient.get('/admin/users'),
  setUserBan: (id: string, banned: boolean) =>
    apiClient.patch(`/admin/users/${id}/ban`, { banned }),
  requirePasswordChange: (id: string, message?: string) =>
    apiClient.post(`/admin/users/${id}/password-change`, { message }),
  requirePasswordChangeForUsers: (userIds: string[], message?: string) =>
    apiClient.post('/admin/users/password-change', { user_ids: userIds, message }),
  getComplaints: () => apiClient.get('/admin/complaints'),
  getBusinessReviews: () => apiClient.get<AdminBusinessReview[]>('/admin/reviews'),
  deleteBusinessReview: (id: string) => apiClient.delete(`/admin/reviews/${id}`),
  getReservationAlerts: () => apiClient.get<{ alerts: ReservationAlert[] }>('/admin/reservation-alerts'),
  setReservationAlertAcknowledged: (id: string, acknowledged: boolean) =>
    apiClient.patch(`/admin/reservation-alerts/${id}`, { acknowledged }),
  updateComplaint: (id: string, status: string, note = '') =>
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
