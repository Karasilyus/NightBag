import React, { useState, useEffect } from 'react';
import { ActivityIndicator, View, Text, StyleSheet, SafeAreaView, ScrollView, TouchableOpacity, Image, Modal, Pressable, Switch, Linking, Platform, TextInput } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import theme from '../constants/theme';
import { authService } from '../services/auth.service';
import { FavoriteBusiness, favoritesService } from '../services/favorites.service';
import { preferencesService, UserPreferences } from '../services/preferences.service';
import { profileService } from '../services/profile.service';
import { reservationService } from '../services/reservation.service';
import { notificationsService } from '../services/notifications.service';
import { NotificationPermissionResult } from '../services/notifications.types';
import LegalDraftNotice from '../components/LegalDraftNotice';
import { adminService, PageMetadata, UserComplaint } from '../services/admin.service';
import type { LegacyNavigation } from '../navigation/ExpoScreen';

const EMPTY_COMPLAINTS_PAGE: PageMetadata = {
  page: 1,
  page_size: 20,
  total: 0,
  total_pages: 0,
};

const complaintStatusLabel: Record<string, string> = {
  open: 'Yeni',
  in_review: 'İncelemede',
  resolved: 'Çözüldü',
  rejected: 'Reddedildi',
};

const ProfileScreen = ({ navigation }: { navigation: LegacyNavigation }) => {
  const [user, setUser] = useState({ 
    id: '',
    fullName: 'Misafir', 
    email: '',
    role: '',
    business_id: '',
    business_approval_status: '' as '' | 'pending' | 'approved' | 'rejected',
    profilePhone: '',
    profilePhotoUrl: null as string | null,
    profileStats: { savedBags: 0, moneySaved: 0 },
    savedBusinesses: [] as FavoriteBusiness[]
  });
  const [preferences, setPreferences] = useState<UserPreferences>({
    searchRadiusKm: 5,
    notificationsEnabled: true,
    location: null,
    favoriteCategories: [],
  });
  const [activeModal, setActiveModal] = useState<'location' | 'privacy' | 'help' | 'complaints' | null>(null);
  const [supportError, setSupportError] = useState('');
  const [complaintSubject, setComplaintSubject] = useState('');
  const [complaintMessage, setComplaintMessage] = useState('');
  const [complaintSuccess, setComplaintSuccess] = useState('');
  const [myComplaints, setMyComplaints] = useState<UserComplaint[]>([]);
  const [myComplaintsPagination, setMyComplaintsPagination] = useState(EMPTY_COMPLAINTS_PAGE);
  const [myComplaintsLoading, setMyComplaintsLoading] = useState(false);
  const [myComplaintsError, setMyComplaintsError] = useState('');
  const [passwordChangeRequired, setPasswordChangeRequired] = useState(false);
  const [settingsError, setSettingsError] = useState('');
  const [pushRegistrationMessage, setPushRegistrationMessage] = useState('');
  const [arePreferencesLoaded, setArePreferencesLoaded] = useState(false);
  const [isUpdatingNotifications, setIsUpdatingNotifications] = useState(false);
  const [updatingFavoriteBusinessId, setUpdatingFavoriteBusinessId] = useState<string | null>(null);
  const canAccessBusinessPanel = user.role === 'business_owner'
    && Boolean(user.business_id)
    && user.business_approval_status === 'approved'
    && Boolean(user.email.trim());
  const favoritePlaces = user.savedBusinesses;

  useEffect(() => {
    const loadUser = async () => {
      const results = await Promise.allSettled([
        authService.restoreSession(),
        preferencesService.getPreferences(),
        authService.getCurrentUserStats(),
        favoritesService.getFavoriteBusinesses(),
        adminService.getNotifications(),
      ]);
      const [currentUserResult, preferencesResult, statsResult, favoritesResult, notificationsResult] = results;
      const failures = results.filter((result) => result.status === 'rejected').length;
      let profileDetails: { fullName: string; phone: string; photoUrl: string | null } | null = null;
      let profileDetailsError = false;

      if (preferencesResult.status === 'fulfilled') {
        setPreferences(preferencesResult.value);
        setArePreferencesLoaded(true);
      }
      if (currentUserResult.status === 'fulfilled' && currentUserResult.value) {
        const currentUser = currentUserResult.value;
        setPasswordChangeRequired(Boolean((currentUser as any).password_change_required));
        if (notificationsResult.status === 'fulfilled') {
          const list = (notificationsResult.value.data as any).notifications as any[];
          if (list?.some((item) => item.type === 'password_change')) {
            setPasswordChangeRequired(true);
          }
        }
        if (
          preferencesResult.status === 'fulfilled'
          && preferencesResult.value.notificationsEnabled
          && Platform.OS !== 'web'
        ) {
          try {
            const registered = await notificationsService.registerPushToken();
            setPushRegistrationMessage(registered
              ? 'Cihaz push kaydı hazır; sunucu bildirimi için EAS push kimlik bilgileri de yapılandırılmış olmalı.'
              : 'Cihaz push kaydı tamamlanamadı. Telefon izni ve EAS proje kimliğini kontrol et; teslim hatırlatıcıları yerel olarak kurulabilir.');
          } catch (error) {
            console.error('Sunucu bildirimleri eşitlenemedi:', error);
            setPushRegistrationMessage('Sunucu push kaydı eşitlenemedi. Bağlantıyı ve EAS bildirim ayarlarını kontrol et.');
          }
        }
        try {
          profileDetails = await profileService.getCustomerDetails(
            currentUser.id,
            currentUser.fullName
          );
        } catch (error) {
          console.error('Cihazdaki profil alanları yüklenemedi:', error);
          profileDetailsError = true;
        }
        setUser((previous) => ({
          ...previous,
          ...currentUser,
          fullName: profileDetails?.fullName || currentUser.fullName,
          profilePhone: profileDetails?.phone || '',
          profilePhotoUrl: profileDetails?.photoUrl || null,
          profileStats: statsResult.status === 'fulfilled' ? statsResult.value : previous.profileStats,
          savedBusinesses: favoritesResult.status === 'fulfilled'
            ? favoritesResult.value
            : previous.savedBusinesses,
        }));
      }
      setSettingsError(
        profileDetailsError
            ? 'Bu cihazdaki profil alanları yüklenemedi.'
            : failures > 0
              ? 'Profil bilgilerinin bir kısmı yüklenemedi.'
              : ''
      );
    };

    const refreshUser = () => {
      loadUser().catch((error) => {
        console.error('Profil bilgileri yüklenemedi:', error);
        setSettingsError('Profil bilgileri yüklenemedi. Lütfen tekrar deneyin.');
      });
    };

    refreshUser();
    const unsubscribe = navigation.addListener('focus', () => {
      loadUser().catch((error) => {
        console.error('Profil bilgileri yüklenemedi:', error);
        setSettingsError('Profil bilgileri yüklenemedi. Lütfen tekrar deneyin.');
      });
      setPasswordChangeRequired(false);
    });
    return unsubscribe;
  }, [navigation]);

  const handleLogout = async () => {
    try {
      await authService.logout();
    } catch (error) {
      console.error('Sunucu oturumu kapatılamadı:', error);
    } finally {
      navigation.replace('Welcome');
    }
  };

  const getInitials = (name: string) => {
    const words = name.trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) return 'NB';
    if (words.length >= 2) {
      return (words[0][0] + words[1][0]).toUpperCase();
    }
    return name.substring(0, 2).toUpperCase();
  };

  const updateRadius = async (searchRadiusKm: number) => {
    try {
      const updatedPreferences = await preferencesService.updatePreferences({ searchRadiusKm });
      setPreferences(updatedPreferences);
      setSettingsError('');
    } catch (error) {
      console.error('Arama mesafesi kaydedilemedi:', error);
      setSettingsError('Arama mesafesi kaydedilemedi. Lütfen tekrar deneyin.');
    }
  };

  const updateNotificationPreference = async (notificationsEnabled: boolean) => {
    setIsUpdatingNotifications(true);
    setSettingsError('');
    let preferenceSaved = false;
    try {
      let permission: NotificationPermissionResult = 'unsupported';
      if (notificationsEnabled) {
        permission = await notificationsService.requestPermission();
        if (permission === 'denied') {
          setSettingsError('Hatırlatıcılar için telefon bildirim izni gerekli.');
          return;
        }
      }

      const updatedPreferences = await preferencesService.updatePreferences({ notificationsEnabled });
      setPreferences(updatedPreferences);
      preferenceSaved = true;

      if (notificationsEnabled && permission === 'granted') {
        let pushRegistered = false;
        let pushRegistrationFailed = false;
        try {
          pushRegistered = await notificationsService.registerPushToken();
        } catch (error) {
          console.error('Sunucu bildirimi kaydedilemedi:', error);
          pushRegistrationFailed = true;
        }
        setPushRegistrationMessage(pushRegistered
          ? 'Cihaz push kaydı hazır; sunucu bildirimi için EAS push kimlik bilgileri de yapılandırılmış olmalı.'
          : 'Cihaz push kaydı tamamlanamadı. Teslim hatırlatıcıları bu telefonda yerel olarak kurulacak.');
        try {
          const activeReservations = await reservationService.getReservations('Aktif');
          for (const reservation of activeReservations.data) {
            await notificationsService.schedulePickupReminder(reservation);
          }
          if (!pushRegistered && user.id) {
            setSettingsError(pushRegistrationFailed
              ? 'Sunucu bildirimi eşitlenemedi; bu cihazda yerel hatırlatıcı kullanılacak.'
              : 'Sunucu bildirimi için EAS proje kimliği ve push kimlik bilgileri gerekir; bu cihazda yerel hatırlatıcı kullanılacak.');
          }
        } catch (error) {
          console.error('Aktif rezervasyon hatırlatıcıları planlanamadı:', error);
          setSettingsError('Bildirimler açıldı ancak bazı rezervasyonlar için hatırlatıcı kurulamadı.');
        }
      } else if (!notificationsEnabled) {
        setPushRegistrationMessage('');
        await notificationsService.cancelAllPickupReminders();
        await notificationsService.unregisterPushToken();
      }
    } catch (error) {
      console.error('Bildirim tercihi güncellenemedi:', error);
      setSettingsError(preferenceSaved
        ? 'Bildirim tercihi kaydedildi ancak cihaz eşitlemesi tamamlanamadı.'
        : 'Bildirim tercihi güncellenemedi. Lütfen tekrar deneyin.');
    } finally {
      setIsUpdatingNotifications(false);
    }
  };

  const openSupportEmail = async () => {
    try {
      await Linking.openURL('mailto:?subject=NightBag%20destek');
    } catch (error) {
      console.error('E-posta uygulaması açılamadı:', error);
      setSupportError('E-posta uygulaması açılamadı. Lütfen cihazınızda bir e-posta uygulaması ayarlayın.');
    }
  };

  const submitComplaint = async () => {
    setSupportError('');
    setComplaintSuccess('');
    if (!complaintSubject.trim() || !complaintMessage.trim()) {
      setSupportError('Konu ve şikayet açıklaması zorunlu.');
      return;
    }
    try {
      await adminService.createComplaint(complaintSubject.trim(), complaintMessage.trim());
      setComplaintSubject('');
      setComplaintMessage('');
      setComplaintSuccess('Şikayetiniz alındı. İlgili ekip en kısa sürede inceleyecek.');
    } catch {
      setSupportError('Şikayet gönderilemedi. Lütfen tekrar deneyin.');
    }
  };

  const loadMyComplaints = async (page = 1) => {
    setMyComplaintsLoading(true);
    setMyComplaintsError('');
    try {
      const response = await adminService.getMyComplaints({ page, page_size: 20 });
      setMyComplaints(response.data.items);
      setMyComplaintsPagination(response.data.pagination);
    } catch (error) {
      console.error('Kullanıcı şikayetleri yüklenemedi:', error);
      setMyComplaintsError('Şikayetler yüklenemedi. Bağlantını kontrol edip tekrar dene.');
    } finally {
      setMyComplaintsLoading(false);
    }
  };

  const removeFavoriteBusiness = async (businessId: string) => {
    try {
      await favoritesService.setFavorite(businessId, true);
      setUser((previous) => ({
        ...previous,
        savedBusinesses: previous.savedBusinesses.filter((favorite) => favorite.businessId !== businessId),
      }));
      setSettingsError('');
    } catch (error) {
      console.error('Favori işletme kaldırılamadı:', error);
      setSettingsError('Favori işletme kaldırılamadı. Lütfen tekrar deneyin.');
    }
  };

  const updateFavoriteBusinessNotifications = async (businessId: string, enabled: boolean) => {
    if (!arePreferencesLoaded) {
      setSettingsError('Bildirim tercihleri yüklenene kadar lütfen bekle.');
      return;
    }
    if (enabled && !preferences.notificationsEnabled) {
      setSettingsError('Favori işletme bildirimleri için önce genel bildirimleri aç.');
      return;
    }
    if (enabled && Platform.OS === 'web') {
      setSettingsError('Favori işletme bildirimleri iOS ve Android uygulamasında kullanılabilir.');
      return;
    }

    setUpdatingFavoriteBusinessId(businessId);
    setSettingsError('');
    try {
      if (enabled) {
        const permission = await notificationsService.requestPermission();
        if (permission !== 'granted') {
          setSettingsError('Favori işletme bildirimleri için telefon bildirim izni gerekli.');
          return;
        }
        const registered = await notificationsService.registerPushToken();
        if (!registered) {
          setSettingsError('Push kaydı tamamlanamadı. Oturum, EAS proje kimliği ve bildirim yapılandırmasını kontrol et.');
          return;
        }
      }

      await favoritesService.setBusinessNotifications(businessId, enabled);
      setUser((previous) => ({
        ...previous,
        savedBusinesses: previous.savedBusinesses.map((business) => (
          business.businessId === businessId
            ? { ...business, notificationsEnabled: enabled }
            : business
        )),
      }));
    } catch (error) {
      console.error('Favori işletme bildirimi güncellenemedi:', error);
      setSettingsError('Favori işletme bildirimi kaydedilemedi. Lütfen tekrar deneyin.');
    } finally {
      setUpdatingFavoriteBusinessId(null);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Profilim</Text>
        <TouchableOpacity onPress={handleLogout}>
          <Ionicons name="log-out-outline" size={24} color={theme.COLORS.text} />
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {user.role === 'business_owner' && user.business_approval_status === 'pending' && (
          <View style={styles.approvalPending}>
            <View style={styles.approvalPendingIcon}>
              <Ionicons name="time-outline" size={20} color="#B7791F" />
            </View>
            <View style={styles.approvalPendingCopy}>
              <Text style={styles.approvalPendingTitle}>İşletme onayı bekleniyor</Text>
              <Text style={styles.approvalPendingText}>
                Admin işletme başvurunu onaylayana kadar müşteri özelliklerini kullanabilirsin. Onaydan sonra çanta yayınlayabilirsin.
              </Text>
            </View>
          </View>
        )}
        {passwordChangeRequired && (
          <TouchableOpacity style={styles.passwordWarning} onPress={() => navigation.navigate('PasswordReset', { initialEmail: user.email })}>
            <View style={styles.passwordWarningIcon}>
              <Ionicons name="key-outline" size={20} color={theme.COLORS.error} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.passwordWarningTitle}>Zorunlu şifre değişikliği</Text>
              <Text style={styles.passwordWarningText}>Güvenliğiniz için şifrenizi şimdi güncelleyin.</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={theme.COLORS.textSecondary} />
          </TouchableOpacity>
        )}
        {/* Kullanıcı Kartı */}
        <View style={styles.userRow}>
          {user.profilePhotoUrl
            ? <Image
                source={{ uri: user.profilePhotoUrl }}
                style={styles.avatarImage}
                accessibilityLabel={`${user.fullName} profil fotoğrafı`}
              />
            : <View style={styles.avatar}>
                <Text style={styles.avatarText}>{getInitials(user.fullName)}</Text>
              </View>}
          <View style={styles.userInfo}>
            <Text style={styles.userName}>{user.fullName}</Text>
            <Text style={styles.userContact}>{user.email}</Text>
            {user.profilePhone ? <Text style={styles.userContact}>{user.profilePhone}</Text> : null}
            <TouchableOpacity
              style={styles.editBtn}
              onPress={() => {
                if (!user.id) {
                  setSettingsError('Profil düzenleme için kullanıcı bilgisi yüklenemedi.');
                  return;
                }
                navigation.navigate('EditProfile', {
                  userId: user.id,
                  fullName: user.fullName,
                  email: user.email,
                });
              }}
              accessibilityRole="button"
            >
              <Text style={styles.editBtnText}>Profilini düzenle</Text>
              <Ionicons name="create-outline" size={15} color={theme.COLORS.primary} />
            </TouchableOpacity>
          </View>
        </View>

        {/* İstatistikler */}
        <View style={styles.statsRow}>
          <View style={styles.statBox}>
            <Text style={styles.statValue}>{user.profileStats.savedBags} çanta</Text>
            <Text style={styles.statLabel}>Kurtarılan</Text>
          </View>
          <View style={styles.statDivider} />
          <View style={styles.statBox}>
            <Text style={styles.statValue}>{user.profileStats.moneySaved} ₺</Text>
            <Text style={styles.statLabel}>Yaklaşık kazanılan tutar</Text>
          </View>
        </View>

        {/* Ayarlar Menüsü */}
        {settingsError ? <Text style={styles.settingsError}>{settingsError}</Text> : null}
        <Text style={styles.sectionTitle}>Ayarlar</Text>
        <View style={styles.menuContainer}>
          <TouchableOpacity style={styles.menuItem} onPress={() => setActiveModal('location')}>
            <View style={styles.menuLeft}>
              <Ionicons name="location-outline" size={20} color={theme.COLORS.textSecondary} />
              <Text style={styles.menuText}>Konum ve adres alanı</Text>
            </View>
            <View style={styles.menuRight}>
              <Text style={styles.menuValue}>{preferences.searchRadiusKm} km</Text>
              <Ionicons name="chevron-forward" size={16} color={theme.COLORS.textSecondary} />
            </View>
          </TouchableOpacity>

          <View style={styles.menuItem}>
            <View style={styles.menuLeft}>
              <Ionicons name="notifications-outline" size={20} color={theme.COLORS.textSecondary} />
              <Text style={styles.menuText}>Bildirimler</Text>
            </View>
            <View style={styles.menuRight}>
              <Text style={styles.menuValue}>{preferences.notificationsEnabled ? 'Açık' : 'Kapalı'}</Text>
              <Switch
                value={preferences.notificationsEnabled}
                onValueChange={updateNotificationPreference}
                disabled={isUpdatingNotifications || !arePreferencesLoaded}
                trackColor={{ false: theme.COLORS.border, true: theme.COLORS.tagBackground }}
                thumbColor={preferences.notificationsEnabled ? theme.COLORS.primary : '#f4f3f4'}
                accessibilityLabel="Bildirim tercihini değiştir"
              />
            </View>
          </View>
          <Text style={styles.preferenceNote}>
            {Platform.OS === 'web'
              ? 'Teslim hatırlatıcıları telefon uygulamasında çalışır.'
              : 'Teslimden 30 dakika önce bildirim gönderilir. Sunucu bildirimi için EAS proje kimliği, push kimlik bilgileri ve telefon izni gerekir.'}
          </Text>
          {Platform.OS !== 'web' && pushRegistrationMessage ? (
            <Text style={styles.preferenceNote}>{pushRegistrationMessage}</Text>
          ) : null}

          <TouchableOpacity style={styles.menuItem} onPress={() => setActiveModal('privacy')}>
            <View style={styles.menuLeft}>
              <Ionicons name="shield-checkmark-outline" size={20} color={theme.COLORS.textSecondary} />
              <Text style={styles.menuText}>Hesap ve gizlilik</Text>
            </View>
            <Ionicons name="chevron-forward" size={16} color={theme.COLORS.textSecondary} />
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.menuItem}
            onPress={() => navigation.navigate('PasswordReset', { initialEmail: user.email })}
            accessibilityRole="button"
          >
            <View style={styles.menuLeft}>
              <Ionicons name="key-outline" size={20} color={theme.COLORS.textSecondary} />
              <Text style={styles.menuText}>Şifre değiştir</Text>
            </View>
            <Ionicons name="chevron-forward" size={16} color={theme.COLORS.textSecondary} />
          </TouchableOpacity>

          <TouchableOpacity style={[styles.menuItem, { borderBottomWidth: 0 }]} onPress={() => {
            setSupportError('');
            setActiveModal('help');
          }}>
            <View style={styles.menuLeft}>
              <Ionicons name="help-circle-outline" size={20} color={theme.COLORS.textSecondary} />
              <Text style={styles.menuText}>Yardım ve destek</Text>
            </View>
            <Ionicons name="chevron-forward" size={16} color={theme.COLORS.textSecondary} />
          </TouchableOpacity>
        </View>

        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Favori mekanların</Text>
          <Text style={styles.seeAllText}>{favoritePlaces.length} mekan</Text>
          </View>
          <Text style={styles.preferenceNote}>
            {Platform.OS === 'web'
              ? 'Yeni çanta bildirimleri iOS ve Android uygulamasında kullanılabilir.'
              : preferences.notificationsEnabled
                ? 'Yeni çanta uyarıları için cihaz bildirim izni ve sunucu push kaydı gerekir.'
                : 'Favori işletme uyarılarını açmak için genel bildirimleri etkinleştir.'}
          </Text>
          {favoritePlaces.map((place) => (
            <View key={place.businessId} style={styles.favCard}>
              {place.imageUrl
                ? <Image source={{ uri: place.imageUrl }} style={styles.favImage} />
                : <View style={[styles.favImage, styles.favImagePlaceholder]}>
                    <Ionicons name="storefront-outline" size={20} color={theme.COLORS.primary} />
                  </View>}
              <View style={styles.favInfo}>
                <Text style={styles.favName}>{place.businessName}</Text>
                <View style={styles.favNotificationRow}>
                  <Text style={styles.favDesc}>Yeni çanta bildirimi</Text>
                  <Switch
                    value={place.notificationsEnabled}
                    onValueChange={(enabled) => updateFavoriteBusinessNotifications(place.businessId, enabled)}
                    disabled={
                      ((Platform.OS === 'web' || !preferences.notificationsEnabled)
                        && !place.notificationsEnabled)
                      || !arePreferencesLoaded
                      || updatingFavoriteBusinessId === place.businessId
                    }
                    trackColor={{ false: theme.COLORS.border, true: theme.COLORS.tagBackground }}
                    thumbColor={place.notificationsEnabled ? theme.COLORS.primary : '#f4f3f4'}
                    accessibilityLabel={`${place.businessName} yeni çanta bildirimleri`}
                    accessibilityState={{
                      checked: place.notificationsEnabled,
                      disabled: ((Platform.OS === 'web' || !preferences.notificationsEnabled)
                        && !place.notificationsEnabled)
                        || !arePreferencesLoaded
                        || updatingFavoriteBusinessId === place.businessId,
                    }}
                  />
                </View>
              </View>
              <TouchableOpacity
                onPress={() => removeFavoriteBusiness(place.businessId)}
                accessibilityRole="button"
                accessibilityLabel={`${place.businessName} favorilerden çıkar`}
              >
                <Ionicons name="heart" size={22} color={theme.COLORS.primary} />
              </TouchableOpacity>
            </View>
          ))}
          {favoritePlaces.length === 0 && (
            <Text style={styles.emptyFavorites}>Bir işletmenin çantasındaki kalp simgesine dokunarak favorilerine ekleyebilirsin.</Text>
          )}

        {canAccessBusinessPanel && (
          <TouchableOpacity
            style={styles.businessSwitchBtn}
            onPress={() => navigation.navigate('BusinessFlow')}
            accessibilityRole="button"
          >
            <Ionicons name="storefront-outline" size={20} color={theme.COLORS.primary} />
            <Text style={styles.businessSwitchText}>İşletme paneline geç</Text>
            <Ionicons name="arrow-forward" size={16} color={theme.COLORS.primary} style={{ marginLeft: 'auto' }} />
          </TouchableOpacity>
        )}
      </ScrollView>

      <Modal visible={activeModal !== null} transparent animationType="fade" onRequestClose={() => setActiveModal(null)}>
        <Pressable style={styles.modalBackdrop} onPress={() => setActiveModal(null)}>
          <Pressable style={styles.modalCard} onPress={(event) => event.stopPropagation()}>
            <ScrollView contentContainerStyle={styles.modalCardContent}>
            {activeModal === 'location' && (
              <>
                <Text style={styles.modalTitle}>Konum ve arama alanı</Text>
                <Text style={styles.modalDescription}>Yakınındaki çantaları hangi mesafede arayalım?</Text>
                <View style={styles.radiusOptions}>
                  {[2, 5, 10, 20, 50].map((radius) => (
                    <TouchableOpacity
                      key={radius}
                      style={[styles.radiusOption, preferences.searchRadiusKm === radius && styles.radiusOptionSelected]}
                      onPress={() => updateRadius(radius)}
                    >
                      <Text style={[styles.radiusOptionText, preferences.searchRadiusKm === radius && styles.radiusOptionTextSelected]}>{radius} km</Text>
                    </TouchableOpacity>
                  ))}
                </View>
                <Text style={styles.modalDescription}>
                  Seçili konum: {preferences.location?.label || 'Kadıköy, İstanbul'}
                </Text>
                <TouchableOpacity style={styles.modalPrimaryButton} onPress={() => {
                  setActiveModal(null);
                  navigation.navigate('LocationPicker', { returnToProfile: true });
                }}>
                  <Text style={styles.modalPrimaryText}>Haritada konumu seç</Text>
                </TouchableOpacity>
              </>
            )}

            {activeModal === 'privacy' && (
              <>
                <Text style={styles.modalTitle}>Hesap ve gizlilik</Text>
                <Text style={styles.modalDescription}>
                  Profil bilgilerin hesabınla eşitlenir. Bilgilerini düzenleyebilir veya şifreni değiştirebilirsin.
                </Text>
                <LegalDraftNotice context="privacy" inlineDetails />
                <TouchableOpacity style={styles.privacyAction} onPress={() => {
                  setActiveModal(null);
                  if (user.id) navigation.navigate('EditProfile', { userId: user.id, fullName: user.fullName, email: user.email });
                  else setSettingsError('Profil bilgileri yüklenemedi.');
                }} accessibilityRole="button">
                  <Ionicons name="person-outline" size={19} color={theme.COLORS.primary} />
                  <Text style={styles.privacyActionText}>Profil bilgilerini düzenle</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.privacyAction} onPress={() => {
                  setActiveModal(null);
                  navigation.navigate('PasswordReset', { initialEmail: user.email });
                }} accessibilityRole="button">
                  <Ionicons name="key-outline" size={19} color={theme.COLORS.primary} />
                  <Text style={styles.privacyActionText}>Şifreni değiştir</Text>
                </TouchableOpacity>
                <Text style={styles.modalDescription}>Hesap silme ve kişisel verilerin tamamen silinmesi henüz desteklenmiyor.</Text>
                <TouchableOpacity style={styles.modalPrimaryButton} onPress={() => setActiveModal(null)}>
                  <Text style={styles.modalPrimaryText}>Kapat</Text>
                </TouchableOpacity>
              </>
            )}

            {activeModal === 'help' && (
              <>
                <Text style={styles.modalTitle}>Yardım ve destek</Text>
                <Text style={styles.modalDescription}>Konu ve şikayetinizi ekibimize bildirin.</Text>
                <TextInput
                  style={styles.supportInput}
                  value={complaintSubject}
                  onChangeText={setComplaintSubject}
                  placeholder="Konu"
                  placeholderTextColor={theme.COLORS.textSecondary}
                />
                <TextInput
                  style={[styles.supportInput, styles.supportTextarea]}
                  value={complaintMessage}
                  onChangeText={setComplaintMessage}
                  placeholder="Şikayet açıklaması"
                  placeholderTextColor={theme.COLORS.textSecondary}
                  multiline
                  textAlignVertical="top"
                />
                {supportError ? <Text style={styles.supportError}>{supportError}</Text> : null}
                {complaintSuccess ? <Text style={styles.supportSuccess}>{complaintSuccess}</Text> : null}
                <TouchableOpacity style={styles.modalPrimaryButton} onPress={submitComplaint}>
                  <Text style={styles.modalPrimaryText}>Şikayet gönder</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.complaintsHistoryButton}
                  onPress={() => {
                    setActiveModal('complaints');
                    void loadMyComplaints(1);
                  }}
                  accessibilityRole="button"
                >
                  <Ionicons name="receipt-outline" size={18} color={theme.COLORS.primary} />
                  <Text style={styles.complaintsHistoryText}>Şikayetlerimin durumunu gör</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.supportEmailButton} onPress={openSupportEmail}>
                  <Text style={styles.supportEmailText}>E-posta ile destek</Text>
                </TouchableOpacity>
              </>
            )}

            {activeModal === 'complaints' && (
              <>
                <View style={styles.complaintsHeader}>
                  <Text style={styles.modalTitle}>Şikayetlerim</Text>
                  <TouchableOpacity
                    style={styles.complaintsBackButton}
                    onPress={() => setActiveModal('help')}
                    accessibilityRole="button"
                    accessibilityLabel="Şikayet formuna dön"
                  >
                    <Ionicons name="add" size={18} color={theme.COLORS.primary} />
                    <Text style={styles.complaintsHistoryText}>Yeni şikayet</Text>
                  </TouchableOpacity>
                </View>
                <Text style={styles.modalDescription}>Gönderdiğin şikayetlerin inceleme durumunu buradan takip edebilirsin.</Text>
                {myComplaintsLoading ? (
                  <View style={styles.complaintsLoading}>
                    <ActivityIndicator size="small" color={theme.COLORS.primary} />
                    <Text style={styles.complaintsEmptyText}>Şikayetler yükleniyor...</Text>
                  </View>
                ) : myComplaintsError ? (
                  <View style={styles.complaintsEmpty}>
                    <Text style={styles.supportError}>{myComplaintsError}</Text>
                    <TouchableOpacity style={styles.modalPrimaryButton} onPress={() => void loadMyComplaints(myComplaintsPagination.page)}>
                      <Text style={styles.modalPrimaryText}>Tekrar dene</Text>
                    </TouchableOpacity>
                  </View>
                ) : myComplaints.length === 0 ? (
                  <View style={styles.complaintsEmpty}>
                    <Text style={styles.complaintsEmptyText}>Henüz gönderilmiş bir şikayetin yok.</Text>
                  </View>
                ) : (
                  <View style={styles.myComplaintsList}>
                    {myComplaints.map((complaint) => (
                      <View key={complaint.id} style={styles.myComplaintCard}>
                        <View style={styles.myComplaintHeader}>
                          <Text style={styles.myComplaintTitle}>{complaint.subject || 'Şikayet'}</Text>
                          <Text style={[styles.myComplaintStatus, complaint.status === 'resolved' && styles.myComplaintStatusResolved, complaint.status === 'rejected' && styles.myComplaintStatusRejected]}>
                            {complaintStatusLabel[complaint.status] || 'İşleniyor'}
                          </Text>
                        </View>
                        <Text style={styles.myComplaintDate}>{complaint.created_at}</Text>
                        {(complaint.business_name || complaint.listing_title) && (
                          <Text style={styles.myComplaintTarget}>
                            {[complaint.business_name, complaint.listing_title].filter(Boolean).join(' · ')}
                          </Text>
                        )}
                        <Text style={styles.myComplaintMessage}>{complaint.message}</Text>
                        {complaint.admin_note ? (
                          <View style={styles.adminReply}>
                            <Text style={styles.adminReplyLabel}>NightBag yanıtı</Text>
                            <Text style={styles.adminReplyText}>{complaint.admin_note}</Text>
                          </View>
                        ) : null}
                      </View>
                    ))}
                    <View style={styles.myComplaintsPagination}>
                      <TouchableOpacity
                        style={styles.complaintsPageButton}
                        onPress={() => void loadMyComplaints(myComplaintsPagination.page - 1)}
                        disabled={myComplaintsLoading || myComplaintsPagination.page <= 1}
                        accessibilityRole="button"
                        accessibilityLabel="Önceki şikayetler"
                      >
                        <Ionicons name="chevron-back" size={18} color={theme.COLORS.primary} />
                      </TouchableOpacity>
                      <Text style={styles.complaintsEmptyText}>
                        {myComplaintsPagination.page} / {myComplaintsPagination.total_pages} · {myComplaintsPagination.total} kayıt
                      </Text>
                      <TouchableOpacity
                        style={styles.complaintsPageButton}
                        onPress={() => void loadMyComplaints(myComplaintsPagination.page + 1)}
                        disabled={myComplaintsLoading || myComplaintsPagination.page >= myComplaintsPagination.total_pages}
                        accessibilityRole="button"
                        accessibilityLabel="Sonraki şikayetler"
                      >
                        <Ionicons name="chevron-forward" size={18} color={theme.COLORS.primary} />
                      </TouchableOpacity>
                    </View>
                  </View>
                )}
              </>
            )}
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.COLORS.background },
  header: { flexDirection: 'row', justifyContent: 'space-between', padding: theme.SIZES.l, paddingTop: theme.SIZES.xl },
  headerTitle: { ...theme.FONTS.h2, color: theme.COLORS.text },
  scrollContent: { paddingHorizontal: theme.SIZES.l, paddingBottom: 100 },
  approvalPending: { flexDirection: 'row', alignItems: 'flex-start', gap: theme.SIZES.s, backgroundColor: '#FFF8E6', borderWidth: 1, borderColor: '#EBCB82', borderRadius: theme.SIZES.radius, padding: theme.SIZES.m, marginBottom: theme.SIZES.m },
  approvalPendingIcon: { width: 38, height: 38, borderRadius: 19, backgroundColor: '#FBECC8', alignItems: 'center', justifyContent: 'center' },
  approvalPendingCopy: { flex: 1 },
  approvalPendingTitle: { ...theme.FONTS.body2, color: theme.COLORS.text, fontWeight: '700' },
  approvalPendingText: { ...theme.FONTS.caption, color: theme.COLORS.textSecondary, marginTop: 2, lineHeight: 18 },
  passwordWarning: { flexDirection: 'row', alignItems: 'center', gap: theme.SIZES.s, backgroundColor: '#FFF4F1', borderWidth: 1, borderColor: '#F1C8C1', borderRadius: theme.SIZES.radius, padding: theme.SIZES.m, marginBottom: theme.SIZES.m },
  passwordWarningIcon: { width: 38, height: 38, borderRadius: 19, backgroundColor: '#FDEAE7', alignItems: 'center', justifyContent: 'center' },
  passwordWarningTitle: { ...theme.FONTS.body2, color: theme.COLORS.text, fontWeight: '700' },
  passwordWarningText: { ...theme.FONTS.caption, color: theme.COLORS.textSecondary, marginTop: 2 },
  userRow: { flexDirection: 'row', alignItems: 'center', marginBottom: theme.SIZES.xl },
  avatar: { width: 64, height: 64, borderRadius: 32, backgroundColor: theme.COLORS.primary, justifyContent: 'center', alignItems: 'center' },
  avatarImage: { width: 64, height: 64, borderRadius: 32, backgroundColor: theme.COLORS.primary },
  avatarText: { ...theme.FONTS.h2, color: theme.COLORS.card },
  userInfo: { marginLeft: theme.SIZES.m },
  userName: { ...theme.FONTS.h3, color: theme.COLORS.text, marginBottom: 4 },
  userContact: { ...theme.FONTS.caption, color: theme.COLORS.textSecondary, marginBottom: 2 },
  editBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 40, marginLeft: -4 },
  editBtnText: { ...theme.FONTS.caption, color: theme.COLORS.primary, fontWeight: '600' },
  statsRow: { flexDirection: 'row', backgroundColor: theme.COLORS.card, borderRadius: theme.SIZES.radius, padding: theme.SIZES.m, marginBottom: theme.SIZES.xl, borderWidth: 1, borderColor: theme.COLORS.border },
  statBox: { flex: 1, alignItems: 'center' },
  statDivider: { width: 1, backgroundColor: theme.COLORS.border },
  statValue: { ...theme.FONTS.h3, color: theme.COLORS.text, marginBottom: 4 },
  statLabel: { ...theme.FONTS.caption, color: theme.COLORS.textSecondary, textAlign: 'center' },
  sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: theme.SIZES.m },
  sectionTitle: { ...theme.FONTS.h3, color: theme.COLORS.text, marginBottom: theme.SIZES.m },
  seeAllText: { ...theme.FONTS.caption, color: theme.COLORS.primary, fontWeight: '600' },
  menuContainer: { backgroundColor: theme.COLORS.card, borderRadius: theme.SIZES.radius, marginBottom: theme.SIZES.xl, borderWidth: 1, borderColor: theme.COLORS.border, paddingHorizontal: theme.SIZES.m },
  menuItem: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: theme.SIZES.m, borderBottomWidth: 1, borderBottomColor: theme.COLORS.border },
  menuLeft: { flexDirection: 'row', alignItems: 'center', gap: theme.SIZES.m },
  menuText: { ...theme.FONTS.body2, color: theme.COLORS.text },
  menuRight: { flexDirection: 'row', alignItems: 'center', gap: theme.SIZES.s },
  menuValue: { ...theme.FONTS.caption, color: theme.COLORS.textSecondary },
  preferenceNote: { ...theme.FONTS.caption, color: theme.COLORS.textSecondary, paddingBottom: theme.SIZES.m },
  emptyFavorites: { ...theme.FONTS.caption, color: theme.COLORS.textSecondary, textAlign: 'center', marginBottom: theme.SIZES.l },
  modalBackdrop: { flex: 1, justifyContent: 'center', padding: theme.SIZES.l, backgroundColor: 'rgba(0,0,0,0.35)' },
  modalCard: { alignSelf: 'center', width: '100%', maxWidth: 440, maxHeight: '85%', backgroundColor: theme.COLORS.card, borderRadius: theme.SIZES.cardRadius },
  modalCardContent: { padding: theme.SIZES.l },
  modalTitle: { ...theme.FONTS.h3, color: theme.COLORS.text, marginBottom: theme.SIZES.m },
  modalDescription: { ...theme.FONTS.body2, color: theme.COLORS.textSecondary, lineHeight: 21, marginBottom: theme.SIZES.m },
  privacyAction: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: theme.SIZES.s, marginBottom: theme.SIZES.s },
  privacyActionText: { ...theme.FONTS.body2, fontWeight: '600', color: theme.COLORS.primary },
  modalPrimaryButton: { alignItems: 'center', justifyContent: 'center', minHeight: 48, paddingHorizontal: theme.SIZES.m, backgroundColor: theme.COLORS.primary, borderRadius: theme.SIZES.buttonRadius, marginTop: theme.SIZES.s },
  modalPrimaryText: { ...theme.FONTS.body2, fontWeight: '600', color: theme.COLORS.card },
  radiusOptions: { flexDirection: 'row', flexWrap: 'wrap', gap: theme.SIZES.s, marginBottom: theme.SIZES.m },
  radiusOption: { paddingHorizontal: theme.SIZES.m, paddingVertical: theme.SIZES.s, borderRadius: 18, borderWidth: 1, borderColor: theme.COLORS.border },
  radiusOptionSelected: { backgroundColor: theme.COLORS.tagBackground, borderColor: theme.COLORS.primary },
  radiusOptionText: { ...theme.FONTS.body2, color: theme.COLORS.text },
  radiusOptionTextSelected: { color: theme.COLORS.primary, fontWeight: '600' },
  supportError: { ...theme.FONTS.caption, color: theme.COLORS.error, marginBottom: theme.SIZES.s },
  supportSuccess: { ...theme.FONTS.caption, color: theme.COLORS.success, marginBottom: theme.SIZES.s },
  supportInput: { minHeight: 46, borderWidth: 1, borderColor: theme.COLORS.border, borderRadius: theme.SIZES.radius, paddingHorizontal: theme.SIZES.m, marginBottom: theme.SIZES.s, color: theme.COLORS.text },
  supportTextarea: { minHeight: 110, paddingVertical: theme.SIZES.m },
  supportEmailButton: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  supportEmailText: { ...theme.FONTS.caption, color: theme.COLORS.primary, fontWeight: '600' },
  complaintsHistoryButton: { minHeight: 46, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: theme.SIZES.s },
  complaintsHistoryText: { ...theme.FONTS.caption, color: theme.COLORS.primary, fontWeight: '700' },
  complaintsHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: theme.SIZES.s },
  complaintsBackButton: { minHeight: 40, flexDirection: 'row', alignItems: 'center', gap: 2 },
  complaintsLoading: { minHeight: 120, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: theme.SIZES.s },
  complaintsEmpty: { paddingVertical: theme.SIZES.l, alignItems: 'center' },
  complaintsEmptyText: { ...theme.FONTS.caption, color: theme.COLORS.textSecondary, textAlign: 'center' },
  myComplaintsList: { gap: theme.SIZES.m },
  myComplaintCard: { padding: theme.SIZES.m, borderRadius: theme.SIZES.radius, borderWidth: 1, borderColor: theme.COLORS.border, backgroundColor: theme.COLORS.card },
  myComplaintHeader: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: theme.SIZES.s },
  myComplaintTitle: { ...theme.FONTS.body2, flex: 1, color: theme.COLORS.text, fontWeight: '700' },
  myComplaintStatus: { ...theme.FONTS.caption, overflow: 'hidden', borderRadius: 12, paddingHorizontal: 9, paddingVertical: 5, color: '#8A5B12', backgroundColor: '#FFF1CF', fontWeight: '700' },
  myComplaintStatusResolved: { color: theme.COLORS.primary, backgroundColor: '#E4F2E6' },
  myComplaintStatusRejected: { color: theme.COLORS.error, backgroundColor: '#FDEAE7' },
  myComplaintDate: { ...theme.FONTS.caption, color: theme.COLORS.textSecondary, marginTop: 6 },
  myComplaintTarget: { ...theme.FONTS.caption, color: theme.COLORS.primary, marginTop: theme.SIZES.s },
  myComplaintMessage: { ...theme.FONTS.body2, color: theme.COLORS.text, lineHeight: 20, marginTop: theme.SIZES.s },
  adminReply: { marginTop: theme.SIZES.m, padding: theme.SIZES.s, borderRadius: theme.SIZES.s, backgroundColor: theme.COLORS.tagBackground },
  adminReplyLabel: { ...theme.FONTS.caption, color: theme.COLORS.primary, fontWeight: '700' },
  adminReplyText: { ...theme.FONTS.caption, color: theme.COLORS.text, lineHeight: 18, marginTop: 2 },
  myComplaintsPagination: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: theme.SIZES.s },
  complaintsPageButton: { width: 40, height: 40, borderRadius: 10, borderWidth: 1, borderColor: theme.COLORS.border, alignItems: 'center', justifyContent: 'center' },
  settingsError: { ...theme.FONTS.caption, color: theme.COLORS.error, marginBottom: theme.SIZES.s },
  favCard: { flexDirection: 'row', alignItems: 'center', backgroundColor: theme.COLORS.card, padding: theme.SIZES.m, borderRadius: theme.SIZES.radius, marginBottom: theme.SIZES.m, borderWidth: 1, borderColor: theme.COLORS.border, gap: theme.SIZES.s },
  favImage: { width: 48, height: 48, borderRadius: 24 },
  favImagePlaceholder: { alignItems: 'center', justifyContent: 'center', backgroundColor: theme.COLORS.tagBackground },
  favInfo: { flex: 1, minWidth: 0 },
  favName: { ...theme.FONTS.body2, fontWeight: '600', color: theme.COLORS.text },
  favDesc: { ...theme.FONTS.caption, color: theme.COLORS.textSecondary },
  favNotificationRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: theme.SIZES.xs, marginTop: 2 },
  businessSwitchBtn: { flexDirection: 'row', alignItems: 'center', backgroundColor: theme.COLORS.tagBackground, padding: theme.SIZES.m, borderRadius: theme.SIZES.radius, marginTop: theme.SIZES.m, gap: theme.SIZES.s },
  businessSwitchText: { ...theme.FONTS.body2, fontWeight: '600', color: theme.COLORS.primary },
});

export default ProfileScreen;
