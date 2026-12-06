import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Image, SafeAreaView, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import theme from '../constants/theme';
import ReviewSection from '../components/ReviewSection';
import { companyService, Company } from '../services/company.service';
import type { LegacyNavigation, LegacyRoute } from '../navigation/ExpoScreen';

export default function CompanyDetailScreen({ route, navigation }: { navigation: LegacyNavigation; route: LegacyRoute }) {
  const id = typeof route.params.businessId === 'string' ? route.params.businessId : '';
  const [company, setCompany] = useState<Company | null>(null);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let active = true;
    companyService.get(id).then((value) => { if (active) { setCompany(value); setError(''); } })
      .catch(() => { if (active) setError('İşletme yüklenemedi.'); });
    return () => { active = false; };
  }, [id, retry]);
  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.content}>
        <TouchableOpacity onPress={() => navigation.goBack()}><Text style={styles.link}>‹ Geri</Text></TouchableOpacity>
        {error ? <TouchableOpacity onPress={() => { setError(''); setRetry(retry + 1); }}><Text>{error} Tekrar dene</Text></TouchableOpacity>
          : !company ? <ActivityIndicator /> : <>
            <View style={styles.profileHeader}>
              {company.photo_url ? (
                <Image source={{ uri: company.photo_url }} style={styles.profilePhoto} accessibilityLabel={`${company.name} profil fotoğrafı`} />
              ) : (
                <View style={styles.profilePhotoFallback} accessible={false}>
                  <Ionicons name="storefront-outline" size={34} color={theme.COLORS.primary} />
                </View>
              )}
              <Text style={styles.title}>{company.name}</Text>
            </View>
            <Text>{company.address}</Text>
            {!!company.description && <Text>{company.description}</Text>}
            <ReviewSection target="business" targetId={id} title="İşletme yorumları" initialRating={company.rating} initialReviewCount={company.review_count} />
          </>}
      </ScrollView>
    </SafeAreaView>
  );
}
const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.COLORS.background },
  content: { padding: 20, paddingBottom: 60, gap: 10 },
  title: { ...theme.FONTS.h1, color: theme.COLORS.text },
  link: { color: theme.COLORS.primary, fontWeight: '700', paddingVertical: 8 },
  profileHeader: { flexDirection: 'row', alignItems: 'center', gap: theme.SIZES.m, marginTop: theme.SIZES.s },
  profilePhoto: { width: 88, height: 88, borderRadius: theme.SIZES.radius, backgroundColor: theme.COLORS.tagBackground },
  profilePhotoFallback: { width: 88, height: 88, alignItems: 'center', justifyContent: 'center', borderRadius: theme.SIZES.radius, backgroundColor: theme.COLORS.tagBackground },
});
