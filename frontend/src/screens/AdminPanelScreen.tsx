import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  Platform,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import theme from '../constants/theme';
import { adminService } from '../services/admin.service';
import { authService } from '../services/auth.service';

type Tab = 'overview' | 'businesses' | 'users' | 'complaints';

const AdminPanelScreen = ({ navigation }: any) => {
  const { width } = useWindowDimensions();
  const [tab, setTab] = useState<Tab>('overview');
  const [loading, setLoading] = useState(true);
  const [dashboard, setDashboard] = useState<any>(null);
  const [businesses, setBusinesses] = useState<any[]>([]);
  const [users, setUsers] = useState<any[]>([]);
  const [complaints, setComplaints] = useState<any[]>([]);
  const [query, setQuery] = useState('');
  const [selectedBusiness, setSelectedBusiness] = useState<any>(null);
  const [editBusiness, setEditBusiness] = useState(false);
  const [businessDraft, setBusinessDraft] = useState<any>(null);

  const load = async () => {
    setLoading(true);
    try {
      const [dash, biz, usr, cmp] = await Promise.all([
        adminService.getDashboard(),
        adminService.getBusinesses(),
        adminService.getUsers(),
        adminService.getComplaints(),
      ]);
      setDashboard(dash.data);
      setBusinesses(biz.data);
      setUsers(usr.data);
      setComplaints(cmp.data);
    } catch {
      Alert.alert('Hata', 'Admin panel verileri yüklenemedi.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      void load();
    }, 0);
    return () => clearTimeout(timer);
  }, []);

  const logout = async () => {
    await authService.logout();
    navigation.replace('Welcome');
  };

  const setApproval = async (business: any, status: 'approved' | 'rejected') => {
    const reason = status === 'rejected' ? 'Bilgiler eksik veya doğrulanamadı.' : '';
    try {
      await adminService.setBusinessApproval(business.id, status, reason);
      await load();
      setSelectedBusiness(null);
    } catch {
      Alert.alert('Hata', 'Firma durumu güncellenemedi.');
    }
  };

  const toggleBan = async (user: any) => {
    try {
      await adminService.setUserBan(user.id, !user.is_banned);
      await load();
    } catch {
      Alert.alert('Hata', 'Kullanıcı durumu güncellenemedi.');
    }
  };

  const forcePassword = async (user: any) => {
    try {
      await adminService.requirePasswordChange(user.id);
      await load();
      Alert.alert('Gönderildi', `${user.full_name} için zorunlu şifre değişikliği bildirimi oluşturuldu.`);
    } catch {
      Alert.alert('Hata', 'Bildirim oluşturulamadı.');
    }
  };

  const saveBusiness = async () => {
    if (!selectedBusiness || !businessDraft) return;
    try {
      await adminService.updateBusiness(selectedBusiness.id, businessDraft);
      setEditBusiness(false);
      setSelectedBusiness(null);
      await load();
      Alert.alert('Kaydedildi', 'Firma bilgileri güncellendi.');
    } catch {
      Alert.alert('Hata', 'Firma bilgileri kaydedilemedi.');
    }
  };

  const filteredBusinesses = businesses.filter((item) =>
    `${item.name} ${item.owner_name} ${item.owner_email}`.toLowerCase().includes(query.toLowerCase())
  );
  const filteredUsers = users.filter((item) =>
    `${item.full_name} ${item.email}`.toLowerCase().includes(query.toLowerCase())
  );

  const tabItems: { key: Tab; label: string; icon: keyof typeof Ionicons.glyphMap }[] = [
    { key: 'overview', label: 'Genel', icon: 'grid-outline' },
    { key: 'businesses', label: 'Firmalar', icon: 'storefront-outline' },
    { key: 'users', label: 'Kullanıcılar', icon: 'people-outline' },
    { key: 'complaints', label: 'Şikayetler', icon: 'chatbubbles-outline' },
  ];

  const railWidth = width >= 900 ? 220 : 72;

  return (
    <SafeAreaView style={styles.safe}>
      <View style={[styles.shell, { maxWidth: 1180, alignSelf: 'center', width: '100%' }]}>
        <View style={[styles.rail, { width: railWidth }]}>
          <View style={styles.brand}>
            <View style={styles.brandMark}><Ionicons name="leaf-outline" size={20} color="#fff" /></View>
            {width >= 900 && <Text style={styles.brandText}>NightBag</Text>}
          </View>
          <View style={styles.tabs}>
            {tabItems.map((item) => (
              <TouchableOpacity
                key={item.key}
                style={[styles.railTab, tab === item.key && styles.railTabActive]}
                onPress={() => setTab(item.key)}
                accessibilityRole="button"
                accessibilityLabel={item.label}
              >
                <Ionicons name={item.icon} size={22} color={tab === item.key ? theme.COLORS.primary : theme.COLORS.textSecondary} />
                {width >= 900 && <Text style={[styles.railLabel, tab === item.key && styles.railLabelActive]}>{item.label}</Text>}
              </TouchableOpacity>
            ))}
          </View>
          <TouchableOpacity style={styles.logout} onPress={logout} accessibilityLabel="Çıkış yap">
            <Ionicons name="log-out-outline" size={21} color={theme.COLORS.error} />
            {width >= 900 && <Text style={styles.logoutText}>Çıkış</Text>}
          </TouchableOpacity>
        </View>

        <View style={styles.content}>
          <View style={styles.header}>
            <View>
              <Text style={styles.eyebrow}>YÖNETİM PANELİ</Text>
              <Text style={styles.title}>
                {tabItems.find((item) => item.key === tab)?.label}
              </Text>
            </View>
            {tab !== 'overview' && (
              <TextInput
                style={styles.search}
                value={query}
                onChangeText={setQuery}
                placeholder="Ara..."
                placeholderTextColor={theme.COLORS.textSecondary}
              />
            )}
          </View>

          {loading ? (
            <View style={styles.loader}><ActivityIndicator size="large" color={theme.COLORS.primary} /></View>
          ) : (
            <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
              {tab === 'overview' && dashboard && (
                <>
                  <View style={styles.metricGrid}>
                    {[
                      ['users_total', 'Toplam kullanıcı', dashboard.users_total],
                      ['businesses_total', 'Firma sayısı', dashboard.businesses_total],
                      ['pending_businesses', 'Bekleyen onay', dashboard.pending_businesses],
                      ['open_complaints', 'Açık şikayet', dashboard.open_complaints],
                      ['bags_sold_month', 'Bu ay satılan', dashboard.bags_sold_month],
                      ['revenue_month', 'Aylık gelir', `${Number(dashboard.revenue_month).toLocaleString('tr-TR')} ₺`],
                    ].map(([key, label, value]) => (
                      <View key={String(key)} style={styles.metricCard}>
                        <Text style={styles.metricValue}>{value}</Text>
                        <Text style={styles.metricLabel}>{label}</Text>
                      </View>
                    ))}
                  </View>

                  <View style={styles.sectionCard}>
                    <Text style={styles.sectionTitle}>Bekleyen firma kayıtları</Text>
                    {businesses.filter((item) => item.approval_status === 'pending').length === 0 ? (
                      <Text style={styles.emptyText}>Bekleyen başvuru bulunmuyor.</Text>
                    ) : businesses.filter((item) => item.approval_status === 'pending').map((item) => (
                      <TouchableOpacity key={item.id} style={styles.row} onPress={() => setSelectedBusiness(item)}>
                        <View style={styles.rowIcon}><Ionicons name="storefront-outline" size={20} color={theme.COLORS.primary} /></View>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.rowTitle}>{item.name}</Text>
                          <Text style={styles.rowMeta}>{item.owner_name} • {item.owner_email}</Text>
                        </View>
                        <Ionicons name="chevron-forward" size={18} color={theme.COLORS.textSecondary} />
                      </TouchableOpacity>
                    ))}
                  </View>
                </>
              )}

              {tab === 'businesses' && (
                <View style={styles.sectionCard}>
                  {filteredBusinesses.map((item) => (
                    <TouchableOpacity key={item.id} style={styles.row} onPress={() => { setSelectedBusiness(item); setBusinessDraft({ name:item.name,category:item.category,description:'',address:item.address,district:item.district,lat:item.lat,lon:item.lon,phone:item.phone }); }}>
                      <View style={styles.rowIcon}><Ionicons name="storefront-outline" size={20} color={theme.COLORS.primary} /></View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.rowTitle}>{item.name}</Text>
                        <Text style={styles.rowMeta}>{item.owner_name} • {item.address}</Text>
                        <View style={styles.inlineStats}>
                          <Text style={styles.inlineStat}>{item.bags_sold} satış</Text>
                          <Text style={styles.inlineStat}>{Number(item.revenue).toLocaleString('tr-TR')} ₺</Text>
                          <Text style={styles.inlineStat}>{item.customers} müşteri</Text>
                        </View>
                      </View>
                      <Text style={[styles.statusPill, item.approval_status === 'pending' && styles.statusPending, item.approval_status === 'rejected' && styles.statusRejected]}>
                        {item.approval_status === 'approved' ? 'Aktif' : item.approval_status === 'pending' ? 'Bekliyor' : 'Reddedildi'}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              )}

              {tab === 'users' && (
                <View style={styles.sectionCard}>
                  {filteredUsers.map((item) => (
                    <View key={item.id} style={styles.row}>
                      <View style={styles.avatar}><Text style={styles.avatarText}>{item.full_name?.substring(0, 2).toUpperCase()}</Text></View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.rowTitle}>{item.full_name}</Text>
                        <Text style={styles.rowMeta}>{item.email} • {item.role === 'business_owner' ? 'Firma' : item.role === 'admin' ? 'Admin' : 'Müşteri'}</Text>
                      </View>
                      <View style={styles.actionRow}>
                        <TouchableOpacity style={styles.smallButton} onPress={() => forcePassword(item)}>
                          <Ionicons name="key-outline" size={16} color={theme.COLORS.primary} />
                        </TouchableOpacity>
                        <TouchableOpacity style={[styles.smallButton, item.is_banned && styles.dangerButton]} onPress={() => toggleBan(item)}>
                          <Ionicons name={item.is_banned ? 'lock-open-outline' : 'ban-outline'} size={16} color={item.is_banned ? theme.COLORS.success : theme.COLORS.error} />
                        </TouchableOpacity>
                      </View>
                    </View>
                  ))}
                </View>
              )}

              {tab === 'complaints' && (
                <View style={styles.sectionCard}>
                  {complaints.length === 0 ? <Text style={styles.emptyText}>Şikayet bulunmuyor.</Text> : complaints.map((item) => (
                    <View key={item.id} style={[styles.row, { alignItems: 'flex-start' }]}>
                      <View style={styles.rowIcon}><Ionicons name="chatbubble-ellipses-outline" size={20} color={theme.COLORS.primary} /></View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.rowTitle}>{item.subject}</Text>
                        <Text style={styles.rowMeta}>{item.reporter_name} • {item.created_at}</Text>
                        <Text style={styles.complaintMessage}>{item.message}</Text>
                        {item.status !== 'resolved' && item.status !== 'rejected' && (
                          <View style={styles.actionRow}>
                            <TouchableOpacity style={styles.resolveButton} onPress={async () => { await adminService.updateComplaint(item.id, 'resolved', 'Şikayet incelendi ve sonuçlandırıldı.'); await load(); }}>
                              <Text style={styles.resolveText}>Çözüldü</Text>
                            </TouchableOpacity>
                            <TouchableOpacity style={styles.reviewButton} onPress={async () => { await adminService.updateComplaint(item.id, 'in_review', 'Şikayet inceleme aşamasında.'); await load(); }}>
                              <Text style={styles.reviewText}>İncelemede</Text>
                            </TouchableOpacity>
                          </View>
                        )}
                      </View>
                    </View>
                  ))}
                </View>
              )}
            </ScrollView>
          )}
        </View>
      </View>

      <Modal visible={selectedBusiness !== null} transparent animationType="fade" onRequestClose={() => { setSelectedBusiness(null); setEditBusiness(false); }}>
        <Pressable style={styles.modalBackdrop} onPress={() => { setSelectedBusiness(null); setEditBusiness(false); }}>
          <Pressable style={styles.modalCard} onPress={(event) => event.stopPropagation()}>
            {selectedBusiness && (
              <>
                <Text style={styles.modalTitle}>{selectedBusiness.name}</Text>
                <Text style={styles.modalMeta}>{selectedBusiness.owner_name} • {selectedBusiness.owner_email}</Text>
                {editBusiness ? (
                  <>
                    <TextInput style={styles.formInput} value={businessDraft?.name} onChangeText={(name) => setBusinessDraft((p:any) => ({...p,name}))} placeholder="Firma adı" />
                    <TextInput style={styles.formInput} value={businessDraft?.address} onChangeText={(address) => setBusinessDraft((p:any) => ({...p,address}))} placeholder="Adres" />
                    <TextInput style={styles.formInput} value={businessDraft?.phone} onChangeText={(phone) => setBusinessDraft((p:any) => ({...p,phone}))} placeholder="Telefon" />
                    <TouchableOpacity style={styles.primaryModalButton} onPress={saveBusiness}><Text style={styles.primaryModalText}>Kaydet</Text></TouchableOpacity>
                  </>
                ) : (
                  <>
                    <View style={styles.detailGrid}>
                      <View><Text style={styles.detailLabel}>Satış</Text><Text style={styles.detailValue}>{selectedBusiness.bags_sold}</Text></View>
                      <View><Text style={styles.detailLabel}>Gelir</Text><Text style={styles.detailValue}>{Number(selectedBusiness.revenue).toLocaleString('tr-TR')} ₺</Text></View>
                      <View><Text style={styles.detailLabel}>Müşteri</Text><Text style={styles.detailValue}>{selectedBusiness.customers}</Text></View>
                      <View><Text style={styles.detailLabel}>Ort. fiyat</Text><Text style={styles.detailValue}>{Number(selectedBusiness.average_price).toLocaleString('tr-TR')} ₺</Text></View>
                    </View>
                    <Text style={styles.detailAddress}>{selectedBusiness.address}</Text>
                    {selectedBusiness.approval_status === 'pending' && (
                      <View style={styles.modalActions}>
                        <TouchableOpacity style={styles.rejectButton} onPress={() => setApproval(selectedBusiness,'rejected')}><Text style={styles.rejectText}>Reddet</Text></TouchableOpacity>
                        <TouchableOpacity style={styles.approveButton} onPress={() => setApproval(selectedBusiness,'approved')}><Text style={styles.approveText}>Onayla</Text></TouchableOpacity>
                      </View>
                    )}
                    <TouchableOpacity style={styles.editLink} onPress={() => setEditBusiness(true)}>
                      <Ionicons name="create-outline" size={17} color={theme.COLORS.primary} />
                      <Text style={styles.editLinkText}>Firma bilgilerini düzenle</Text>
                    </TouchableOpacity>
                  </>
                )}
              </>
            )}
          </Pressable>
        </Pressable>
      </Modal>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#F4F5F1' },
  shell: { flex: 1, flexDirection: 'row' },
  rail: { backgroundColor: '#FFFFFF', borderRightWidth: 1, borderRightColor: '#E4E7DF', alignItems: 'center', paddingVertical: 20 },
  brand: { height: 48, flexDirection: 'row', alignItems: 'center', gap: 9, paddingHorizontal: 12 },
  brandMark: { width: 36, height: 36, borderRadius: 12, backgroundColor: theme.COLORS.primary, alignItems: 'center', justifyContent: 'center' },
  brandText: { fontSize: 18, fontWeight: '800', color: theme.COLORS.text },
  tabs: { width: '100%', alignItems: 'center', gap: 6, marginTop: 24 },
  railTab: { width: '82%', minHeight: 48, borderRadius: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 },
  railTabActive: { backgroundColor: '#E8EFE6' },
  railLabel: { flex: 1, color: theme.COLORS.textSecondary, fontWeight: '600' },
  railLabelActive: { color: theme.COLORS.primary },
  logout: { marginTop: 'auto', width: '82%', minHeight: 48, borderRadius: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  logoutText: { color: theme.COLORS.error, fontWeight: '700' },
  content: { flex: 1, minWidth: 0 },
  header: { minHeight: 92, backgroundColor: '#FFFFFF', borderBottomWidth: 1, borderBottomColor: '#E4E7DF', paddingHorizontal: 24, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  eyebrow: { fontSize: 10, letterSpacing: 1.2, color: theme.COLORS.textSecondary, fontWeight: '800', marginBottom: 3 },
  title: { fontSize: 24, color: theme.COLORS.text, fontWeight: '800' },
  search: { width: Platform.OS === 'web' ? 260 : 150, height: 42, borderRadius: 12, borderWidth: 1, borderColor: '#DDE2D8', backgroundColor: '#FAFBF8', paddingHorizontal: 12, color: theme.COLORS.text },
  loader: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  scroll: { padding: 20, gap: 16 },
  metricGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  metricCard: { width: Platform.OS === 'web' ? '31%' : '47%', minWidth: 135, flexGrow: 1, backgroundColor: '#FFFFFF', borderRadius: 14, borderWidth: 1, borderColor: '#E4E7DF', padding: 16 },
  metricValue: { fontSize: 24, fontWeight: '800', color: theme.COLORS.primary, marginBottom: 4 },
  metricLabel: { color: theme.COLORS.textSecondary, fontSize: 12, fontWeight: '600' },
  sectionCard: { backgroundColor: '#FFFFFF', borderRadius: 14, borderWidth: 1, borderColor: '#E4E7DF', overflow: 'hidden' },
  sectionTitle: { fontSize: 16, fontWeight: '800', color: theme.COLORS.text, padding: 16, borderBottomWidth: 1, borderBottomColor: '#EEF0EA' },
  emptyText: { color: theme.COLORS.textSecondary, padding: 16, textAlign: 'center' },
  row: { minHeight: 72, padding: 12, flexDirection: 'row', alignItems: 'center', gap: 12, borderBottomWidth: 1, borderBottomColor: '#EEF0EA' },
  rowIcon: { width: 40, height: 40, borderRadius: 12, backgroundColor: '#EDF3EA', alignItems: 'center', justifyContent: 'center' },
  rowTitle: { fontSize: 14, fontWeight: '800', color: theme.COLORS.text, marginBottom: 3 },
  rowMeta: { fontSize: 12, color: theme.COLORS.textSecondary },
  statusPill: { color: theme.COLORS.primary, backgroundColor: '#EDF3EA', paddingHorizontal: 9, paddingVertical: 5, borderRadius: 12, overflow: 'hidden', fontSize: 11, fontWeight: '700' },
  statusPending: { color: '#8A5B12', backgroundColor: '#FFF1CF' },
  statusRejected: { color: theme.COLORS.error, backgroundColor: '#FDEAE7' },
  inlineStats: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 6 },
  inlineStat: { fontSize: 11, color: theme.COLORS.textSecondary },
  avatar: { width: 40, height: 40, borderRadius: 20, backgroundColor: '#E8EFE6', alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: theme.COLORS.primary, fontWeight: '800', fontSize: 12 },
  actionRow: { flexDirection: 'row', gap: 6 },
  smallButton: { width: 38, height: 38, borderRadius: 10, borderWidth: 1, borderColor: '#DEE4DA', alignItems: 'center', justifyContent: 'center' },
  dangerButton: { backgroundColor: '#FFF2EF', borderColor: '#F5C9C3' },
  complaintMessage: { marginTop: 8, fontSize: 13, color: theme.COLORS.text, lineHeight: 19 },
  resolveButton: { backgroundColor: theme.COLORS.primary, borderRadius: 10, paddingHorizontal: 10, height: 36, justifyContent: 'center', marginTop: 10 },
  resolveText: { color: '#fff', fontWeight: '700', fontSize: 12 },
  reviewButton: { borderWidth: 1, borderColor: theme.COLORS.border, borderRadius: 10, paddingHorizontal: 10, height: 36, justifyContent: 'center', marginTop: 10 },
  reviewText: { color: theme.COLORS.primary, fontWeight: '700', fontSize: 12 },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(24,38,29,0.38)', alignItems: 'center', justifyContent: 'center', padding: 16 },
  modalCard: { width: '100%', maxWidth: 480, backgroundColor: '#FFFFFF', borderRadius: 18, padding: 20 },
  modalTitle: { fontSize: 20, fontWeight: '800', color: theme.COLORS.text },
  modalMeta: { marginTop: 5, color: theme.COLORS.textSecondary, fontSize: 12 },
  detailGrid: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 16, borderRadius: 12, backgroundColor: '#F5F7F3', padding: 10 },
  detailLabel: { width: 100, color: theme.COLORS.textSecondary, fontSize: 11, marginBottom: 3 },
  detailValue: { width: 100, color: theme.COLORS.text, fontWeight: '800', fontSize: 14 },
  detailAddress: { color: theme.COLORS.textSecondary, marginTop: 14, lineHeight: 19 },
  modalActions: { flexDirection: 'row', gap: 8, marginTop: 18 },
  rejectButton: { flex: 1, height: 44, borderRadius: 12, borderWidth: 1, borderColor: '#F1BDB6', alignItems: 'center', justifyContent: 'center' },
  rejectText: { color: theme.COLORS.error, fontWeight: '800' },
  approveButton: { flex: 1, height: 44, borderRadius: 12, backgroundColor: theme.COLORS.primary, alignItems: 'center', justifyContent: 'center' },
  approveText: { color: '#FFFFFF', fontWeight: '800' },
  editLink: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, marginTop: 8 },
  editLinkText: { color: theme.COLORS.primary, fontWeight: '700' },
  formInput: { height: 48, borderWidth: 1, borderColor: theme.COLORS.border, borderRadius: 12, paddingHorizontal: 12, marginTop: 10, color: theme.COLORS.text },
  primaryModalButton: { height: 48, borderRadius: 12, backgroundColor: theme.COLORS.primary, alignItems: 'center', justifyContent: 'center', marginTop: 14 },
  primaryModalText: { color: '#FFFFFF', fontWeight: '800' },
});

export default AdminPanelScreen;
