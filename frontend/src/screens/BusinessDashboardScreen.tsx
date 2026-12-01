import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, SafeAreaView, ScrollView, TouchableOpacity, Image, TextInput, ActivityIndicator, Alert } from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import theme from '../constants/theme';
import { businessService } from '../services/business.service';
import { authService } from '../services/auth.service';
import PickupCodeScannerModal from '../components/PickupCodeScannerModal';

const BusinessDashboardScreen = ({ navigation }: any) => {
  const [data, setData] = useState<any>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [searchCode, setSearchCode] = useState('');
  const [isVerifying, setIsVerifying] = useState(false);
  const [isScannerVisible, setIsScannerVisible] = useState(false);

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
          <Text style={styles.sectionTitle}>Bugünün çantası</Text>
          <TouchableOpacity style={styles.addBtn} onPress={openPublishBag}>
            <Ionicons name="add" size={16} color={theme.COLORS.primary} />
            <Text style={styles.addBtnText}>Yeni çanta</Text>
          </TouchableOpacity>
        </View>

        {/* Bugünün Çantası (Null-Safe) */}
        {data.todaysBag ? (
          <>
            <View style={styles.bagCard}>
              {data.todaysBag.imageUrl
                ? <Image source={{ uri: data.todaysBag.imageUrl }} style={styles.bagImage} />
                : <View style={[styles.bagImage, styles.bagImagePlaceholder]}><Ionicons name="bag-outline" size={24} color={theme.COLORS.primary} /></View>}
              <View style={styles.bagInfo}>
                <Text style={styles.bagTitle}>{data.todaysBag.title}</Text>
                {data.todaysBag.price != null
                  ? <Text style={styles.bagPrice}>
                      {data.todaysBag.price} ₺{' '}
                      {data.todaysBag.originalPrice != null
                        ? <Text style={styles.originalPrice}>{data.todaysBag.originalPrice} ₺</Text>
                        : null}
                    </Text>
                  : null}
                {data.todaysBag.time ? <Text style={styles.bagTime}>Teslim: {data.todaysBag.time}</Text> : null}
              </View>
              <View style={styles.bagAction}>
                <Ionicons name="chevron-forward" size={20} color={theme.COLORS.textSecondary} />
              </View>
            </View>
            <Text style={styles.bagHelper}>
              Satılan çanta: {data.stats.sold} / {data.stats.published} • Kalan: {data.stats.remaining}.
            </Text>
          </>
        ) : (
          <View style={styles.emptyBagCard}>
            <Ionicons name="bag-add-outline" size={32} color={theme.COLORS.textSecondary} />
            <Text style={styles.emptyBagTitle}>Bugün için aktif çanta ilanı yok</Text>
            <Text style={styles.emptyBagDesc}>
              Kalan ürünlerini değerlendirmek ve israfı önlemek için hemen yeni bir sürpriz çanta yayınlayabilirsin.
            </Text>
            <TouchableOpacity style={styles.emptyBagBtn} onPress={openPublishBag}>
              <Ionicons name="add" size={18} color={theme.COLORS.card} />
              <Text style={styles.emptyBagBtnText}>Çanta Yayınla</Text>
            </TouchableOpacity>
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

        {/* Müşteri Moduna Geçiş Kartı */}
        <TouchableOpacity 
          style={styles.customerSwitchBtn} 
          onPress={() => navigation.navigate('MainFlow')}
        >
          <Ionicons name="person-circle-outline" size={24} color={theme.COLORS.primary} />
          <View style={{ flex: 1 }}>
            <Text style={styles.customerSwitchTitle}>Müşteri Paneline Geç</Text>
            <Text style={styles.customerSwitchDesc}>Sürpriz çantaları keşfet ve sipariş ver</Text>
          </View>
          <Ionicons name="arrow-forward" size={18} color={theme.COLORS.primary} />
        </TouchableOpacity>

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
  addBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: theme.COLORS.card, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 16, borderWidth: 1, borderColor: theme.COLORS.border },
  addBtnText: { ...theme.FONTS.caption, color: theme.COLORS.primary, fontWeight: '600' },
  bagCard: { flexDirection: 'row', backgroundColor: theme.COLORS.card, padding: theme.SIZES.m, borderRadius: theme.SIZES.radius, borderWidth: 1, borderColor: theme.COLORS.primary, alignItems: 'center' },
  bagImage: { width: 60, height: 60, borderRadius: theme.SIZES.radius },
  bagImagePlaceholder: { alignItems: 'center', justifyContent: 'center', backgroundColor: theme.COLORS.tagBackground },
  bagInfo: { flex: 1, marginLeft: theme.SIZES.m },
  bagTitle: { ...theme.FONTS.body2, fontWeight: '600', color: theme.COLORS.text, marginBottom: 4 },
  bagPrice: { ...theme.FONTS.body2, fontWeight: '700', color: theme.COLORS.primary, marginBottom: 2 },
  originalPrice: { ...theme.FONTS.caption, color: theme.COLORS.textSecondary, textDecorationLine: 'line-through', fontWeight: '400' },
  bagTime: { ...theme.FONTS.caption, color: theme.COLORS.textSecondary },
  bagAction: { padding: theme.SIZES.s },
  bagHelper: { ...theme.FONTS.caption, color: theme.COLORS.textSecondary, marginTop: theme.SIZES.s, textAlign: 'center' },
  emptyBagCard: { backgroundColor: theme.COLORS.card, padding: theme.SIZES.l, borderRadius: theme.SIZES.radius, borderWidth: 1, borderColor: theme.COLORS.border, alignItems: 'center', gap: 8 },
  emptyBagTitle: { ...theme.FONTS.body2, fontWeight: '600', color: theme.COLORS.text },
  emptyBagDesc: { ...theme.FONTS.caption, color: theme.COLORS.textSecondary, textAlign: 'center', lineHeight: 18, marginBottom: 6 },
  emptyBagBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: theme.COLORS.primary, paddingHorizontal: 16, paddingVertical: 10, borderRadius: 20 },
  emptyBagBtnText: { ...theme.FONTS.body2, color: theme.COLORS.card, fontWeight: '600' },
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
  customerSwitchBtn: { flexDirection: 'row', alignItems: 'center', backgroundColor: theme.COLORS.card, padding: theme.SIZES.m, borderRadius: theme.SIZES.radius, borderWidth: 1, borderColor: theme.COLORS.border, marginTop: theme.SIZES.xl, gap: theme.SIZES.m },
  customerSwitchTitle: { ...theme.FONTS.body2, fontWeight: '600', color: theme.COLORS.text, marginBottom: 2 },
  customerSwitchDesc: { ...theme.FONTS.caption, color: theme.COLORS.textSecondary },
});

export default BusinessDashboardScreen;
