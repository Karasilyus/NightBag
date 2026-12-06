import { Ionicons } from '@expo/vector-icons';

export const BUSINESS_CATEGORIES = [
  { value: 'bakery', label: 'Fırın', apiCategory: 'firin', bagCategory: 'firin', icon: 'restaurant-outline' },
  { value: 'pastry', label: 'Pastane', apiCategory: 'tatli', bagCategory: 'pastane', icon: 'ice-cream-outline' },
  { value: 'dessert', label: 'Tatlıcı', apiCategory: 'tatli', bagCategory: 'tatli', icon: 'ice-cream-outline' },
  { value: 'cafe', label: 'Kafe', apiCategory: 'kafe', bagCategory: 'kafe', icon: 'cafe-outline' },
  { value: 'tea-house', label: 'Çay evi', apiCategory: 'kafe', bagCategory: 'cay_evi', icon: 'cafe-outline' },
  { value: 'restaurant', label: 'Restoran', apiCategory: 'yemek', bagCategory: 'restoran', icon: 'restaurant-outline' },
  { value: 'fast-food', label: 'Hızlı yemek', apiCategory: 'yemek', bagCategory: 'hizli_yemek', icon: 'fast-food-outline' },
  { value: 'market', label: 'Market', apiCategory: 'yemek', bagCategory: 'market', icon: 'basket-outline' },
  { value: 'produce', label: 'Manav', apiCategory: 'yemek', bagCategory: 'manav', icon: 'nutrition-outline' },
  { value: 'deli', label: 'Şarküteri', apiCategory: 'yemek', bagCategory: 'sarkuteri', icon: 'fast-food-outline' },
  { value: 'butcher', label: 'Kasap', apiCategory: 'yemek', bagCategory: 'kasap', icon: 'fast-food-outline' },
  { value: 'other', label: 'Diğer', apiCategory: 'yemek', bagCategory: 'diger', icon: 'ellipsis-horizontal-circle-outline' },
] as const satisfies readonly {
  value: string;
  label: string;
  apiCategory: string;
  bagCategory: string;
  icon: keyof typeof Ionicons.glyphMap;
}[];
