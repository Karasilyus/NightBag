import React, { useEffect, useState } from 'react';
import { ActivityIndicator, SafeAreaView, ScrollView, StyleSheet, Text, TouchableOpacity } from 'react-native';
import theme from '../constants/theme';
import ReviewSection from '../components/ReviewSection';
import { companyService, Company } from '../services/company.service';

export default function CompanyDetailScreen({ route, navigation }: any) {
  const id = route.params.businessId as string;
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
            <Text style={styles.title}>{company.name}</Text>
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
});
