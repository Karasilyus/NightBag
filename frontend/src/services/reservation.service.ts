import { apiClient, resolveMediaUrl } from './api';

const defaultBagImage = 'https://images.unsplash.com/photo-1509440159596-0249088772ff?q=80&w=1000&auto=format&fit=crop';

export interface Reservation {
  id: string;
  listingId: string;
  businessId: string;
  businessName: string;
  businessAddress: string;
  bagTitle: string;
  date: string;
  pickupDate: string;
  pickupStart: string;
  timeInfo: string;
  price: number;
  quantity: number;
  paymentMethod: 'online' | 'at_business';
  code: string;
  status: 'active' | 'past';
  imageUrl: string;
  rating: number | null;
  coordinate: { latitude: number; longitude: number };
  pickedUpAt: string | null;
  createdAt: string;
  rawStatus: string;
}

export const isReservation = (value: unknown): value is Reservation => {
  if (typeof value !== 'object' || value === null) return false;
  const reservation = value as Record<string, unknown>;
  return typeof reservation.id === 'string'
    && typeof reservation.code === 'string'
    && typeof reservation.businessName === 'string'
    && typeof reservation.bagTitle === 'string';
};

// Backend'den dönen Reservation tipini frontend'in beklediği formata dönüştürür.
const mapReservation = (r: any): Reservation => ({
  id: r.id,
  listingId: r.listing_id,
  businessId: r.business_id,
  businessName: r.business_name,
  businessAddress: r.business_address,
  bagTitle: r.title,
  date: r.pickup_date,
  pickupDate: r.pickup_date,
  pickupStart: r.pickup_start,
  timeInfo: `${r.pickup_start}-${r.pickup_end}`,
  price: r.total_price,
  quantity: r.quantity,
  paymentMethod: r.payment_method === 'online' ? 'online' : 'at_business',
  code: r.pickup_code,
  status: r.status === 'pending_pickup' ? 'active' : 'past',
  imageUrl: resolveMediaUrl(r.photo_url) || defaultBagImage,
  rating: null,
  coordinate: { latitude: r.lat, longitude: r.lon },
  pickedUpAt: r.picked_up_at,
  createdAt: r.created_at,
  rawStatus: r.status, // picked_up, cancelled, expired vb.
});

// Frontend tab adı → Backend scope parametresi
const tabToScope = (tab: string): string => {
  const map: Record<string, string> = {
    'Tümü': 'all',
    'Aktif': 'active',
    'Geçmiş': 'past',
  };
  return map[tab] || 'all';
};

export const reservationService = {
  /**
   * Müşterinin rezervasyonlarını listeler.
   * MyOrdersScreen'de kullanılır.
   */
  getReservations: async (statusFilter: string = 'Tümü'): Promise<{ data: Reservation[] }> => {
    const response = await apiClient.get('/reservations', {
      params: { status: tabToScope(statusFilter) },
    });
    if (!Array.isArray(response.data)) {
      throw new Error('Rezervasyon listesi yanıtı geçersiz.');
    }
    return { data: response.data.map(mapReservation) };
  },

  /**
   * Yeni rezervasyon oluşturur.
   * CheckoutScreen → onay butonunda kullanılır.
   */
  reserve: async (listingId: string, quantity: number = 1, acceptedTerms = false): Promise<Reservation> => {
    const response = await apiClient.post(`/listings/${listingId}/reserve`, {
      quantity,
      accepted_terms: acceptedTerms,
    });
    return mapReservation(response.data);
  },

  /**
   * Bekleyen bir rezervasyonu iptal eder.
   */
  cancelReservation: async (reservationId: string): Promise<void> => {
    await apiClient.post(`/reservations/${reservationId}/cancel`);
  },
};
