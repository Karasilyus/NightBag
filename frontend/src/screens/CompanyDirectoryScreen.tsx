import React, { useCallback, useState } from 'react';
import { ActivityIndicator, Image, Modal, Pressable, SafeAreaView, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import theme from '../constants/theme';
import { companyService } from '../services/company.service';
import type { Company } from '../services/company.service';
import type { LegacyNavigation } from '../navigation/ExpoScreen';

type SortBy = 'name' | 'rating' | 'review_count';

const sortOptions: { value: SortBy; label: string; description: string }[] = [
  { value: 'name', label: 'İsme göre', description: 'A’dan Z’ye sırala' },
  { value: 'rating', label: 'Puana göre', description: 'En yüksek ortalama puan önce' },
  { value: 'review_count', label: 'Yorum sayısına göre', description: 'En çok yorum alan önce' },
];

export default function CompanyDirectoryScreen({ navigation }: { navigation: LegacyNavigation }) {
  const [companies, setCompanies] = useState<Company[]>([]);
  const [query, setQuery] = useState('');
  const [sortBy, setSortBy] = useState<SortBy>('name');
  const [sortMenuVisible, setSortMenuVisible] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  useFocusEffect(useCallback(() => {
    let active = true;
    companyService.list().then((items) => { if (active) { setCompanies(items); setError(''); } })
      .catch(() => { if (active) setError('İşletmeler yüklenemedi.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [retry]));
  const items = companies
    .filter((company) => `${company.name} ${company.address} ${company.district}`
      .toLocaleLowerCase('tr-TR')
      .includes(query.trim().toLocaleLowerCase('tr-TR')))
    .sort((a, b) => {
      if (sortBy === 'rating') {
        return b.rating - a.rating || b.review_count - a.review_count || a.name.localeCompare(b.name, 'tr');
      }
      if (sortBy === 'review_count') {
        return b.review_count - a.review_count || b.rating - a.rating || a.name.localeCompare(b.name, 'tr');
      }
      return a.name.localeCompare(b.name, 'tr');
    });
  const selectedSort = sortOptions.find((option) => option.value === sortBy) ?? sortOptions[0];
  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.content}>
        <TouchableOpacity onPress={() => navigation.goBack()}><Text style={styles.link}>‹ Geri</Text></TouchableOpacity>
        <Text style={styles.title}>İşletmeler</Text>
        <View style={styles.searchControls}>
          <TextInput
            style={styles.input}
            placeholder="İşletme veya adres ara"
            placeholderTextColor={theme.COLORS.textSecondary}
            value={query}
            onChangeText={setQuery}
            accessibilityLabel="İşletme veya adres ara"
          />
          <TouchableOpacity
            style={styles.sortButton}
            onPress={() => setSortMenuVisible(true)}
            accessibilityRole="button"
            accessibilityLabel={`Sıralama: ${selectedSort.label}`}
            accessibilityHint="Sıralama seçeneklerini açar"
          >
            <Ionicons name="swap-vertical-outline" size={18} color={theme.COLORS.primary} />
            <Text style={styles.sortButtonText}>Sırala</Text>
            <Ionicons name="chevron-down" size={14} color={theme.COLORS.primary} />
          </TouchableOpacity>
        </View>
        <Text style={styles.sortSummary}>{selectedSort.label}</Text>
        {loading ? <ActivityIndicator /> : error ? (
          <TouchableOpacity onPress={() => { setLoading(true); setError(''); setRetry(retry + 1); }}><Text>{error} Tekrar dene</Text></TouchableOpacity>
        ) : items.length === 0 ? <Text>İşletme bulunamadı.</Text> : items.map((item) => (
          <TouchableOpacity key={item.id} style={styles.card} onPress={() => navigation.navigate('CompanyDetails', { businessId: item.id })}>
            {item.photo_url ? (
              <Image source={{ uri: item.photo_url }} style={styles.companyPhoto} accessibilityLabel={`${item.name} profil fotoğrafı`} />
            ) : (
              <View style={styles.companyPhotoFallback} accessible={false}>
                <Ionicons name="storefront-outline" size={25} color={theme.COLORS.primary} />
              </View>
            )}
            <View style={styles.companyInfo}>
              <Text style={styles.name}>{item.name}</Text>
              <Text style={styles.address} numberOfLines={2}>{item.address}</Text>
              <View style={styles.rating}>
                <Ionicons name="star" size={15} color="#FFB800" />
                <Text style={styles.ratingText}>
                  {item.review_count ? item.rating.toFixed(1) : 'Yeni'} · {item.review_count} yorum
                </Text>
              </View>
            </View>
            <Ionicons name="chevron-forward" size={20} color={theme.COLORS.textSecondary} />
          </TouchableOpacity>
        ))}
      </ScrollView>
      <Modal
        visible={sortMenuVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setSortMenuVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setSortMenuVisible(false)} accessibilityLabel="Sıralama menüsünü kapat" />
          <View style={styles.sortSheet}>
            <View style={styles.sheetHandle} />
            <Text style={styles.sheetTitle}>İşletmeleri sırala</Text>
            {sortOptions.map((option) => {
              const isSelected = sortBy === option.value;
              return (
                <TouchableOpacity
                  key={option.value}
                  style={styles.sortOption}
                  onPress={() => {
                    setSortBy(option.value);
                    setSortMenuVisible(false);
                  }}
                  accessibilityRole="button"
                  accessibilityState={{ selected: isSelected }}
                >
                  <View style={styles.sortOptionText}>
                    <Text style={styles.sortOptionLabel}>{option.label}</Text>
                    <Text style={styles.sortOptionDescription}>{option.description}</Text>
                  </View>
                  <Ionicons
                    name={isSelected ? 'radio-button-on' : 'radio-button-off'}
                    size={21}
                    color={isSelected ? theme.COLORS.primary : theme.COLORS.textSecondary}
                  />
                </TouchableOpacity>
              );
            })}
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}
const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.COLORS.background },
  content: { padding: 20, gap: 14 },
  title: { ...theme.FONTS.h1, color: theme.COLORS.text },
  link: { color: theme.COLORS.primary, fontWeight: '700', paddingVertical: 8 },
  searchControls: { flexDirection: 'row', alignItems: 'center', gap: theme.SIZES.s },
  input: { flex: 1, minHeight: 46, paddingHorizontal: 12, borderWidth: 1, borderColor: theme.COLORS.border, borderRadius: 10, backgroundColor: theme.COLORS.card, color: theme.COLORS.text },
  sortButton: { minHeight: 46, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, paddingHorizontal: 10, borderWidth: 1, borderColor: theme.COLORS.border, borderRadius: 10, backgroundColor: theme.COLORS.card },
  sortButtonText: { ...theme.FONTS.caption, fontWeight: '700', color: theme.COLORS.primary },
  sortSummary: { ...theme.FONTS.caption, color: theme.COLORS.textSecondary, marginTop: -theme.SIZES.s },
  card: { flexDirection: 'row', alignItems: 'center', gap: theme.SIZES.s, padding: 14, backgroundColor: theme.COLORS.card, borderRadius: theme.SIZES.cardRadius, borderWidth: 1, borderColor: theme.COLORS.border },
  companyPhoto: { width: 64, height: 64, borderRadius: 14, backgroundColor: theme.COLORS.tagBackground },
  companyPhotoFallback: { width: 64, height: 64, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.COLORS.tagBackground },
  companyInfo: { flex: 1, gap: 4 },
  name: { ...theme.FONTS.h3, color: theme.COLORS.text },
  address: { ...theme.FONTS.caption, color: theme.COLORS.textSecondary },
  rating: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  ratingText: { ...theme.FONTS.caption, color: theme.COLORS.text },
  modalOverlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.35)' },
  sortSheet: { paddingHorizontal: theme.SIZES.m, paddingTop: theme.SIZES.s, paddingBottom: theme.SIZES.xl, borderTopLeftRadius: theme.SIZES.cardRadius, borderTopRightRadius: theme.SIZES.cardRadius, backgroundColor: theme.COLORS.card },
  sheetHandle: { width: 38, height: 4, alignSelf: 'center', borderRadius: 2, backgroundColor: theme.COLORS.border, marginBottom: theme.SIZES.m },
  sheetTitle: { ...theme.FONTS.h3, color: theme.COLORS.text, marginBottom: theme.SIZES.s },
  sortOption: { minHeight: 62, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: theme.SIZES.s, borderTopWidth: 1, borderTopColor: theme.COLORS.border },
  sortOptionText: { flex: 1, gap: 2 },
  sortOptionLabel: { ...theme.FONTS.body2, fontWeight: '700', color: theme.COLORS.text },
  sortOptionDescription: { ...theme.FONTS.caption, color: theme.COLORS.textSecondary },
});
