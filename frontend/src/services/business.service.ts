import { apiClient } from './api';
import type * as ImagePicker from 'expo-image-picker';

interface BusinessOverviewResponse {
  published: number;
  reserved: number;
  remaining: number;
}

interface BusinessListingResponse {
  id: string;
  title: string;
  category: string;
  description: string;
  allergen_note?: string | null;
  original_value: number;
  price: number;
  quantity_total: number;
  quantity_remaining: number;
  pickup_date: string;
  pickup_start: string;
  pickup_end: string;
  status: string;
  is_active: boolean;
  published_at: string;
}

interface BusinessResponse {
  id: string;
  name: string;
  category: string;
  address: string;
  district: string;
  phone: string;
  lat: number;
  lon: number;
  photo_url?: string | null;
  description?: string;
}

interface BusinessReservation {
  id: string;
  title: string;
  quantity: number;
  pickup_code: string;
  status: string;
  pickup_date: string;
  pickup_start: string;
  pickup_end: string;
  total_price: number;
}

const mapBusinessListing = (listing: BusinessListingResponse) => ({
  id: listing.id,
  title: listing.title,
  category: listing.category,
  description: listing.description,
  allergenNote: listing.allergen_note || '',
  originalValue: listing.original_value,
  price: listing.price,
  quantityTotal: listing.quantity_total,
  quantityRemaining: listing.quantity_remaining,
  pickupDate: listing.pickup_date,
  pickupStart: listing.pickup_start,
  pickupEnd: listing.pickup_end,
  status: listing.status,
  isActive: listing.is_active,
  publishedAt: listing.published_at,
});

const mapBusinessOrder = (reservation: BusinessReservation) => ({
  id: reservation.id,
  name: reservation.title || 'Çanta rezervasyonu',
  quantity: reservation.quantity,
  code: reservation.pickup_code,
  status: reservation.status === 'picked_up' ? 'delivered' : 'pending',
  title: reservation.title,
  date: reservation.pickup_date,
  time: `${reservation.pickup_start}-${reservation.pickup_end}`,
  totalPrice: reservation.total_price,
});

const fetchMyBusiness = async (): Promise<BusinessResponse> => {
  const response = await apiClient.get<BusinessResponse>('/business/me');
  if (!response.data?.id || !response.data.name) {
    throw new Error('İşletme bilgisi yanıtı geçersiz.');
  }
  return response.data;
};

export const businessService = {
  getMyBusiness: fetchMyBusiness,

  getCurrentBusinessId: async (): Promise<string> => (await fetchMyBusiness()).id,

  /**
   * İşletme genel bakış istatistiklerini getirir.
   * BusinessDashboardScreen'de kullanılır.
   */
  getDashboardData: async (): Promise<{ data: any }> => {
    const [overviewResponse, businessResponse, ordersResponse, listingsResponse] = await Promise.all([
      apiClient.get<BusinessOverviewResponse>('/business/overview'),
      businessService.getMyBusiness(),
      apiClient.get<BusinessReservation[]>('/business/reservations'),
      apiClient.get<BusinessListingResponse[]>('/business/listings'),
    ]);
    const overview = overviewResponse.data;
    if (
      !overview
      || !Number.isFinite(overview.published)
      || !Number.isFinite(overview.reserved)
      || !Number.isFinite(overview.remaining)
    ) {
      throw new Error('İşletme özeti yanıtı geçersiz.');
    }
    if (!Array.isArray(ordersResponse.data)) {
      throw new Error('İşletme rezervasyonları yanıtı geçersiz.');
    }
    if (!Array.isArray(listingsResponse.data)) {
      throw new Error('İşletme çanta ilanları yanıtı geçersiz.');
    }

    return {
      data: {
        businessName: businessResponse.name,
        businessId: businessResponse.id,
        dateString: new Date().toLocaleDateString('tr-TR', {
          weekday: 'long',
          day: 'numeric',
          month: 'long',
        }),
        stats: {
          published: overview.published,
          sold: overview.reserved,
          remaining: overview.remaining,
        },
        listings: listingsResponse.data.map(mapBusinessListing),
        orders: ordersResponse.data.map(mapBusinessOrder),
      },
    };
  },

  /**
   * Teslim alma kodunu doğrulayıp teslimi tamamlar.
   * BusinessDashboardScreen → "Teslim et" butonunda kullanılır.
   */
  completePickup: async (code: string): Promise<any> => {
    const response = await apiClient.post('/business/pickups', { code });
    return response.data;
  },

  /**
   * Yeni çanta ilanı oluşturur.
   * CreateBagScreen'de kullanılır.
   */
  createListing: async (businessId: string, listingData: {
    title: string;
    category: string;
    description?: string;
    contentTags?: string[];
    allergenNote?: string;
    originalValue: number;
    price: number;
    quantity: number;
    pickupDate: string;
    pickupStart: string;
    pickupEnd: string;
    photoUrl?: string;
  }): Promise<any> => {
    const response = await apiClient.post(`/business/${businessId}/listings`, {
      title: listingData.title,
      category: listingData.category,
      description: listingData.description || '',
      content_tags: listingData.contentTags || [],
      allergen_note: listingData.allergenNote || null,
      original_value: listingData.originalValue,
      price: listingData.price,
      quantity: listingData.quantity,
      pickup_date: listingData.pickupDate,
      pickup_start: listingData.pickupStart,
      pickup_end: listingData.pickupEnd,
      photo_url: listingData.photoUrl || null,
    });
    return response.data;
  },

  uploadListingPhoto: async (image: ImagePicker.ImagePickerAsset): Promise<string> => {
    const formData = new FormData();
    if (image.file) {
      formData.append('file', image.file);
    } else {
      formData.append('file', {
        uri: image.uri,
        name: 'bag-photo.jpg',
        type: image.mimeType || 'image/jpeg',
      } as unknown as Blob);
    }
    const response = await apiClient.post<{ photo_url: string }>(
      '/business/me/listings/photo',
      formData,
      { headers: { 'Content-Type': 'multipart/form-data' } },
    );
    if (typeof response.data.photo_url !== 'string' || !/^\/uploads\/[a-f0-9]{32}\.(jpg|png)$/.test(response.data.photo_url)) {
      throw new Error('Çanta fotoğrafı yükleme yanıtı geçersiz.');
    }
    return response.data.photo_url;
  },
};
