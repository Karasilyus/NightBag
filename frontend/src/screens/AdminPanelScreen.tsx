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
import { BUSINESS_CATEGORIES } from '../constants/businessCategories';
import {
  adminService,
  type AdminBusiness,
  type AdminBusinessDraft,
  type AdminBusinessStats,
  type AdminComplaint,
  type AdminDashboard,
  type AdminBusinessReview,
  type AdminListParams,
  type AdminUser,
  type PageMetadata,
  type ReservationAlert,
} from '../services/admin.service';
import { authService } from '../services/auth.service';
import type { LegacyNavigation } from '../navigation/ExpoScreen';

type Tab = 'overview' | 'businesses' | 'users' | 'reviews' | 'complaints' | 'reservationAlerts';
type AccountDateFilter = 'all' | '7days' | '30days' | 'thisMonth';
type AccountSortOrder = 'newest' | 'oldest';
type ComplaintStatusFilter = 'all' | 'open' | 'in_review' | 'resolved' | 'rejected';
type AdminPageKey = 'businesses' | 'users' | 'reviews' | 'complaints';
type PageOverrides = {
  query?: string;
  dateFilter?: AccountDateFilter;
  sortOrder?: AccountSortOrder;
  complaintStatus?: ComplaintStatusFilter;
};

const ADMIN_PAGE_SIZE = 20;
const EMPTY_PAGE_METADATA: PageMetadata = {
  page: 1,
  page_size: ADMIN_PAGE_SIZE,
  total: 0,
  total_pages: 0,
};

const CATEGORY_OPTIONS = [
  ...BUSINESS_CATEGORIES.map(({ bagCategory, label }) => ({ value: bagCategory, label })),
  { value: 'yemek', label: 'Yemek (eski tür)' },
];

const ACCOUNT_DATE_FILTERS: { value: AccountDateFilter; label: string }[] = [
  { value: 'all', label: 'Tümü' },
  { value: '7days', label: 'Son 7 gün' },
  { value: '30days', label: 'Son 30 gün' },
  { value: 'thisMonth', label: 'Bu ay' },
];

const COMPLAINT_STATUS_FILTERS: { value: ComplaintStatusFilter; label: string }[] = [
  { value: 'all', label: 'Tümü' },
  { value: 'open', label: 'Yeni' },
  { value: 'in_review', label: 'İncelemede' },
  { value: 'resolved', label: 'Çözüldü' },
  { value: 'rejected', label: 'Reddedildi' },
];

