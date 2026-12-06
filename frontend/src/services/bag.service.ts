import { apiClient, resolveMediaUrl } from './api';
import { BUSINESS_CATEGORIES } from '../constants/businessCategories';

export interface Bag {
  id: string;
  businessId: string;
  businessName: string;
  bagType: string;
  category: string;
  distance: string;
  timeInfo: string;
  price: number;
  originalPrice: number;
  imageUrl: string;
  remainingBags: number;
  coordinate: { latitude: number; longitude: number };
  description?: string;
  contentTags: string[];
  allergenNote?: string;
  status?: string;
  rating?: number;
  reviewCount?: number;
  listingRating?: number;
  listingReviewCount?: number;
}

export const isBag = (value: unknown): value is Bag => {
  if (typeof value !== 'object' || value === null) return false;
  const bag = value as Record<string, unknown>;
  return typeof bag.id === 'string'
    && typeof bag.businessId === 'string'
    && typeof bag.businessName === 'string'
    && typeof bag.bagType === 'string'
    && typeof bag.price === 'number';
};

// Backend'den dönen Listing tipini frontend'in beklediği formata dönüştürür.
export const mapListingToBag = (listing: any): Bag => ({
  id: listing.id,
  businessName: listing.business_name,
  bagType: listing.title,
  category: categoryDisplayName(listing.category),
  distance: listing.distance_m != null
    ? listing.distance_m < 1000
      ? `${Math.round(listing.distance_m)}m`
      : `${(listing.distance_m / 1000).toFixed(1)}km`
    : '',
  timeInfo: `${listing.pickup_date} ${listing.pickup_start}-${listing.pickup_end}`,
  price: listing.price,
  originalPrice: listing.original_value,
  imageUrl: resolveMediaUrl(listing.photo_url) || 'https://images.unsplash.com/photo-1509440159596-0249088772ff?q=80&w=1000&auto=format&fit=crop',
  remainingBags: listing.quantity_remaining,
  coordinate: { latitude: listing.lat, longitude: listing.lon },
  // Ham veri (detay ekranında kullanılabilir)
  description: listing.description,
  contentTags: listing.content_tags || [],
  allergenNote: listing.allergen_note,
  status: listing.status,
  businessId: listing.business_id,
  rating: listing.rating,
  reviewCount: listing.review_count,
  listingRating: listing.listing_rating,
  listingReviewCount: listing.listing_review_count,
});

// Backend kategori → Ekran görüntüleme adı
const categoryDisplayName = (cat: string): string => {
  return BUSINESS_CATEGORIES.find((category) => category.bagCategory === cat)?.label
    || (cat === 'yemek' ? 'Yemek' : cat);
};

// Ekranda seçilen kategori → Backend'in beklediği değer
const categoryToApi = (displayName: string): string => {
  if (displayName === 'Tümü') return '';
  if (displayName === 'Yemek') return 'yemek';
  return BUSINESS_CATEGORIES.find((category) => category.label === displayName)?.bagCategory || '';
};

export const bagService = {
  /**
   * Yakındaki çantaları listeler.
   * HomeScreen ve MapScreen'de kullanılır.
   */
  getBags: async (
    category: string = 'Tümü',
    searchQuery: string = '',
    lat: number = 40.9845,
    lon: number = 29.0260,
    radius: number = 5000,
    sort: '' | 'rating' = ''
  ): Promise<{ data: Bag[] }> => {
    const response = await apiClient.get('/listings/nearby', {
      params: {
        lat,
        lon,
        radius,
        category: categoryToApi(category),
        q: searchQuery.trim(),
        limit: 50,
        sort,
      },
    });
    if (!Array.isArray(response.data)) {
      throw new Error('Çanta listesi yanıtı geçersiz.');
    }
    return { data: response.data.map(mapListingToBag) };
  },

  /**
   * Tek bir çanta ilanının detayını getirir.
   * BagDetailScreen'de kullanılır.
   */
  getBagDetail: async (id: string): Promise<Bag> => {
    const response = await apiClient.get(`/listings/${id}`);
    return mapListingToBag(response.data);
  },
};
