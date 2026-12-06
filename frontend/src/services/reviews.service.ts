import { apiClient, resolveMediaUrl } from './api';

export interface Review {
  id: string;
  reviewer_name: string;
  reviewer_photo_url?: string | null;
  rating: number;
  comment: string;
  created_at: string;
}

export interface ReviewList {
  reviews: Review[];
  rating: number;
  review_count: number;
}

export type ReviewTarget = 'listing' | 'business';

const reviewPath = (target: ReviewTarget, id: string) => (
  target === 'listing' ? `/listings/${id}/reviews` : `/businesses/${id}/reviews`
);

export const reviewsService = {
  report: async (id: string, message: string): Promise<void> => {
    await apiClient.post(`/reviews/${id}/reports`, { message });
  },
  list: async (target: ReviewTarget, id: string): Promise<ReviewList> => {
    const response = await apiClient.get<ReviewList>(reviewPath(target, id));
    if (!Array.isArray(response.data?.reviews) || !Number.isFinite(response.data.rating) || !Number.isFinite(response.data.review_count)) {
      throw new Error('Yorum listesi yanıtı geçersiz.');
    }
    return {
      ...response.data,
      reviews: response.data.reviews.map((review) => ({
        ...review,
        reviewer_photo_url: resolveMediaUrl(review.reviewer_photo_url),
      })),
    };
  },

  submit: async (target: ReviewTarget, id: string, rating: number, comment: string): Promise<Review> => {
    const response = await apiClient.post<Review>(reviewPath(target, id), { rating, comment });
    if (!response.data?.id || !Number.isFinite(response.data.rating)) {
      throw new Error('Yorum yanıtı geçersiz.');
    }
    return response.data;
  },
};
