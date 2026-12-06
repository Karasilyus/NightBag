import React, { useCallback, useState } from 'react';
import { ActivityIndicator, SafeAreaView, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import theme from '../constants/theme';
import { companyService, Company } from '../services/company.service';

export default function CompanyDirectoryScreen({ navigation }: any) {
  const [companies, setCompanies] = useState<Company[]>([]);
  const [query, setQuery] = useState('');
  const [byRating, setByRating] = useState(false);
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
  const items = companies.filter((c) => `${c.name} ${c.address} ${c.district}`.toLocaleLowerCase('tr-TR').includes(query.trim().toLocaleLowerCase('tr-TR')));
  if (byRating) items.sort((a, b) => b.rating - a.rating || b.review_count - a.review_count || a.name.localeCompare(b.name, 'tr'));
  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.content}>
        <TouchableOpacity onPress={() => navigation.goBack()}><Text style={styles.link}>‹ Geri</Text></TouchableOpacity>
        <Text style={styles.title}>İşletmeler</Text>
        <TextInput style={styles.input} placeholder="İşletme veya adres ara" value={query} onChangeText={setQuery} />
        <TouchableOpacity onPress={() => setByRating(!byRating)} accessibilityRole="button">
          <Text style={styles.link}>Sıralama: {byRating ? 'İşletme puanı' : 'İsim'} ▾</Text>
        </TouchableOpacity>
        {loading ? <ActivityIndicator /> : error ? (
          <TouchableOpacity onPress={() => { setLoading(true); setError(''); setRetry(retry + 1); }}><Text>{error} Tekrar dene</Text></TouchableOpacity>
        ) : items.length === 0 ? <Text>İşletme bulunamadı.</Text> : items.map((item) => (
          <TouchableOpacity key={item.id} style={styles.card} onPress={() => navigation.navigate('CompanyDetails', { businessId: item.id })}>
            <Text style={styles.name}>{item.name}</Text>
            <Text>{item.address}</Text>
            <Text>★ {item.review_count ? item.rating.toFixed(1) : 'Yeni'} · {item.review_count} yorum</Text>
          </TouchableOpacity>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}
const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.COLORS.background },
  content: { padding: 20, gap: 14 },
  title: { ...theme.FONTS.h1, color: theme.COLORS.text },
  link: { color: theme.COLORS.primary, fontWeight: '700', paddingVertical: 8 },
  input: { padding: 12, borderWidth: 1, borderColor: theme.COLORS.border, borderRadius: 10, backgroundColor: theme.COLORS.card },
  card: { padding: 16, gap: 6, backgroundColor: theme.COLORS.card, borderRadius: 12 },
  name: { ...theme.FONTS.h3, color: theme.COLORS.text },
});
