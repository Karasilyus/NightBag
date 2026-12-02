import AsyncStorage from '@react-native-async-storage/async-storage';
import { apiClient, resolveMediaUrl } from './api';
import type * as ImagePicker from 'expo-image-picker';

export interface CustomerProfileDetails {
  fullName: string;
  phone: string;
}

export interface BusinessProfileDetails {
  name: string;
  category: string;
  address: string;
  district: string;
  phone: string;
  latitude: number | null;
  longitude: number | null;
  imageUri: string | null;
  photoUrl: string | null;
  description: string;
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

const categoryToApi: Record<string, string> = {
  'Fırın': 'firin',
  'Kafe': 'kafe',
  'Tatlı': 'tatli',
  'Yemek': 'yemek',
};
const categoryFromApi: Record<string, string> = {
  firin: 'Fırın',
  kafe: 'Kafe',
  tatli: 'Tatlı',
  yemek: 'Yemek',
};

export const profileService = {
  getCustomerDetails: async (_userId: string, fallbackName: string): Promise<CustomerProfileDetails> => {
    const response = await apiClient.get<{ full_name: string; phone?: string }>('/users/me');
    if (typeof response.data.full_name !== 'string') {
      throw new Error('Profil bilgileri yanıtı geçersiz.');
    }
    return {
      fullName: response.data.full_name.trim() || fallbackName,
      phone: response.data.phone || '',
    };
  },

  saveCustomerDetails: async (_userId: string, details: CustomerProfileDetails): Promise<void> => {
    const response = await apiClient.put<{ id: string; full_name: string; phone?: string }>('/users/me', {
      full_name: details.fullName,
      phone: details.phone,
    });
    const storedUser = await AsyncStorage.getItem('currentUser');
    if (storedUser) {
      const user: unknown = JSON.parse(storedUser);
      if (typeof user === 'object' && user !== null && 'id' in user && user.id === response.data.id) {
        await AsyncStorage.setItem('currentUser', JSON.stringify({
          ...user,
          full_name: response.data.full_name,
          fullName: response.data.full_name,
          phone: response.data.phone || '',
        }));
      }
    }
  },

  getBusinessDetails: async (_businessId: string, fallbackName: string): Promise<BusinessProfileDetails> => {
    const response = await apiClient.get<BusinessResponse>('/business/me');
    const business = response.data;
    if (!business?.id || !business.name) {
      throw new Error('İşletme profili yanıtı geçersiz.');
    }
    return {
      name: business.name || fallbackName,
      category: categoryFromApi[business.category] || 'Fırın',
      address: business.address || '',
      district: business.district || '',
      phone: business.phone || '',
      latitude: Number.isFinite(business.lat) ? business.lat : null,
      longitude: Number.isFinite(business.lon) ? business.lon : null,
      imageUri: resolveMediaUrl(business.photo_url),
      photoUrl: business.photo_url || null,
      description: business.description || '',
    };
  },

  saveBusinessDetails: async (
    _businessId: string,
    details: BusinessProfileDetails,
    selectedImage?: ImagePicker.ImagePickerAsset | null,
  ): Promise<void> => {
    let remotePhotoUrl = details.photoUrl;
    if (selectedImage) {
      const formData = new FormData();
      if (selectedImage.file) {
        formData.append('file', selectedImage.file);
      } else {
        const uploadFile = {
          uri: selectedImage.uri,
          name: 'business-photo.jpg',
          type: selectedImage.mimeType || 'image/jpeg',
        };
        formData.append('file', uploadFile as unknown as Blob);
      }
      const response = await apiClient.post<{ photo_url: string }>('/business/me/photo', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      if (typeof response.data.photo_url !== 'string' || !response.data.photo_url.startsWith('/uploads/')) {
        throw new Error('İşletme fotoğrafı yükleme yanıtı geçersiz.');
      }
      remotePhotoUrl = response.data.photo_url;
    }

    await apiClient.put('/business/me', {
      name: details.name,
      category: categoryToApi[details.category] || details.category,
      description: details.description,
      address: details.address,
      district: details.district,
      phone: details.phone,
      lat: details.latitude,
      lon: details.longitude,
      photo_url: remotePhotoUrl,
    });
  },
};
