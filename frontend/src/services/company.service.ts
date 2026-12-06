import { apiClient, resolveMediaUrl } from './api';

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
  photo_url?: string | null;
}

const normalizeCompany = (company: Company): Company => ({
  ...company,
  photo_url: resolveMediaUrl(company.photo_url),
});

export const companyService = {
  list: async (): Promise<Company[]> => {
    const response = await apiClient.get<Company[]>('/businesses');
    if (!Array.isArray(response.data)) throw new Error('Geçersiz işletme listesi');
    return response.data.map(normalizeCompany);
  },
  get: async (id: string): Promise<Company> => normalizeCompany((await apiClient.get<Company>(`/businesses/${id}`)).data),
};
