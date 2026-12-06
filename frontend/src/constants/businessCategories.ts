import { Ionicons } from '@expo/vector-icons';

export const BUSINESS_CATEGORIES = [
  { value: 'bakery', label: 'Fırın', bagCategory: 'firin', icon: 'restaurant-outline' },
  { value: 'pastry', label: 'Pastane', bagCategory: 'pastane', icon: 'ice-cream-outline' },
  { value: 'dessert', label: 'Tatlıcı', bagCategory: 'tatli', icon: 'ice-cream-outline' },
  { value: 'cafe', label: 'Kafe', bagCategory: 'kafe', icon: 'cafe-outline' },
  { value: 'tea-house', label: 'Çay evi', bagCategory: 'cay_evi', icon: 'cafe-outline' },
  { value: 'restaurant', label: 'Restoran', bagCategory: 'restoran', icon: 'restaurant-outline' },
  { value: 'fast-food', label: 'Hızlı yemek', bagCategory: 'hizli_yemek', icon: 'fast-food-outline' },
  { value: 'market', label: 'Market', bagCategory: 'market', icon: 'basket-outline' },
  { value: 'produce', label: 'Manav', bagCategory: 'manav', icon: 'nutrition-outline' },
  { value: 'deli', label: 'Şarküteri', bagCategory: 'sarkuteri', icon: 'fast-food-outline' },
  { value: 'butcher', label: 'Kasap', bagCategory: 'kasap', icon: 'fast-food-outline' },
  { value: 'other', label: 'Diğer', bagCategory: 'diger', icon: 'ellipsis-horizontal-circle-outline' },
] as const satisfies readonly {
  value: string;
  label: string;
  bagCategory: string;
  icon: keyof typeof Ionicons.glyphMap;
}[];
