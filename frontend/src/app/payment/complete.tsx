import React, { useEffect, useState } from 'react';
import { ActivityIndicator, SafeAreaView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { COLORS } from '../../constants/theme';
import { paymentService, type PaymentStatus } from '../../services/payment.service';

const getMessage = (status: PaymentStatus): { title: string; detail: string } => {
  if (status.status === 'paid') {
    return { title: 'Ödeme tamamlandı', detail: 'Rezervasyonun oluşturuldu.' };
  }
  if (status.status === 'expired' && status.refund_status === 'refunded') {
    return { title: 'Ödeme iade edildi', detail: 'Ödeme rezervasyon süresi dolduktan sonra tamamlandığı için tutar iade edildi.' };
  }
  if (status.status === 'expired' && (status.refund_status === 'pending' || status.refund_status === 'unknown')) {
    return { title: 'İade kontrol ediliyor', detail: 'Ödeme geç ulaştı. İade sonucu kontrol ediliyor; lütfen daha sonra tekrar kontrol edin.' };
  }
  if (status.status === 'expired' && status.refund_status === 'failed') {
    return { title: 'İade tamamlanamadı', detail: 'Ödeme geç ulaştı ancak iade tamamlanamadı. Lütfen destek ekibiyle iletişime geçin.' };
  }
  return { title: 'Ödeme tamamlanmadı', detail: 'Rezervasyon oluşturulmadı. İstersen tekrar deneyebilirsin.' };
};

export default function PaymentCompleteRoute() {
  const router = useRouter();
  const { token } = useLocalSearchParams<{ token?: string | string[] }>();
  const paymentToken = Array.isArray(token) ? token[0] : token;
  const [status, setStatus] = useState<PaymentStatus | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    if (!paymentToken) {
      return () => { active = false; };
    }
    paymentService.waitForTokenResult(paymentToken)
      .then((result) => {
        if (active) setStatus(result);
      })
      .catch((reason: unknown) => {
        if (active) setError(reason instanceof Error ? reason.message : 'Ödeme sonucu alınamadı.');
      });
    return () => { active = false; };
  }, [paymentToken]);

  const message = status ? getMessage(status) : null;
  const errorMessage = paymentToken ? error : 'Ödeme bilgisi bulunamadı.';

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.content}>
        {!message && !errorMessage ? <ActivityIndicator size="large" color={COLORS.primary} /> : null}
        <Text style={styles.title}>{message?.title ?? (errorMessage ? 'Ödeme durumu alınamadı' : 'Ödeme doğrulanıyor')}</Text>
        <Text style={styles.detail}>{message?.detail ?? errorMessage ?? 'Lütfen bu sayfayı kapatmadan bekle.'}</Text>
        {(message || errorMessage) ? (
          <TouchableOpacity
            style={styles.button}
            accessibilityRole="button"
            onPress={() => router.replace('/(main)/reservations')}
          >
            <Text style={styles.buttonText}>Rezervasyonlarıma dön</Text>
          </TouchableOpacity>
        ) : null}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background, justifyContent: 'center', padding: 24 },
  content: { alignItems: 'center', maxWidth: 480, width: '100%', alignSelf: 'center', gap: 14 },
  title: { color: COLORS.text, fontSize: 24, fontWeight: '700', textAlign: 'center' },
  detail: { color: COLORS.textSecondary, fontSize: 16, lineHeight: 24, textAlign: 'center' },
  button: { marginTop: 10, borderRadius: 12, backgroundColor: COLORS.primary, paddingHorizontal: 20, paddingVertical: 14 },
  buttonText: { color: '#FFFFFF', fontWeight: '700' },
});
