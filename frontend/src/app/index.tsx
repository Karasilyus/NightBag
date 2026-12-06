import { useEffect } from 'react';
import { useLocalSearchParams, useRouter } from 'expo-router';
import WelcomeScreen from '../screens/WelcomeScreen';
import ExpoScreen from '../navigation/ExpoScreen';
import { showAlert } from '../utils/notify';

const PAYMENT_MESSAGES: Record<string, { title: string; detail: string }> = {
  success: { title: 'Ödeme başarılı', detail: 'Rezervasyonun oluşturuldu.' },
  failed: { title: 'Ödeme tamamlanamadı', detail: 'Rezervasyon oluşturulmadı. İstersen tekrar deneyebilirsin.' },
  refunded: { title: 'Ödeme iade edildi', detail: 'Rezervasyon oluşturulamadığı için tutar iade edildi.' },
  refund_pending: { title: 'İade kontrol ediliyor', detail: 'Ödemen geç ulaştı. İade sonucu kontrol ediliyor; lütfen daha sonra tekrar kontrol et.' },
  refund_failed: { title: 'İade tamamlanamadı', detail: 'Ödemen geç ulaştı ancak iade tamamlanamadı. Lütfen destek ekibiyle iletişime geç.' },
};

export default function IndexRoute() {
  const router = useRouter();
  const { status, token } = useLocalSearchParams<{ status?: string | string[]; token?: string | string[] }>();
  const paymentStatus = Array.isArray(status) ? status[0] : status;
  const hasPaymentToken = Boolean(Array.isArray(token) ? token[0] : token);
  const message = hasPaymentToken && paymentStatus ? PAYMENT_MESSAGES[paymentStatus] : undefined;

  useEffect(() => {
    if (!message) return;
    showAlert(message.title, message.detail);
    router.replace(paymentStatus === 'success' ? '/(main)/reservations' : '/');
  }, [message, paymentStatus, router]);

  return <ExpoScreen screen={WelcomeScreen} />;
}