const parseCreatedAt = (value: unknown): Date | null => {
  if (typeof value !== 'string' || !value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
};

const formatCreatedAt = (value: unknown): string => {
  const createdAt = parseCreatedAt(value);
  return createdAt
    ? createdAt.toLocaleDateString('tr-TR', { day: '2-digit', month: '2-digit', year: 'numeric' })
    : 'Tarih bilgisi yok';
};

const formatDateParam = (date: Date): string => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const getCreatedAtParams = (filter: AccountDateFilter) => {
  if (filter === 'all') return {};

  const end = new Date();
  end.setHours(0, 0, 0, 0);
  const start = new Date(end);
  if (filter === '7days') start.setDate(start.getDate() - 6);
  if (filter === '30days') start.setDate(start.getDate() - 29);
  if (filter === 'thisMonth') start.setDate(1);

  return { created_from: formatDateParam(start), created_to: formatDateParam(end) };
};

const accountPageParams = (
  page: number,
  query: string,
  dateFilter: AccountDateFilter,
  sortOrder: AccountSortOrder,
): AdminListParams => ({
  page,
  page_size: ADMIN_PAGE_SIZE,
  q: query.trim(),
  sort: sortOrder === 'newest' ? 'desc' : 'asc',
  ...getCreatedAtParams(dateFilter),
});

const AdminPanelScreen = ({ navigation }: { navigation: Pick<LegacyNavigation, 'replace'> }) => {
  const { width } = useWindowDimensions();
  const [tab, setTab] = useState<Tab>('overview');
  const [loading, setLoading] = useState(true);
  const [dashboard, setDashboard] = useState<AdminDashboard | null>(null);
  const [businesses, setBusinesses] = useState<AdminBusiness[]>([]);
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [businessReviews, setBusinessReviews] = useState<AdminBusinessReview[]>([]);
  const [complaints, setComplaints] = useState<AdminComplaint[]>([]);
  const [businessPagination, setBusinessPagination] = useState(EMPTY_PAGE_METADATA);
  const [userPagination, setUserPagination] = useState(EMPTY_PAGE_METADATA);
  const [reviewPagination, setReviewPagination] = useState(EMPTY_PAGE_METADATA);
  const [complaintPagination, setComplaintPagination] = useState(EMPTY_PAGE_METADATA);
  const [pageLoading, setPageLoading] = useState<AdminPageKey | null>(null);
  const [reservationAlerts, setReservationAlerts] = useState<ReservationAlert[]>([]);
  const [alertError, setAlertError] = useState('');
  const [updatingAlert, setUpdatingAlert] = useState('');
  const [query, setQuery] = useState('');
  const [accountDateFilter, setAccountDateFilter] = useState<AccountDateFilter>('all');
  const [accountSortOrder, setAccountSortOrder] = useState<AccountSortOrder>('newest');
  const [complaintStatusFilter, setComplaintStatusFilter] = useState<ComplaintStatusFilter>('all');
  const [selectedBusiness, setSelectedBusiness] = useState<AdminBusiness | null>(null);
  const [editBusiness, setEditBusiness] = useState(false);
  const [businessDraft, setBusinessDraft] = useState<AdminBusinessDraft | null>(null);
  const [stats, setStats] = useState<AdminBusinessStats | null>(null);
  const [statsLoading, setStatsLoading] = useState(false);
  const [selectedUserIds, setSelectedUserIds] = useState<string[]>([]);
  const [bulkPasswordConfirmOpen, setBulkPasswordConfirmOpen] = useState(false);
  const [isSendingBulkPassword, setIsSendingBulkPassword] = useState(false);
  const [reviewToDelete, setReviewToDelete] = useState('');
  const [deletingReview, setDeletingReview] = useState(false);
  const [complaintToReject, setComplaintToReject] = useState('');

  const openBusiness = async (item: AdminBusiness) => {
    setSelectedBusiness(item);
    setEditBusiness(false);
    setBusinessDraft({
      name: item.name,
      category: item.category,
      description: item.description ?? '',
      address: item.address,
      district: item.district ?? '',
      lat: String(item.lat ?? ''),
      lon: String(item.lon ?? ''),
      phone: item.phone ?? '',
    });
    setStats(null);
    setStatsLoading(true);
    try {
      const res = await adminService.getBusinessStats(item.id);
      setStats(res.data);
    } catch {
      setStats(null);
    } finally {
      setStatsLoading(false);
    }
  };

  const closeBusiness = () => {
    setSelectedBusiness(null);
    setEditBusiness(false);
  };

  const updateBusinessDraft = (patch: Partial<AdminBusinessDraft>) => {
    setBusinessDraft((current) => current ? { ...current, ...patch } : current);
  };

  const load = async () => {
    setLoading(true);
    const alertsRequest = adminService.getReservationAlerts()
      .then((response) => { setReservationAlerts(response.data.alerts); setAlertError(''); })
      .catch(() => { setAlertError('Rezervasyon uyarıları yüklenemedi.'); });
    try {
      const [dash, biz, usr, reviews, cmp] = await Promise.all([
        adminService.getDashboard(),
        adminService.getBusinesses(accountPageParams(1, query, accountDateFilter, accountSortOrder)),
        adminService.getUsers(accountPageParams(1, query, accountDateFilter, accountSortOrder)),
        adminService.getBusinessReviews({ page: 1, page_size: ADMIN_PAGE_SIZE, q: query.trim() }),
        adminService.getComplaints({
          page: 1,
          page_size: ADMIN_PAGE_SIZE,
          q: query.trim(),
          status: complaintStatusFilter === 'all' ? '' : complaintStatusFilter,
        }),
      ]);
      setDashboard(dash.data);
      setBusinesses(biz.data.items);
      setBusinessPagination(biz.data.pagination);
      setUsers(usr.data.items);
      setUserPagination(usr.data.pagination);
      setBusinessReviews(reviews.data.items);
      setReviewPagination(reviews.data.pagination);
      setComplaints(cmp.data.items);
      setComplaintPagination(cmp.data.pagination);
    } catch {
      Alert.alert('Hata', 'Admin panel verileri yüklenemedi.');
    } finally {
      await alertsRequest;
      setLoading(false);
    }
  };

  const loadAdminPage = async (
    list: AdminPageKey,
    page: number,
    overrides: PageOverrides = {},
  ) => {
    setPageLoading(list);
    const search = overrides.query ?? query;
    try {
      if (list === 'businesses') {
        const response = await adminService.getBusinesses(accountPageParams(
          page,
          search,
          overrides.dateFilter ?? accountDateFilter,
          overrides.sortOrder ?? accountSortOrder,
        ));
        setBusinesses(response.data.items);
        setBusinessPagination(response.data.pagination);
      } else if (list === 'users') {
        const response = await adminService.getUsers(accountPageParams(
          page,
          search,
          overrides.dateFilter ?? accountDateFilter,
          overrides.sortOrder ?? accountSortOrder,
        ));
        setUsers(response.data.items);
        setUserPagination(response.data.pagination);
      } else if (list === 'reviews') {
        const response = await adminService.getBusinessReviews({
          page,
          page_size: ADMIN_PAGE_SIZE,
          q: search.trim(),
        });
        setBusinessReviews(response.data.items);
        setReviewPagination(response.data.pagination);
      } else {
        const status = overrides.complaintStatus ?? complaintStatusFilter;
        const response = await adminService.getComplaints({
          page,
          page_size: ADMIN_PAGE_SIZE,
          q: search.trim(),
          status: status === 'all' ? '' : status,
        });
        setComplaints(response.data.items);
        setComplaintPagination(response.data.pagination);
      }
    } catch {
      const listLabel = list === 'businesses'
        ? 'Firma'
        : list === 'users'
          ? 'Kullanıcı'
          : list === 'reviews'
            ? 'Yorum'
            : 'Şikayet';
      Alert.alert('Hata', `${listLabel} sayfası yüklenemedi. Tekrar deneyin.`);
    } finally {
      setPageLoading(null);
    }
  };

  const refreshActiveList = (search = query) => {
    if (tab === 'businesses' || tab === 'users' || tab === 'reviews' || tab === 'complaints') {
      void loadAdminPage(tab, 1, { query: search });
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

  const setApproval = async (business: AdminBusiness, status: 'approved' | 'rejected') => {
    const reason = status === 'rejected' ? 'Bilgiler eksik veya doğrulanamadı.' : '';
    try {
      await adminService.setBusinessApproval(business.id, status, reason);
      await load();
      setSelectedBusiness(null);
    } catch {
      Alert.alert('Hata', 'Firma durumu güncellenemedi.');
    }
  };

  const toggleBan = async (user: AdminUser) => {
    try {
      await adminService.setUserBan(user.id, !user.is_banned);
      await load();
    } catch {
      Alert.alert('Hata', 'Kullanıcı durumu güncellenemedi.');
    }
  };

  const forcePassword = async (user: AdminUser) => {
    try {
      await adminService.requirePasswordChange(user.id);
      await load();
      Alert.alert('Gönderildi', `${user.full_name} için zorunlu şifre değişikliği bildirimi oluşturuldu.`);
    } catch {
      Alert.alert('Hata', 'Bildirim oluşturulamadı.');
    }
  };

  const updateComplaintStatus = async (complaint: AdminComplaint, status: 'in_review' | 'resolved' | 'rejected') => {
    const note = status === 'in_review'
      ? 'Şikayet incelemeye alındı.'
      : status === 'rejected'
        ? 'Şikayet incelendi ve reddedildi.'
        : 'Şikayet incelendi ve sonuçlandırıldı.';
    try {
      await adminService.updateComplaint(complaint.id, status, note);
      setComplaintToReject('');
      await load();
    } catch {
      Alert.alert('Hata', 'Şikayet durumu güncellenemedi.');
    }
  };

  const removeReview = async () => {
    if (!reviewToDelete || deletingReview) return;
    setDeletingReview(true);
    try {
      await adminService.deleteBusinessReview(reviewToDelete);
      setReviewToDelete('');
      await load();
    } catch {
      Alert.alert('Hata', 'Yorum kaldırılamadı.');
    } finally { setDeletingReview(false); }
  };

  const acknowledgeAlert = async (alert: ReservationAlert) => {
    setUpdatingAlert(alert.id);
    try {
      await adminService.setReservationAlertAcknowledged(alert.id, true);
      setReservationAlerts((current) => current.map((item) =>
        item.id === alert.id ? { ...item, acknowledged: true } : item));
    } catch { Alert.alert('Hata', 'Uyarı onaylanamadı.'); }
    finally { setUpdatingAlert(''); }
  };

  const toggleUserSelection = (userId: string) => {
    setSelectedUserIds((current) =>
      current.includes(userId)
        ? current.filter((id) => id !== userId)
        : [...current, userId]
    );
  };

  const sendBulkPasswordChange = async () => {
    setIsSendingBulkPassword(true);
    try {
      await adminService.requirePasswordChangeForUsers(selectedUserIds);
      setSelectedUserIds([]);
      setBulkPasswordConfirmOpen(false);
      await load();
      Alert.alert('Gönderildi', `${selectedUserIds.length} kullanıcı için zorunlu şifre değişikliği bildirimi oluşturuldu.`);
    } catch {
      Alert.alert('Hata', 'Toplu şifre değişikliği bildirimi oluşturulamadı. Kullanıcı listesini yenileyip tekrar deneyin.');
    } finally {
      setIsSendingBulkPassword(false);
    }
  };

  const saveBusiness = async () => {
    if (!selectedBusiness || !businessDraft) return;
    const lat = Number(String(businessDraft.lat).replace(',', '.'));
    const lon = Number(String(businessDraft.lon).replace(',', '.'));
    if (!businessDraft.name.trim() || !businessDraft.address.trim()) {
      Alert.alert('Eksik bilgi', 'Firma adı ve adres zorunlu.');
      return;
    }
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) {
      Alert.alert('Geçersiz konum', 'Enlem -90 ile 90, boylam -180 ile 180 arasında olmalı.');
      return;
    }
    try {
      await adminService.updateBusiness(selectedBusiness.id, { ...businessDraft, lat, lon });
      setEditBusiness(false);
      setSelectedBusiness(null);
      await load();
      Alert.alert('Kaydedildi', 'Firma bilgileri güncellendi.');
    } catch {
      Alert.alert('Hata', 'Firma bilgileri kaydedilemedi.');
    }
  };

  const filteredBusinesses = businesses;
  const filteredUsers = users;
  const filteredComplaints = complaints;
  const eligibleFilteredUsers = filteredUsers.filter((user) => user.role !== 'admin');
  const allVisibleUsersSelected = eligibleFilteredUsers.length > 0
    && eligibleFilteredUsers.every((user) => selectedUserIds.includes(user.id));
  const toggleVisibleUserSelection = () => {
    const visibleIds = eligibleFilteredUsers.map((user) => user.id);
    setSelectedUserIds((current) => {
      if (allVisibleUsersSelected) {
        return current.filter((id) => !visibleIds.includes(id));
      }
      return [...new Set([...current, ...visibleIds])];
    });
  };

  const renderAccountFilters = (list: 'businesses' | 'users') => (
    <View style={styles.accountFilters}>
      <Text style={styles.filterLabel}>Kayıt tarihi</Text>
      <View style={styles.chipRow}>
        {ACCOUNT_DATE_FILTERS.map((filter) => (
          <TouchableOpacity
            key={filter.value}
            style={[styles.chip, accountDateFilter === filter.value && styles.chipActive]}
            onPress={() => {
              setAccountDateFilter(filter.value);
              void loadAdminPage(list, 1, { dateFilter: filter.value });
            }}
            disabled={pageLoading === list}
            accessibilityRole="button"
            accessibilityState={{ selected: accountDateFilter === filter.value }}
          >
            <Text style={[styles.chipText, accountDateFilter === filter.value && styles.chipTextActive]}>
              {filter.label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>
      <Text style={styles.filterLabel}>Sıralama</Text>
      <View style={styles.chipRow}>
        {([
          { value: 'newest', label: 'En yeni önce' },
          { value: 'oldest', label: 'En eski önce' },
        ] as const).map((option) => (
          <TouchableOpacity
            key={option.value}
            style={[styles.chip, accountSortOrder === option.value && styles.chipActive]}
            onPress={() => {
              setAccountSortOrder(option.value);
              void loadAdminPage(list, 1, { sortOrder: option.value });
            }}
            disabled={pageLoading === list}
            accessibilityRole="button"
            accessibilityState={{ selected: accountSortOrder === option.value }}
          >
            <Text style={[styles.chipText, accountSortOrder === option.value && styles.chipTextActive]}>
              {option.label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>
    </View>
  );

  const renderPagination = (list: AdminPageKey, pagination: PageMetadata) => {
    const isLoading = pageLoading === list;
    return (
      <View style={styles.pagination}>
        <Text style={styles.paginationText}>
          {pagination.total === 0
            ? 'Kayıt bulunmuyor'
            : `${pagination.page} / ${pagination.total_pages} sayfa · ${pagination.total} kayıt`}
        </Text>
        <View style={styles.paginationActions}>
          <TouchableOpacity
            style={styles.pageButton}
            onPress={() => void loadAdminPage(list, pagination.page - 1)}
            disabled={isLoading || pagination.page <= 1}
            accessibilityRole="button"
            accessibilityLabel="Önceki sayfa"
          >
            <Ionicons name="chevron-back" size={18} color={theme.COLORS.primary} />
          </TouchableOpacity>
          {isLoading && <Text style={styles.paginationText}>Yükleniyor...</Text>}
          <TouchableOpacity
            style={styles.pageButton}
            onPress={() => void loadAdminPage(list, pagination.page + 1)}
            disabled={isLoading || pagination.page >= pagination.total_pages}
            accessibilityRole="button"
            accessibilityLabel="Sonraki sayfa"
          >
            <Ionicons name="chevron-forward" size={18} color={theme.COLORS.primary} />
          </TouchableOpacity>
        </View>
      </View>
    );
  };

  const tabItems: { key: Tab; label: string; mobileLabel: string; icon: keyof typeof Ionicons.glyphMap }[] = [
    { key: 'overview', label: 'Genel', mobileLabel: 'Özet', icon: 'grid-outline' },
    { key: 'businesses', label: 'Firmalar', mobileLabel: 'Firma', icon: 'storefront-outline' },
    { key: 'users', label: 'Kullanıcılar', mobileLabel: 'Üye', icon: 'people-outline' },
    { key: 'reviews', label: 'Yorumlar', mobileLabel: 'Yorum', icon: 'star-outline' },
    { key: 'complaints', label: 'Şikayetler', mobileLabel: 'Şikayet', icon: 'chatbubbles-outline' },
    { key: 'reservationAlerts', label: 'Rezervasyon uyarıları', mobileLabel: 'Uyarı', icon: 'warning-outline' },
  ];

  const railWidth = width >= 900 ? 220 : 72;
  const compactHeader = width < 560;
  const showSearch = tab === 'businesses' || tab === 'users' || tab === 'reviews' || tab === 'complaints';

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
                style={[styles.railTab, width < 900 && styles.railTabCompact, tab === item.key && styles.railTabActive]}
                onPress={() => setTab(item.key)}
                accessibilityRole="button"
                accessibilityLabel={item.label}
              >
                <Ionicons name={item.icon} size={22} color={tab === item.key ? theme.COLORS.primary : theme.COLORS.textSecondary} />
                {width >= 900 ? (
                  <Text style={[styles.railLabel, tab === item.key && styles.railLabelActive]}>{item.label}</Text>
                ) : (
                  <Text style={[styles.railLabelCompact, tab === item.key && styles.railLabelActive]}>{item.mobileLabel}</Text>
                )}
              </TouchableOpacity>
            ))}
          </View>
          <TouchableOpacity
            style={[styles.logout, width < 900 && styles.logoutCompact]}
            onPress={logout}
            accessibilityRole="button"
            accessibilityLabel="Çıkış yap"
          >
            <Ionicons name="log-out-outline" size={21} color={theme.COLORS.error} />
            {width >= 900 ? <Text style={styles.logoutText}>Çıkış</Text> : <Text style={styles.logoutCompactText}>Çıkış</Text>}
          </TouchableOpacity>
        </View>

        <View style={styles.content}>
          <View style={[styles.header, compactHeader && styles.headerCompact]}>
            <View>
              <Text style={styles.eyebrow}>YÖNETİM PANELİ</Text>
              <Text style={styles.title}>
                {tabItems.find((item) => item.key === tab)?.label}
              </Text>
            </View>
            {showSearch && (
              <View style={[styles.searchGroup, compactHeader && styles.searchGroupCompact]}>
                <TextInput
                  style={[styles.search, compactHeader && styles.searchCompact]}
                  value={query}
                  onChangeText={setQuery}
                  onSubmitEditing={() => refreshActiveList()}
                  returnKeyType="search"
                  maxLength={100}
                  placeholder="Ara..."
                  placeholderTextColor={theme.COLORS.textSecondary}
                />
                <TouchableOpacity
                  style={styles.searchButton}
                  onPress={() => refreshActiveList()}
                  disabled={pageLoading !== null}
                  accessibilityRole="button"
                  accessibilityLabel="Aramayı uygula"
                >
                  <Ionicons name="search" size={18} color={theme.COLORS.primary} />
                </TouchableOpacity>
              </View>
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
                      <View key={String(key)} style={[styles.metricCard, { width: width >= 900 ? '31%' : '47%' }]}>
                        <Text style={styles.metricValue}>{value}</Text>
                        <Text style={styles.metricLabel}>{label}</Text>
                      </View>
                    ))}
                  </View>

                  <View style={styles.sectionCard}>
                    <Text style={styles.sectionTitle}>Bekleyen firma kayıtları</Text>
                    <Text style={styles.overviewListHint}>Bu önizleme firmalar listesinin ilk sayfasını gösterir.</Text>
                    {businesses.filter((item) => item.approval_status === 'pending').length === 0 ? (
                      <Text style={styles.emptyText}>İlk sayfada bekleyen başvuru bulunmuyor.</Text>
                    ) : businesses.filter((item) => item.approval_status === 'pending').map((item) => (
                      <TouchableOpacity key={item.id} style={styles.row}                       onPress={() => openBusiness(item)}>
                        <View style={styles.rowIcon}><Ionicons name="storefront-outline" size={20} color={theme.COLORS.primary} /></View>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.rowTitle}>{item.name}</Text>
                          <Text style={styles.rowMeta}>{item.owner_name} • {item.owner_email}</Text>
                        </View>
                        <Ionicons name="chevron-forward" size={18} color={theme.COLORS.textSecondary} />
                      </TouchableOpacity>
                    ))}
                    <TouchableOpacity
                      style={styles.overviewListLink}
                      onPress={() => setTab('businesses')}
                      accessibilityRole="button"
                    >
                      <Text style={styles.reviewText}>Tüm firmalara git</Text>
                      <Ionicons name="arrow-forward" size={16} color={theme.COLORS.primary} />
                    </TouchableOpacity>
                  </View>
                </>
              )}

              {tab === 'businesses' && (
                <View style={styles.sectionCard}>
                  <Text style={styles.sectionTitle}>Firmalar ({businessPagination.total})</Text>
                  {renderAccountFilters('businesses')}
                  {filteredBusinesses.length === 0 ? <Text style={styles.emptyText}>Bu filtreyle eşleşen firma bulunamadı.</Text> : filteredBusinesses.map((item) => (
                    <TouchableOpacity key={item.id} style={styles.row} onPress={() => openBusiness(item)}>
                      <View style={styles.rowIcon}><Ionicons name="storefront-outline" size={20} color={theme.COLORS.primary} /></View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.rowTitle}>{item.name}</Text>
                        <Text style={styles.rowMeta}>{item.owner_name} • {item.address}</Text>
                        <Text style={styles.rowMeta}>Kayıt: {formatCreatedAt(item.created_at)}</Text>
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
                  {renderPagination('businesses', businessPagination)}
                </View>
              )}

              {tab === 'users' && (
                <View style={styles.sectionCard}>
                  <Text style={styles.sectionTitle}>Kullanıcılar ({userPagination.total})</Text>
                  {renderAccountFilters('users')}
                  <View style={styles.userActionsHint}>
                    <Ionicons name="key-outline" size={16} color={theme.COLORS.primary} />
                    <Text style={styles.userActionsHintText}>
                      Anahtar: kullanıcıya zorunlu şifre yenileme uyarısı gönderir ve mevcut oturumlarını kapatır.
                    </Text>
                  </View>
                  <View style={styles.bulkUserActions}>
                    <TouchableOpacity
                      style={styles.selectVisibleButton}
                      onPress={toggleVisibleUserSelection}
                      disabled={eligibleFilteredUsers.length === 0}
                      accessibilityRole="button"
                      accessibilityLabel={allVisibleUsersSelected ? 'Listelenen kullanıcıların seçimini kaldır' : 'Listelenen kullanıcıları seç'}
                    >
                      <Ionicons
                        name={allVisibleUsersSelected ? 'checkbox' : 'square-outline'}
                        size={19}
                        color={theme.COLORS.primary}
                      />
                      <Text style={styles.selectVisibleText}>
                        {allVisibleUsersSelected ? 'Listelenenlerin seçimini kaldır' : 'Listelenen kullanıcıları seç'}
                      </Text>
                    </TouchableOpacity>
                    {selectedUserIds.length > 0 && (
                      <View style={styles.bulkSelectedRow}>
                        <Text style={styles.bulkSelectedText}>{selectedUserIds.length} kişi seçildi</Text>
                        <TouchableOpacity
                          style={styles.bulkPasswordButton}
                          onPress={() => setBulkPasswordConfirmOpen(true)}
                          accessibilityRole="button"
                        >
                          <Ionicons name="key-outline" size={16} color="#FFFFFF" />
                          <Text style={styles.bulkPasswordButtonText}>Toplu şifre yenileme</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={styles.clearSelectionButton}
                          onPress={() => setSelectedUserIds([])}
                          accessibilityRole="button"
                          accessibilityLabel="Seçimi temizle"
                        >
                          <Text style={styles.clearSelectionText}>Temizle</Text>
                        </TouchableOpacity>
                      </View>
                    )}
                  </View>
                  {filteredUsers.length === 0 ? <Text style={styles.emptyText}>Bu filtreyle eşleşen kullanıcı bulunamadı.</Text> : filteredUsers.map((item) => (
                    <View key={item.id} style={styles.row}>
                      <View style={styles.avatar}><Text style={styles.avatarText}>{item.full_name?.substring(0, 2).toUpperCase()}</Text></View>
                      {item.role !== 'admin' && (
                        <TouchableOpacity
                          style={styles.userSelectButton}
                          onPress={() => toggleUserSelection(item.id)}
                          accessibilityRole="checkbox"
                          accessibilityState={{ checked: selectedUserIds.includes(item.id) }}
                          accessibilityLabel={`${item.full_name} kullanıcısını toplu işleme dahil et`}
                        >
                          <Ionicons
                            name={selectedUserIds.includes(item.id) ? 'checkbox' : 'square-outline'}
                            size={21}
                            color={selectedUserIds.includes(item.id) ? theme.COLORS.primary : theme.COLORS.textSecondary}
                          />
                        </TouchableOpacity>
                      )}
                      <View style={{ flex: 1 }}>
                        <Text style={styles.rowTitle}>{item.full_name}</Text>
                        <Text style={styles.rowMeta}>{item.email} • {item.role === 'business_owner' ? 'Firma' : item.role === 'admin' ? 'Admin' : 'Müşteri'}</Text>
                        <Text style={styles.rowMeta}>Kayıt: {formatCreatedAt(item.created_at)}</Text>
                      </View>
                      <View style={styles.actionRow}>
                        <TouchableOpacity
                          style={styles.smallButton}
                          onPress={() => forcePassword(item)}
                          accessibilityRole="button"
                          accessibilityLabel={`${item.full_name} için zorunlu şifre değişikliği iste`}
                        >
                          <Ionicons name="key-outline" size={16} color={theme.COLORS.primary} />
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={[styles.smallButton, item.is_banned && styles.dangerButton]}
                          onPress={() => toggleBan(item)}
                          accessibilityRole="button"
                          accessibilityLabel={item.is_banned ? `${item.full_name} engelini kaldır` : `${item.full_name} kullanıcısını engelle`}
                        >
                          <Ionicons name={item.is_banned ? 'lock-open-outline' : 'ban-outline'} size={16} color={item.is_banned ? theme.COLORS.success : theme.COLORS.error} />
                        </TouchableOpacity>
                      </View>
                    </View>
                  ))}
                  {renderPagination('users', userPagination)}
                </View>
              )}

              {tab === 'reviews' && (
                <View style={styles.sectionCard}>
                  <Text style={styles.sectionTitle}>İşletme yorumları ({reviewPagination.total})</Text>
                  {businessReviews.length === 0 ? (
                    <Text style={styles.emptyText}>İşletme yorumu bulunmuyor.</Text>
                  ) : businessReviews.map((item) => (
                    <View key={item.id} style={[styles.row, { alignItems: 'flex-start' }]}>
                      <View style={styles.rowIcon}>
                        <Ionicons name="star-outline" size={19} color={theme.COLORS.primary} />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.rowTitle}>{item.business_name}</Text>
                        <Text style={styles.rowMeta}>
                          {item.reviewer_name} · {item.reviewer_email} · {item.created_at}
                        </Text>
                        <Text style={styles.complaintMessage}>★ {item.rating}/5 · {item.comment}</Text>
                        <View style={styles.complaintTargetCard}>
                          <Text style={styles.rowTitle}>Rezervasyon ve teslim alma geçmişi</Text>
                          {item.reservation_history.length === 0
                            ? <Text style={styles.rowMeta}>Kayıt bulunamadı.</Text>
                            : item.reservation_history.map((entry, index) => (
                              <Text key={`${item.id}-${index}`} style={styles.rowMeta}>
                                {entry.business_name} · {entry.listing_title} · {entry.status === 'picked_up' ? 'Teslim alındı' : entry.status === 'pending_pickup' ? 'Rezerve edildi' : entry.status === 'cancelled' ? 'İptal edildi' : 'Teslim alınmadı'} · {entry.created_at}
                              </Text>
                            ))}
                        </View>
                        {reviewToDelete === item.id ? (
                          <View style={styles.actionRow}>
                            <TouchableOpacity style={styles.resolveButton} onPress={removeReview} disabled={deletingReview} accessibilityRole="button">
                              <Text style={styles.resolveText}>{deletingReview ? 'Kaldırılıyor...' : 'Kaldırmayı onayla'}</Text>
                            </TouchableOpacity>
                            <TouchableOpacity style={styles.reviewButton} onPress={() => setReviewToDelete('')} accessibilityRole="button">
                              <Text style={styles.reviewText}>Vazgeç</Text>
                            </TouchableOpacity>
                          </View>
                        ) : (
                          <TouchableOpacity
                            style={styles.reviewButton}
                            onPress={() => setReviewToDelete(item.id)}
                            accessibilityRole="button"
                            accessibilityLabel={`${item.business_name} için ${item.reviewer_name} tarafından yazılan yorumu kaldır`}
                          >
                            <Text style={styles.reviewText}>Yorumu kaldır</Text>
                          </TouchableOpacity>
                        )}
                      </View>
                    </View>
                  ))}
                  {renderPagination('reviews', reviewPagination)}
                </View>
              )}
              {tab === 'complaints' && (
                <View style={styles.sectionCard}>
                  <Text style={styles.sectionTitle}>Şikayetler ({complaintPagination.total})</Text>
                  <View style={styles.complaintFilters}>
                    <Text style={styles.filterLabel}>Duruma göre böl</Text>
                    <View style={styles.chipRow}>
                      {COMPLAINT_STATUS_FILTERS.map((filter) => {
                        const selected = complaintStatusFilter === filter.value;
                        return (
                          <TouchableOpacity
                            key={filter.value}
                            style={[styles.chip, selected && styles.chipActive]}
                            onPress={() => {
                              setComplaintStatusFilter(filter.value);
                              void loadAdminPage('complaints', 1, { complaintStatus: filter.value });
                            }}
                            disabled={pageLoading === 'complaints'}
                            accessibilityRole="button"
                            accessibilityState={{ selected }}
                          >
                            <Text style={[styles.chipText, selected && styles.chipTextActive]}>
                              {filter.label}
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                    </View>
                  </View>
                  <View style={styles.complaintHelp}>
                    <Ionicons name="information-circle-outline" size={18} color={theme.COLORS.primary} />
                    <Text style={styles.complaintHelpText}>
                      “İncelemeye al” şikayeti takip durumuna taşır; otomatik bir işlem veya kullanıcı bildirimi göndermez.
                    </Text>
                  </View>
                  {filteredComplaints.length === 0 ? <Text style={styles.emptyText}>Bu bölümde şikayet bulunmuyor.</Text> : filteredComplaints.map((item) => (
                    <View key={item.id} style={[styles.row, { alignItems: 'flex-start' }]}>
                      <View style={styles.rowIcon}><Ionicons name="chatbubble-ellipses-outline" size={20} color={theme.COLORS.primary} /></View>
                      <View style={{ flex: 1 }}>
                        <View style={styles.complaintHeaderRow}>
                          <Text style={[styles.rowTitle, styles.complaintSubject]}>{item.subject}</Text>
                          <Text style={[
                            styles.statusPill,
                            item.status === 'in_review' && styles.statusPending,
                            item.status === 'resolved' && styles.statusResolved,
                            item.status === 'rejected' && styles.statusRejected,
                          ]}>
                            {item.status === 'open' ? 'Yeni' : item.status === 'in_review' ? 'İncelemede' : item.status === 'resolved' ? 'Çözüldü' : 'Reddedildi'}
                          </Text>
                        </View>
                        <Text style={styles.rowMeta}>{item.reporter_name} • {item.created_at}</Text>
                        <View style={styles.complaintTargetCard}>
                          <View style={styles.complaintTargetRow}>
                            <Ionicons name="storefront-outline" size={15} color={theme.COLORS.primary} />
                            <Text style={styles.complaintTargetLabel}>Firma</Text>
                            <Text style={styles.complaintTargetName}>{item.business_name || 'Genel şikayet'}</Text>
                          </View>
                          <View style={styles.complaintTargetRow}>
                            <Ionicons name="bag-handle-outline" size={15} color={theme.COLORS.primary} />
                            <Text style={styles.complaintTargetLabel}>Çanta</Text>
                            <Text style={styles.complaintTargetName}>{item.listing_title || 'Belirtilmemiş'}</Text>
                          </View>
                        </View>
                        <Text style={styles.complaintMessage}>{item.message}</Text>
                        {!!item.review_author_name && (
                          <View style={styles.complaintTargetCard}>
                            <Text style={styles.rowTitle}>Yorum yazarı: {item.review_author_name}{item.review_author_email ? ` · ${item.review_author_email}` : ''}</Text>
                            <Text style={styles.complaintMessage}>★ {item.review_rating} · {item.review_comment}</Text>
                            <Text style={styles.rowTitle}>Rezervasyon ve teslim alma geçmişi</Text>
                            {(item.review_history || []).length === 0
                              ? <Text style={styles.rowMeta}>Kayıt bulunamadı.</Text>
                              : item.review_history?.map((entry, index) => (
                                <Text key={index} style={styles.rowMeta}>
                                  {entry.business_name} · {entry.listing_title} · {entry.status === 'picked_up' ? 'Teslim alındı' : entry.status === 'pending_pickup' ? 'Rezerve edildi' : entry.status === 'cancelled' ? 'İptal edildi' : 'Teslim alınmadı'} · {entry.created_at}
                                </Text>
                              ))}
                            {item.review_id ? (
                              reviewToDelete === item.review_id ? (
                                <View style={styles.actionRow}>
                                  <TouchableOpacity style={styles.resolveButton} onPress={removeReview} disabled={deletingReview}>
                                    <Text style={styles.resolveText}>{deletingReview ? 'Kaldırılıyor...' : 'Kaldırmayı onayla'}</Text>
                                  </TouchableOpacity>
                                  <TouchableOpacity style={styles.reviewButton} onPress={() => setReviewToDelete('')}>
                                    <Text style={styles.reviewText}>Vazgeç</Text>
                                  </TouchableOpacity>
                                </View>
                              ) : (
                                <TouchableOpacity style={styles.reviewButton} onPress={() => setReviewToDelete(item.review_id ?? '')}>
                                  <Text style={styles.reviewText}>Yorumu kaldır</Text>
                                </TouchableOpacity>
                              )
                            ) : <Text style={styles.rowMeta}>Yorum kaldırılmış.</Text>}
                          </View>
                        )}
                        {!!item.admin_note && <Text style={styles.complaintAdminNote}>Son işlem: {item.admin_note}</Text>}
                        {(item.status === 'open' || item.status === 'in_review') && (
                          <View style={styles.actionRow}>
                            <TouchableOpacity style={styles.resolveButton} onPress={() => updateComplaintStatus(item, 'resolved')}>
                              <Text style={styles.resolveText}>Çözüldü</Text>
                            </TouchableOpacity>
                            {item.status === 'open' && (
                              <TouchableOpacity style={styles.reviewButton} onPress={() => updateComplaintStatus(item, 'in_review')}>
                                <Text style={styles.reviewText}>İncelemeye al</Text>
                              </TouchableOpacity>
                            )}
                            {complaintToReject === item.id ? (
                              <>
                                <TouchableOpacity
                                  style={styles.rejectComplaintButton}
                                  onPress={() => updateComplaintStatus(item, 'rejected')}
                                >
                                  <Text style={styles.rejectComplaintText}>Reddetmeyi onayla</Text>
                                </TouchableOpacity>
                                <TouchableOpacity style={styles.reviewButton} onPress={() => setComplaintToReject('')}>
                                  <Text style={styles.reviewText}>Vazgeç</Text>
                                </TouchableOpacity>
                              </>
                            ) : (
                              <TouchableOpacity style={styles.rejectComplaintButton} onPress={() => setComplaintToReject(item.id)}>
                                <Text style={styles.rejectComplaintText}>Reddet</Text>
                              </TouchableOpacity>
                            )}
                          </View>
                        )}
                      </View>
                    </View>
                  ))}
                  {renderPagination('complaints', complaintPagination)}
                </View>
              )}
              {tab === 'reservationAlerts' && (
                <View style={styles.sectionCard}>
                  <Text style={styles.rowTitle}>Rezervasyon uyarıları</Text>
                  {!!alertError && <TouchableOpacity onPress={load}><Text style={styles.reviewText}>{alertError} Tekrar dene</Text></TouchableOpacity>}
                  {!alertError && reservationAlerts.length === 0 && <Text style={styles.emptyText}>Rezervasyon uyarısı bulunmuyor.</Text>}
                  {reservationAlerts.map((item) => (
                    <View key={item.id} style={styles.row}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.rowTitle}>{item.user_name} · {item.user_email}</Text>
                        <Text style={styles.rowMeta}>{item.incident_type === 'missed_pickup' ? 'Teslim alınmadı' : item.incident_type === 'cancellation' ? 'İptal' : item.incident_type}{item.incident_date ? ` · ${item.incident_date}` : ''} · {item.incident_count} çanta</Text>
                        <Text style={styles.rowMeta}>Oluşturulma: {item.created_at}</Text>
                        {item.acknowledged ? <Text style={styles.rowMeta}>Onaylandı</Text> : (
                          <TouchableOpacity style={styles.reviewButton} disabled={!!updatingAlert} onPress={() => acknowledgeAlert(item)}>
                            <Text style={styles.reviewText}>{updatingAlert === item.id ? 'Kaydediliyor...' : 'Uyarıyı onayla'}</Text>
                          </TouchableOpacity>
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

      <Modal
        visible={bulkPasswordConfirmOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setBulkPasswordConfirmOpen(false)}
      >
        <Pressable style={styles.modalBackdrop} onPress={() => setBulkPasswordConfirmOpen(false)}>
          <Pressable style={styles.modalCard} onPress={(event) => event.stopPropagation()}>
            <Text style={styles.modalTitle}>Toplu şifre yenileme</Text>
            <Text style={styles.modalMeta}>
              {selectedUserIds.length} kullanıcıya zorunlu şifre değişikliği bildirimi gönderilecek.
              Kullanıcıların mevcut oturumları kapatılacak. Yönetici hesapları toplu işleme dahil edilmez.
            </Text>
            <View style={styles.modalActions}>
              <TouchableOpacity
                style={styles.reviewButton}
                onPress={() => setBulkPasswordConfirmOpen(false)}
                disabled={isSendingBulkPassword}
              >
                <Text style={styles.reviewText}>Vazgeç</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.approveButton}
                onPress={sendBulkPasswordChange}
                disabled={isSendingBulkPassword}
              >
                <Text style={styles.approveText}>{isSendingBulkPassword ? 'Gönderiliyor...' : 'Onayla ve gönder'}</Text>
              </TouchableOpacity>
            </View>
          </Pressable>
        </Pressable>
      </Modal>

      <Modal visible={selectedBusiness !== null} transparent animationType="fade" onRequestClose={closeBusiness}>
        <Pressable style={styles.modalBackdrop} onPress={closeBusiness}>
          <Pressable style={styles.modalCard} onPress={(event) => event.stopPropagation()}>
            {selectedBusiness && (
              <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
                <Text style={styles.modalTitle}>{selectedBusiness.name}</Text>
                <Text style={styles.modalMeta}>{selectedBusiness.owner_name} • {selectedBusiness.owner_email}</Text>
                {editBusiness ? (
                  <>
                    <TextInput style={styles.formInput} value={businessDraft?.name} onChangeText={(name) => updateBusinessDraft({ name })} placeholder="Firma adı" />
                    <Text style={styles.fieldLabel}>Kategori</Text>
                    <View style={styles.chipRow}>
                      {CATEGORY_OPTIONS.map((option) => (
                        <TouchableOpacity
                          key={option.value}
                          style={[styles.chip, businessDraft?.category === option.value && styles.chipActive]}
                          onPress={() => updateBusinessDraft({ category: option.value })}
                          accessibilityRole="button"
                        >
                          <Text style={[styles.chipText, businessDraft?.category === option.value && styles.chipTextActive]}>{option.label}</Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                    <TextInput style={[styles.formInput, styles.formTextArea]} multiline value={businessDraft?.description} onChangeText={(description) => updateBusinessDraft({ description })} placeholder="Açıklama" />
                    <TextInput style={styles.formInput} value={businessDraft?.address} onChangeText={(address) => updateBusinessDraft({ address })} placeholder="Adres" />
                    <TextInput style={styles.formInput} value={businessDraft?.district} onChangeText={(district) => updateBusinessDraft({ district })} placeholder="İlçe" />
                    <View style={styles.coordRow}>
                      <TextInput style={[styles.formInput, { flex: 1 }]} keyboardType="numbers-and-punctuation" value={businessDraft?.lat} onChangeText={(lat) => updateBusinessDraft({ lat })} placeholder="Enlem" />
                      <TextInput style={[styles.formInput, { flex: 1 }]} keyboardType="numbers-and-punctuation" value={businessDraft?.lon} onChangeText={(lon) => updateBusinessDraft({ lon })} placeholder="Boylam" />
                    </View>
                    <TextInput style={styles.formInput} value={businessDraft?.phone} onChangeText={(phone) => updateBusinessDraft({ phone })} placeholder="Telefon" />
                    <TouchableOpacity style={styles.primaryModalButton} onPress={saveBusiness}><Text style={styles.primaryModalText}>Kaydet</Text></TouchableOpacity>
                    <TouchableOpacity style={styles.editLink} onPress={() => setEditBusiness(false)}><Text style={styles.editLinkText}>Vazgeç</Text></TouchableOpacity>
                  </>
                ) : (
                  <>
                    <View style={styles.detailGrid}>
                      <View><Text style={styles.detailLabel}>Satış</Text><Text style={styles.detailValue}>{selectedBusiness.bags_sold}</Text></View>
                      <View><Text style={styles.detailLabel}>Gelir</Text><Text style={styles.detailValue}>{Number(selectedBusiness.revenue).toLocaleString('tr-TR')} ₺</Text></View>
                      <View><Text style={styles.detailLabel}>Müşteri</Text><Text style={styles.detailValue}>{selectedBusiness.customers}</Text></View>
                      <View><Text style={styles.detailLabel}>Ort. fiyat</Text><Text style={styles.detailValue}>{Number(selectedBusiness.average_price).toLocaleString('tr-TR')} ₺</Text></View>
                    </View>
                    <Text style={styles.detailAddress}>
                      {CATEGORY_OPTIONS.find((option) => option.value === selectedBusiness.category)?.label ?? selectedBusiness.category}
                      {' • '}{selectedBusiness.district ? `${selectedBusiness.district}, ` : ''}{selectedBusiness.address}
                    </Text>

                    <Text style={styles.chartTitle}>Çanta türleri</Text>
                    {statsLoading ? <ActivityIndicator color={theme.COLORS.primary} /> : !stats || stats.bag_types.length === 0 ? (
                      <Text style={styles.chartEmpty}>Henüz teslim edilen çanta yok.</Text>
                    ) : stats.bag_types.map((item) => {
                      const max = Math.max(...stats.bag_types.map((s) => s.bags_sold), 1);
                      return (
                        <View key={item.category} style={styles.barRow}>
                          <Text style={styles.barLabel}>{CATEGORY_OPTIONS.find((option) => option.value === item.category)?.label ?? item.category}</Text>
                          <View style={styles.barTrack}><View style={[styles.barFill, { width: `${Math.max((item.bags_sold / max) * 100, 4)}%` }]} /></View>
                          <Text style={styles.barValue}>{item.bags_sold} • {Number(item.revenue).toLocaleString('tr-TR')} ₺</Text>
                        </View>
                      );
                    })}

                    <Text style={styles.chartTitle}>Aylık hesap (son 6 ay)</Text>
                    {statsLoading ? null : !stats ? (
                      <Text style={styles.chartEmpty}>İstatistikler yüklenemedi.</Text>
                    ) : (
                      <View style={styles.monthChart}>
                        {stats.monthly.map((item) => {
                          const max = Math.max(...stats.monthly.map((s) => s.revenue), 1);
                          return (
                            <View key={item.month} style={styles.monthCol}>
                              <Text style={styles.monthValue}>{Number(item.revenue) > 0 ? Math.round(item.revenue).toLocaleString('tr-TR') : ''}</Text>
                              <View style={styles.monthTrack}>
                                <View style={[styles.monthBar, { height: `${Math.max((item.revenue / max) * 100, 3)}%` }]} />
                              </View>
                              <Text style={styles.monthLabel}>{item.month.slice(5)}/{item.month.slice(2, 4)}</Text>
                              <Text style={styles.monthCount}>{item.bags_sold} çanta</Text>
                            </View>
                          );
                        })}
                      </View>
                    )}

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
              </ScrollView>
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
  railTabCompact: { minHeight: 56, flexDirection: 'column', gap: 2 },
  railTabActive: { backgroundColor: '#E8EFE6' },
  railLabel: { flex: 1, color: theme.COLORS.textSecondary, fontWeight: '600' },
  railLabelCompact: { width: '100%', color: theme.COLORS.textSecondary, fontSize: 10, lineHeight: 12, fontWeight: '600', textAlign: 'center' },
  railLabelActive: { color: theme.COLORS.primary },
  logout: { marginTop: 'auto', width: '82%', minHeight: 48, borderRadius: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  logoutCompact: { minHeight: 56, flexDirection: 'column', gap: 2 },
  logoutText: { color: theme.COLORS.error, fontWeight: '700' },
  logoutCompactText: { color: theme.COLORS.error, fontSize: 10, lineHeight: 12, fontWeight: '700' },
  content: { flex: 1, minWidth: 0 },
  header: { minHeight: 92, backgroundColor: '#FFFFFF', borderBottomWidth: 1, borderBottomColor: '#E4E7DF', paddingHorizontal: 24, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  headerCompact: { minHeight: 0, paddingHorizontal: 16, paddingVertical: 14, flexDirection: 'column', alignItems: 'stretch', gap: 10 },
  eyebrow: { fontSize: 10, letterSpacing: 1.2, color: theme.COLORS.textSecondary, fontWeight: '800', marginBottom: 3 },
  title: { fontSize: 24, color: theme.COLORS.text, fontWeight: '800' },
  search: { width: Platform.OS === 'web' ? 260 : 150, height: 42, borderRadius: 12, borderWidth: 1, borderColor: '#DDE2D8', backgroundColor: '#FAFBF8', paddingHorizontal: 12, color: theme.COLORS.text },
  searchCompact: { width: 'auto', flex: 1, minWidth: 0 },
  searchGroup: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  searchGroupCompact: { width: '100%' },
  searchButton: { width: 42, height: 42, borderRadius: 12, borderWidth: 1, borderColor: '#DDE2D8', backgroundColor: '#FAFBF8', alignItems: 'center', justifyContent: 'center' },
  loader: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  scroll: { padding: 20, gap: 16 },
  metricGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  metricCard: { minWidth: 120, flexGrow: 1, backgroundColor: '#FFFFFF', borderRadius: 14, borderWidth: 1, borderColor: '#E4E7DF', padding: 16 },
  metricValue: { fontSize: 24, fontWeight: '800', color: theme.COLORS.primary, marginBottom: 4 },
  metricLabel: { color: theme.COLORS.textSecondary, fontSize: 12, fontWeight: '600' },
  sectionCard: { backgroundColor: '#FFFFFF', borderRadius: 14, borderWidth: 1, borderColor: '#E4E7DF', overflow: 'hidden' },
  sectionTitle: { fontSize: 16, fontWeight: '800', color: theme.COLORS.text, padding: 16, borderBottomWidth: 1, borderBottomColor: '#EEF0EA' },
  overviewListHint: { color: theme.COLORS.textSecondary, fontSize: 12, paddingHorizontal: 16, paddingTop: 12 },
  overviewListLink: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, borderTopWidth: 1, borderTopColor: '#EEF0EA' },
  emptyText: { color: theme.COLORS.textSecondary, padding: 16, textAlign: 'center' },
  row: { minHeight: 72, padding: 12, flexDirection: 'row', alignItems: 'center', gap: 12, borderBottomWidth: 1, borderBottomColor: '#EEF0EA' },
  rowIcon: { width: 40, height: 40, borderRadius: 12, backgroundColor: '#EDF3EA', alignItems: 'center', justifyContent: 'center' },
  rowTitle: { fontSize: 14, fontWeight: '800', color: theme.COLORS.text, marginBottom: 3 },
  rowMeta: { fontSize: 12, color: theme.COLORS.textSecondary },
  statusPill: { color: theme.COLORS.primary, backgroundColor: '#EDF3EA', paddingHorizontal: 9, paddingVertical: 5, borderRadius: 12, overflow: 'hidden', fontSize: 11, fontWeight: '700' },
  statusPending: { color: '#8A5B12', backgroundColor: '#FFF1CF' },
  statusRejected: { color: theme.COLORS.error, backgroundColor: '#FDEAE7' },
  statusResolved: { color: theme.COLORS.primary, backgroundColor: '#E4F2E6' },
  inlineStats: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 6 },
  inlineStat: { fontSize: 11, color: theme.COLORS.textSecondary },
  avatar: { width: 40, height: 40, borderRadius: 20, backgroundColor: '#E8EFE6', alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: theme.COLORS.primary, fontWeight: '800', fontSize: 12 },
  actionRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  smallButton: { width: 38, height: 38, borderRadius: 10, borderWidth: 1, borderColor: '#DEE4DA', alignItems: 'center', justifyContent: 'center' },
  dangerButton: { backgroundColor: '#FFF2EF', borderColor: '#F5C9C3' },
  complaintHelp: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, padding: 12, backgroundColor: '#F3F6F0', borderBottomWidth: 1, borderBottomColor: '#EEF0EA' },
  complaintHelpText: { flex: 1, fontSize: 12, lineHeight: 17, color: theme.COLORS.textSecondary },
  complaintHeaderRow: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8 },
  complaintSubject: { flex: 1 },
  complaintMessage: { marginTop: 8, fontSize: 13, color: theme.COLORS.text, lineHeight: 19 },
  complaintAdminNote: { marginTop: 6, fontSize: 12, color: theme.COLORS.textSecondary, lineHeight: 17 },
  resolveButton: { backgroundColor: theme.COLORS.primary, borderRadius: 10, paddingHorizontal: 10, height: 36, justifyContent: 'center', marginTop: 10 },
  resolveText: { color: '#fff', fontWeight: '700', fontSize: 12 },
  reviewButton: { borderWidth: 1, borderColor: theme.COLORS.border, borderRadius: 10, paddingHorizontal: 10, height: 36, justifyContent: 'center', marginTop: 10 },
  reviewText: { color: theme.COLORS.primary, fontWeight: '700', fontSize: 12 },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(24,38,29,0.38)', alignItems: 'center', justifyContent: 'center', padding: 16 },
  modalCard: { width: '100%', maxWidth: 480, maxHeight: '90%', backgroundColor: '#FFFFFF', borderRadius: 18, padding: 20 },
  userActionsHint: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 12, backgroundColor: '#F3F6F0', borderBottomWidth: 1, borderBottomColor: '#EEF0EA' },
  userActionsHintText: { flex: 1, fontSize: 12, lineHeight: 17, color: theme.COLORS.textSecondary },
  bulkUserActions: { padding: 12, gap: 10, borderBottomWidth: 1, borderBottomColor: '#EEF0EA' },
  selectVisibleButton: { minHeight: 40, flexDirection: 'row', alignItems: 'center', gap: 8 },
  selectVisibleText: { color: theme.COLORS.primary, fontSize: 12, fontWeight: '700' },
  bulkSelectedRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  bulkSelectedText: { color: theme.COLORS.text, fontSize: 12, fontWeight: '700' },
  bulkPasswordButton: { minHeight: 40, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingHorizontal: 12, borderRadius: 10, backgroundColor: theme.COLORS.primary },
  bulkPasswordButtonText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
  clearSelectionButton: { minHeight: 40, justifyContent: 'center', paddingHorizontal: 8 },
  clearSelectionText: { color: theme.COLORS.textSecondary, fontSize: 12, fontWeight: '700' },
  userSelectButton: { width: 30, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  accountFilters: { padding: 12, gap: 8, borderBottomWidth: 1, borderBottomColor: '#EEF0EA' },
  complaintFilters: { padding: 12, gap: 8, borderBottomWidth: 1, borderBottomColor: '#EEF0EA' },
  filterLabel: { fontSize: 12, fontWeight: '700', color: theme.COLORS.textSecondary },
  pagination: { minHeight: 60, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, borderTopWidth: 1, borderTopColor: '#EEF0EA' },
  paginationText: { color: theme.COLORS.textSecondary, fontSize: 12 },
  paginationActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  pageButton: { width: 40, height: 40, borderRadius: 10, borderWidth: 1, borderColor: '#DEE4DA', alignItems: 'center', justifyContent: 'center' },
  rejectComplaintButton: { minHeight: 36, paddingHorizontal: 10, borderRadius: 10, borderWidth: 1, borderColor: '#F1BDB6', justifyContent: 'center', marginTop: 10 },
  rejectComplaintText: { color: theme.COLORS.error, fontWeight: '700', fontSize: 12 },
  complaintTargetCard: { marginTop: 10, padding: 10, gap: 7, borderRadius: 10, backgroundColor: '#F3F6F0' },
  complaintTargetRow: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  complaintTargetLabel: { width: 44, fontSize: 11, fontWeight: '700', color: theme.COLORS.textSecondary },
  complaintTargetName: { flex: 1, fontSize: 12, fontWeight: '700', color: theme.COLORS.text },
  fieldLabel: { marginTop: 12, fontSize: 12, fontWeight: '700', color: theme.COLORS.textSecondary },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 },
  chip: { minHeight: 40, paddingHorizontal: 16, borderRadius: 20, borderWidth: 1, borderColor: theme.COLORS.border, alignItems: 'center', justifyContent: 'center' },
  chipActive: { backgroundColor: theme.COLORS.primary, borderColor: theme.COLORS.primary },
  chipText: { color: theme.COLORS.text, fontWeight: '700' },
  chipTextActive: { color: '#FFFFFF' },
  formTextArea: { height: 80, paddingTop: 12, textAlignVertical: 'top' },
  coordRow: { flexDirection: 'row', gap: 10 },
  chartTitle: { marginTop: 18, marginBottom: 8, fontSize: 13, fontWeight: '800', color: theme.COLORS.text },
  chartEmpty: { color: theme.COLORS.textSecondary, fontSize: 12 },
  barRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8 },
  barLabel: { width: 52, fontSize: 12, fontWeight: '700', color: theme.COLORS.text },
  barTrack: { flex: 1, height: 10, borderRadius: 5, backgroundColor: '#EDF3EA', overflow: 'hidden' },
  barFill: { height: '100%', borderRadius: 5, backgroundColor: theme.COLORS.primary },
  barValue: { minWidth: 86, textAlign: 'right', fontSize: 11, color: theme.COLORS.textSecondary },
  monthChart: { flexDirection: 'row', gap: 6, alignItems: 'flex-end' },
  monthCol: { flex: 1, alignItems: 'center' },
  monthValue: { fontSize: 9, color: theme.COLORS.textSecondary, height: 14 },
  monthTrack: { width: '100%', height: 90, justifyContent: 'flex-end', borderRadius: 6, backgroundColor: '#F1F4EE', overflow: 'hidden' },
  monthBar: { width: '100%', backgroundColor: theme.COLORS.primary, borderRadius: 6 },
  monthLabel: { marginTop: 4, fontSize: 10, fontWeight: '700', color: theme.COLORS.text },
  monthCount: { fontSize: 9, color: theme.COLORS.textSecondary },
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
