import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, SafeAreaView, ScrollView, TouchableOpacity, TextInput, ActivityIndicator, Alert } from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import theme from '../constants/theme';
import { BUSINESS_CATEGORIES } from '../constants/businessCategories';
import { businessService } from '../services/business.service';
import { authService } from '../services/auth.service';
import PickupCodeScannerModal from '../components/PickupCodeScannerModal';
import type { LegacyNavigation } from '../navigation/ExpoScreen';

const BusinessDashboardScreen = ({ navigation }: { navigation: LegacyNavigation }) => {
  const [data, setData] = useState<any>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [searchCode, setSearchCode] = useState('');
  const [isVerifying, setIsVerifying] = useState(false);
  const [isScannerVisible, setIsScannerVisible] = useState(false);
  const [listingTab, setListingTab] = useState<'active' | 'history'>('active');

  const fetchData = async () => {
    setIsLoading(true);
    setLoadError('');
    try {
      const response = await businessService.getDashboardData();
      setData(response.data);
    } catch (error) {
      console.error('Dashboard hatası:', error);
      setLoadError('İşletme paneli verileri yüklenemedi. İnternet bağlantınızı kontrol edip tekrar deneyin.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    const unsubscribe = navigation.addListener('focus', fetchData);
    return unsubscribe;
  }, [navigation]);

  const handleVerifyCode = async (submittedCode = searchCode) => {
    const code = submittedCode.trim().toUpperCase();
    if (!code) {
      Alert.alert('Uyarı', 'Lütfen müşterinin teslim alma kodunu girin (örn: NB-482615).');
      return;
    }

    setIsVerifying(true);
    try {
      const result = await businessService.completePickup(code);
      Alert.alert('Başarılı', `${result.title || 'Çanta'} başarıyla teslim edildi!`);
      setSearchCode('');
      // İstatistikleri güncelle
      await fetchData();
    } catch (error: any) {
      const errMsg = error.response?.data?.error || error.message || 'Kod doğrulanamadı veya bu sipariş zaten teslim edilmiş.';
      Alert.alert('Teslimat Hatası', errMsg);
    } finally {
      setIsVerifying(false);
    }
  };

  const openPublishBag = async () => {
    if (!data?.businessId) {
      Alert.alert('İşletme bilgisi bulunamadı', 'Çanta yayınlamak için işletme bilgisi yeniden yüklenmeli.');
      return;
    }
    try {
      const user = await authService.getCurrentUser();
      if (user?.role === 'business_owner' && user.business_approval_status === 'pending') {
        Alert.alert(
          'Onay bekleniyor',
          'İşletmeniz henüz onaylanmadı. Admin onayından sonra çanta yayınlayabilirsiniz.'
        );
        return;
      }
      if (user?.role === 'business_owner' && user.business_approval_status === 'rejected') {
        Alert.alert(
          'Başvuru reddedildi',
          'İşletme kaydınız reddedildi. Çanta yayınlamak için kaydı yeniden inceletin.'
        );
        return;
      }
    } catch (error) {
      console.error('Satıcı onay durumu kontrol edilemedi:', error);
    }
    navigation.navigate('PublishBag', { businessId: data.businessId });
  };

  const listings = Array.isArray(data?.listings) ? data.listings : [];
  const activeListings = listings.filter((listing: any) => listing.isActive);
  const historyListings = listings.filter((listing: any) => !listing.isActive);
  const visibleListings = listingTab === 'active' ? activeListings : historyListings;

  if (isLoading || !data) {
    return (
      <SafeAreaView style={[styles.container, { justifyContent: 'center', alignItems: 'center' }]}>
        {isLoading
          ? <ActivityIndicator size="large" color={theme.COLORS.primary} />
          : (
            <View style={styles.loadErrorContainer}>
              <Text style={styles.loadErrorText}>{loadError || 'İşletme paneli verileri bulunamadı.'}</Text>
              <TouchableOpacity style={styles.retryButton} onPress={fetchData}>
                <Text style={styles.retryButtonText}>Tekrar dene</Text>
              </TouchableOpacity>
            </View>
          )}
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      {/* Üst Bar: Logo ve Müşteri Paneline Geçiş Butonu */}
      <View style={styles.header}>
        <View style={styles.logoRow}>
          <MaterialCommunityIcons name="shopping" size={24} color={theme.COLORS.primary} />
          <Text style={styles.logoText}>NightBag <Text style={styles.businessTag}>İşletme</Text></Text>
        </View>
        <TouchableOpacity 
          style={styles.switchModeBtn}
          onPress={() => navigation.navigate('MainFlow')}
        >
          <Ionicons name="person-outline" size={16} color={theme.COLORS.primary} />
          <Text style={styles.switchModeText}>Müşteri Paneli</Text>
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        <Text style={styles.welcomeText}>{data.businessName}</Text>
        <Text style={styles.dateText}>{data.dateString}</Text>

        <TouchableOpacity
          style={styles.profileLink}
          onPress={() => navigation.navigate('BusinessProfile', {
            businessId: data.businessId,
            businessName: data.businessName,
          })}
          accessibilityRole="button"
        >
          <Ionicons name="storefront-outline" size={20} color={theme.COLORS.primary} />
          <View style={styles.profileLinkInfo}>
            <Text style={styles.profileLinkTitle}>İşletme profili</Text>
            <Text style={styles.profileLinkDescription}>Bilgilerini ve fotoğrafını düzenle</Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={theme.COLORS.textSecondary} />
        </TouchableOpacity>

        <View style={styles.statsRow}>
          <View style={styles.statBox}>
            <Text style={styles.statNumber}>{data.stats.published}</Text>
            <Text style={styles.statLabel}>Yayınlanan</Text>
          </View>
          <View style={styles.statBox}>
            <Text style={styles.statNumber}>{data.stats.sold}</Text>
            <Text style={styles.statLabel}>Satılan</Text>
          </View>
          <View style={styles.statBox}>
            <Text style={styles.statNumberGreen}>{data.stats.remaining}</Text>
            <Text style={styles.statLabel}>Kalan çanta</Text>
          </View>
        </View>

        <View style={styles.sectionHeader}>
          <View style={styles.listingHeading}>
            <Text style={styles.sectionTitle}>Çanta ilanları</Text>
            <Text style={styles.listingDescription}>Her ilan ayrı listelenir; geçmiş yayınlarını da buradan görebilirsin.</Text>
          </View>
          <TouchableOpacity style={styles.addBtn} onPress={openPublishBag}>
            <Ionicons name="add" size={16} color={theme.COLORS.primary} />
            <Text style={styles.addBtnText}>Yeni çanta</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.listingTabs}>
          <TouchableOpacity
            style={[styles.listingTab, listingTab === 'active' && styles.listingTabActive]}
            onPress={() => setListingTab('active')}
            accessibilityRole="button"
            accessibilityState={{ selected: listingTab === 'active' }}
          >
            <Text style={[styles.listingTabText, listingTab === 'active' && styles.listingTabTextActive]}>
              Yayında ({activeListings.length})
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.listingTab, listingTab === 'history' && styles.listingTabActive]}
            onPress={() => setListingTab('history')}
            accessibilityRole="button"
            accessibilityState={{ selected: listingTab === 'history' }}
          >
            <Text style={[styles.listingTabText, listingTab === 'history' && styles.listingTabTextActive]}>
              Geçmiş ({historyListings.length})
            </Text>
          </TouchableOpacity>
        </View>

        {visibleListings.length > 0 ? (
          <View style={styles.listingList}>
            {visibleListings.map((listing: any) => {
              const statusLabel = listing.isActive
                ? 'Yayında'
                : listing.status === 'sold_out'
                  ? 'Tükendi'
                  : listing.status === 'closed'
                    ? 'Kapatıldı'
                    : 'Süresi doldu';
              return (
                <View key={listing.id} style={styles.listingCard}>
                  <View style={styles.listingTopRow}>
                    <Text style={styles.listingTitle}>{listing.title}</Text>
                    <Text style={[styles.listingStatus, !listing.isActive && styles.listingStatusPast]}>
                      {statusLabel}
                    </Text>
                  </View>
                  <Text style={styles.listingMeta}>
                    {BUSINESS_CATEGORIES.find((category) => category.bagCategory === listing.category)?.label
                      || (listing.category === 'yemek' ? 'Yemek' : listing.category)} · {listing.pickupDate} · {listing.pickupStart}-{listing.pickupEnd}
                  </Text>
                  <View style={styles.listingBottomRow}>
                    <Text style={styles.listingQuantity}>
                      Kalan {listing.quantityRemaining} / {listing.quantityTotal}
                    </Text>
                    <Text style={styles.listingPrice}>{Number(listing.price).toLocaleString('tr-TR')} ₺</Text>
                  </View>
                  {!!listing.allergenNote && (
                    <View style={styles.listingAllergen}>
                      <Ionicons name="warning-outline" size={15} color={theme.COLORS.textSecondary} />
                      <Text style={styles.listingAllergenText}>Alerjen: {listing.allergenNote}</Text>
                    </View>
                  )}
                </View>
              );
            })}
          </View>
        ) : (
          <View style={styles.listingsEmpty}>
            <Ionicons name={listingTab === 'active' ? 'bag-outline' : 'time-outline'} size={26} color={theme.COLORS.textSecondary} />
            <Text style={styles.listingsEmptyText}>
              {listingTab === 'active' ? 'Şu anda yayında çantanız yok.' : 'Henüz geçmiş çanta ilanınız yok.'}
            </Text>
            {listingTab === 'active' && (
              <TouchableOpacity style={styles.emptyListingsAction} onPress={openPublishBag}>
                <Text style={styles.emptyListingsActionText}>Yeni çanta yayınla</Text>
              </TouchableOpacity>
            )}
          </View>
        )}

        <Text style={[styles.sectionTitle, { marginTop: theme.SIZES.xl }]}>Teslim yönetimi</Text>
        
        {/* Teslimat Kodu Doğrulama */}
        <View style={styles.searchRow}>
          <TextInput 
            style={styles.searchInput}
            placeholder="Teslimat kodunu gir (örn: NB-482615)"
            placeholderTextColor={theme.COLORS.textSecondary}
            value={searchCode}
            onChangeText={setSearchCode}
            autoCapitalize="characters"
          />
          <TouchableOpacity 
            style={[styles.searchBtn, isVerifying && { opacity: 0.6 }]} 
            onPress={() => handleVerifyCode()}
            disabled={isVerifying}
          >
            {isVerifying ? (
              <ActivityIndicator size="small" color={theme.COLORS.card} />
            ) : (
              <Text style={styles.searchBtnText}>Teslim Et</Text>
            )}
          </TouchableOpacity>
        </View>
        <TouchableOpacity
          style={styles.scanButton}
          onPress={() => setIsScannerVisible(true)}
          disabled={isVerifying}
          accessibilityRole="button"
        >
          <Ionicons name="qr-code-outline" size={18} color={theme.COLORS.primary} />
          <Text style={styles.scanButtonText}>QR kodu okut</Text>
        </TouchableOpacity>

        {/* Sipariş Listesi */}
        <View style={styles.orderList}>
          {data.orders && data.orders.length > 0 ? (
            data.orders
              .filter((o: any) => searchCode.trim() === '' || o.code.toLowerCase().includes(searchCode.toLowerCase()))
              .map((order: any) => (
                <View key={order.id} style={styles.orderItem}>
                  <View>
                    <Text style={styles.orderName}>{order.name} • {order.quantity} çanta</Text>
                    <Text style={styles.orderCode}>
                      {order.code} • {order.status === 'delivered' ? 'Teslim edildi' : 'Teslim bekliyor'}
                    </Text>
                  </View>
                  {order.status === 'delivered' ? (
                    <View style={styles.statusBoxDone}>
                      <Ionicons name="checkmark-done" size={16} color={theme.COLORS.textSecondary} />
                      <Text style={styles.statusDoneText}>Teslim edildi</Text>
                    </View>
                  ) : (
                    <TouchableOpacity 
                      style={styles.actionBtn} 
                      onPress={async () => {
                        await handleVerifyCode(order.code);
                      }}
                    >
                      <Ionicons name="checkmark" size={16} color={theme.COLORS.card} />
                      <Text style={styles.actionBtnText}>Teslim et</Text>
                    </TouchableOpacity>
                  )}
                </View>
              ))
          ) : (
            <View style={styles.emptyOrdersBox}>
              <Ionicons name="qr-code-outline" size={28} color={theme.COLORS.primary} />
              <Text style={styles.emptyOrdersTitle}>Hızlı Teslimat Doğrulama</Text>
              <Text style={styles.emptyOrdersDesc}>
                Müşteri geldiğinde uygulamasında görünen 8 haneli kodu (örn: NB-482615) yukarıdaki kutuya girip Teslim Et butonuna basarak teslimatı onaylayabilirsiniz.
              </Text>
            </View>
          )}
        </View>

      </ScrollView>
      <PickupCodeScannerModal
        visible={isScannerVisible}
        onClose={() => setIsScannerVisible(false)}
        onCodeScanned={(code) => {
          setIsScannerVisible(false);
          void handleVerifyCode(code);
        }}
      />
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.COLORS.background },
  loadErrorContainer: { alignItems: 'center', padding: theme.SIZES.l },
  loadErrorText: { ...theme.FONTS.body2, color: theme.COLORS.textSecondary, textAlign: 'center', marginBottom: theme.SIZES.m },
  retryButton: { backgroundColor: theme.COLORS.primary, paddingHorizontal: theme.SIZES.l, paddingVertical: theme.SIZES.s, borderRadius: theme.SIZES.buttonRadius },
  retryButtonText: { ...theme.FONTS.body2, color: theme.COLORS.card, fontWeight: '600' },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: theme.SIZES.l, paddingTop: theme.SIZES.xl },
  logoRow: { flexDirection: 'row', alignItems: 'center', gap: theme.SIZES.xs },
  logoText: { ...theme.FONTS.h3, color: theme.COLORS.primary },
  businessTag: { fontSize: 12, backgroundColor: theme.COLORS.tagBackground, paddingHorizontal: 6, paddingVertical: 2, borderRadius: 8, overflow: 'hidden' },
  switchModeBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: theme.COLORS.tagBackground, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 16, borderWidth: 1, borderColor: theme.COLORS.border },
  switchModeText: { ...theme.FONTS.caption, color: theme.COLORS.primary, fontWeight: '600' },
  scrollContent: { paddingHorizontal: theme.SIZES.l, paddingBottom: 100 },
  welcomeText: { ...theme.FONTS.h1, color: theme.COLORS.text },
  dateText: { ...theme.FONTS.caption, color: theme.COLORS.textSecondary, marginBottom: theme.SIZES.l },
  profileLink: { flexDirection: 'row', alignItems: 'center', gap: theme.SIZES.m, padding: theme.SIZES.m, marginBottom: theme.SIZES.xl, backgroundColor: theme.COLORS.card, borderRadius: theme.SIZES.radius, borderWidth: 1, borderColor: theme.COLORS.border, minHeight: 64 },
  profileLinkInfo: { flex: 1 },
  profileLinkTitle: { ...theme.FONTS.body2, fontWeight: '600', color: theme.COLORS.text, marginBottom: 2 },
  profileLinkDescription: { ...theme.FONTS.caption, color: theme.COLORS.textSecondary },
  statsRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: theme.SIZES.xl },
  statBox: { backgroundColor: theme.COLORS.card, padding: theme.SIZES.m, borderRadius: theme.SIZES.radius, flex: 1, marginHorizontal: 4, alignItems: 'center', borderWidth: 1, borderColor: theme.COLORS.border },
  statNumber: { ...theme.FONTS.h2, color: theme.COLORS.text, marginBottom: 4 },
  statNumberGreen: { ...theme.FONTS.h2, color: theme.COLORS.primary, marginBottom: 4 },
  statLabel: { ...theme.FONTS.caption, color: theme.COLORS.textSecondary, textAlign: 'center' },
  sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: theme.SIZES.m },
  sectionTitle: { ...theme.FONTS.h3, color: theme.COLORS.text },
  listingHeading: { flex: 1, marginRight: theme.SIZES.s },
  listingDescription: { ...theme.FONTS.caption, color: theme.COLORS.textSecondary, marginTop: 3, lineHeight: 17 },
  addBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: theme.COLORS.card, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 16, borderWidth: 1, borderColor: theme.COLORS.border },
  addBtnText: { ...theme.FONTS.caption, color: theme.COLORS.primary, fontWeight: '600' },
  listingTabs: { flexDirection: 'row', gap: theme.SIZES.s, marginBottom: theme.SIZES.s },
  listingTab: { minHeight: 40, justifyContent: 'center', paddingHorizontal: theme.SIZES.m, borderRadius: 20, backgroundColor: theme.COLORS.card, borderWidth: 1, borderColor: theme.COLORS.border },
  listingTabActive: { backgroundColor: theme.COLORS.tagBackground, borderColor: theme.COLORS.primary },
  listingTabText: { ...theme.FONTS.caption, color: theme.COLORS.textSecondary, fontWeight: '600' },
  listingTabTextActive: { color: theme.COLORS.primary },
  listingList: { gap: theme.SIZES.s },
  listingCard: { padding: theme.SIZES.m, borderRadius: theme.SIZES.radius, backgroundColor: theme.COLORS.card, borderWidth: 1, borderColor: theme.COLORS.border },
  listingTopRow: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: theme.SIZES.s },
  listingTitle: { flex: 1, ...theme.FONTS.body2, fontWeight: '700', color: theme.COLORS.text },
  listingStatus: { overflow: 'hidden', paddingHorizontal: 9, paddingVertical: 4, borderRadius: 12, backgroundColor: theme.COLORS.tagBackground, color: theme.COLORS.primary, fontSize: 10, fontWeight: '700' },
  listingStatusPast: { backgroundColor: '#F1F1ED', color: theme.COLORS.textSecondary },
  listingMeta: { ...theme.FONTS.caption, color: theme.COLORS.textSecondary, marginTop: 6 },
  listingBottomRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: theme.SIZES.s },
  listingQuantity: { ...theme.FONTS.caption, color: theme.COLORS.textSecondary },
  listingPrice: { ...theme.FONTS.body2, color: theme.COLORS.primary, fontWeight: '700' },
  listingAllergen: { flexDirection: 'row', alignItems: 'flex-start', gap: 5, marginTop: theme.SIZES.s },
  listingAllergenText: { flex: 1, ...theme.FONTS.caption, color: theme.COLORS.textSecondary, lineHeight: 17 },
  listingsEmpty: { alignItems: 'center', gap: theme.SIZES.s, padding: theme.SIZES.l, borderRadius: theme.SIZES.radius, backgroundColor: theme.COLORS.card, borderWidth: 1, borderColor: theme.COLORS.border },
  listingsEmptyText: { ...theme.FONTS.body2, color: theme.COLORS.textSecondary, textAlign: 'center' },
  emptyListingsAction: { paddingHorizontal: theme.SIZES.m, paddingVertical: theme.SIZES.s, borderRadius: 18, backgroundColor: theme.COLORS.tagBackground },
  emptyListingsActionText: { ...theme.FONTS.caption, color: theme.COLORS.primary, fontWeight: '700' },
  searchRow: { flexDirection: 'row', gap: theme.SIZES.s, marginBottom: theme.SIZES.l },
  searchInput: { flex: 1, backgroundColor: theme.COLORS.card, borderRadius: theme.SIZES.radius, paddingHorizontal: theme.SIZES.m, height: 48, borderWidth: 1, borderColor: theme.COLORS.border, ...theme.FONTS.body2 },
  searchBtn: { backgroundColor: theme.COLORS.primary, justifyContent: 'center', alignItems: 'center', paddingHorizontal: theme.SIZES.l, borderRadius: theme.SIZES.radius, minWidth: 90 },
  searchBtnText: { ...theme.FONTS.body2, fontWeight: '600', color: theme.COLORS.card },
  scanButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: theme.SIZES.s, minHeight: 44, marginTop: -theme.SIZES.s, marginBottom: theme.SIZES.l, borderWidth: 1, borderColor: theme.COLORS.border, borderRadius: theme.SIZES.radius, backgroundColor: theme.COLORS.card },
  scanButtonText: { ...theme.FONTS.body2, fontWeight: '600', color: theme.COLORS.primary },
  orderList: { backgroundColor: theme.COLORS.card, borderRadius: theme.SIZES.radius, borderWidth: 1, borderColor: theme.COLORS.border, padding: theme.SIZES.m },
  orderItem: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: theme.SIZES.m, borderBottomWidth: 1, borderBottomColor: theme.COLORS.background },
  orderName: { ...theme.FONTS.body2, fontWeight: '600', color: theme.COLORS.text, marginBottom: 4 },
  orderCode: { ...theme.FONTS.caption, color: theme.COLORS.textSecondary },
  actionBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: theme.COLORS.primary, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 16 },
  actionBtnText: { ...theme.FONTS.caption, color: theme.COLORS.card, fontWeight: '600' },
  statusBoxDone: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 12, paddingVertical: 8 },
  statusDoneText: { ...theme.FONTS.caption, color: theme.COLORS.textSecondary },
  emptyOrdersBox: { padding: theme.SIZES.m, alignItems: 'center', gap: 6 },
  emptyOrdersTitle: { ...theme.FONTS.body2, fontWeight: '600', color: theme.COLORS.text },
  emptyOrdersDesc: { ...theme.FONTS.caption, color: theme.COLORS.textSecondary, textAlign: 'center', lineHeight: 18 },
});

export default BusinessDashboardScreen;
