import { apiClient } from './api';

export interface Company {
  id: string;
  name: string;
  category: string;
  description: string;
  address: string;
  district: string;
  city: string;
  rating: number;
  review_count: number;
  photo_url?: string;
}

export const companyService = {
  list: async (): Promise<Company[]> => {
    const response = await apiClient.get<Company[]>('/businesses');
    if (!Array.isArray(response.data)) throw new Error('Geçersiz işletme listesi');
    return response.data;
  },
  get: async (id: string): Promise<Company> => (await apiClient.get<Company>(`/businesses/${id}`)).data,
};
