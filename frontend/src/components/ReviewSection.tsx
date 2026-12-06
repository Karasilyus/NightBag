import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Text, TextInput, TouchableOpacity, View, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import theme from '../constants/theme';
import { reviewsService } from '../services/reviews.service';
import type { Review, ReviewList, ReviewTarget } from '../services/reviews.service';

interface ReviewSectionProps {
  target: ReviewTarget;
  targetId: string;
  title: string;
  initialRating?: number;
  initialReviewCount?: number;
}

const ReviewSection = ({
  target,
  targetId,
  title,
  initialRating = 0,
  initialReviewCount = 0,
}: ReviewSectionProps) => {
  const [reviewList, setReviewList] = useState<ReviewList>({
    reviews: [],
    rating: initialRating,
    review_count: initialReviewCount,
  });
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
  const [expanded, setExpanded] = useState(false);
  const [reportId, setReportId] = useState('');
  const [reportMessage, setReportMessage] = useState('');
  const [reportFeedback, setReportFeedback] = useState('');
  const [reporting, setReporting] = useState(false);

  useEffect(() => {
    let active = true;
    reviewsService.list(target, targetId)
      .then((result) => {
        if (active) setReviewList(result);
      })
      .catch((error) => {
        console.error('Yorumlar yüklenemedi:', error);
        if (active) setErrorMessage('Yorumlar yüklenemedi.');
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => { active = false; };
  }, [target, targetId]);

  const submitReview = async () => {
    setErrorMessage('');
    setSuccessMessage('');
    if (!comment.trim()) {
      setErrorMessage('Lütfen yorumunu yaz.');
      return;
    }
    setIsSubmitting(true);
    try {
      await reviewsService.submit(target, targetId, rating, comment.trim());
      setComment('');
      setSuccessMessage('Değerlendirmen kaydedildi.');
      try {
        setReviewList(await reviewsService.list(target, targetId));
      } catch (error) {
        console.error('Değerlendirme kaydedildi ancak yorumlar yenilenemedi:', error);
        setErrorMessage('Değerlendirmen kaydedildi ancak yorum listesi yenilenemedi.');
      }
    } catch (error: any) {
      console.error('Değerlendirme gönderilemedi:', error);
      setErrorMessage(
        error.response?.data?.error
        || 'Değerlendirme gönderilemedi. Giriş yapıp çantayı teslim aldıktan sonra tekrar dene.',
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const reportReview = async () => {
    const message = reportMessage.trim();
    if (message.length < 10 || message.length > 1000) {
      setReportFeedback('Bildirim 10 ile 1000 karakter arasında olmalı.');
      return;
    }
    setReporting(true);
    try {
      await reviewsService.report(reportId, message);
      setReportId('');
      setReportMessage('');
      setReportFeedback('Bildirim gönderildi.');
    } catch (error: any) {
      setReportFeedback(error.response?.data?.error || 'Bildirim gönderilemedi. Giriş yapıp tekrar dene.');
    } finally { setReporting(false); }
  };

  return (
    <View style={styles.section}>
      <View style={styles.heading}>
        <Text style={styles.title}>{title}</Text>
        <View style={styles.summary}>
          <Ionicons name="star" size={16} color="#FFB800" />
          <Text style={styles.summaryText}>
            {reviewList.rating > 0 ? reviewList.rating.toFixed(1) : 'Yeni'} · {reviewList.review_count} yorum
          </Text>
        </View>
      </View>

      <View style={styles.form}>
        <Text style={styles.formTitle}>Değerlendirmen</Text>
        <View style={styles.stars} accessibilityLabel={`${rating} yıldız seçildi`}>
          {[1, 2, 3, 4, 5].map((value) => (
            <TouchableOpacity
              key={value}
              onPress={() => setRating(value)}
              accessibilityRole="button"
              accessibilityLabel={`${value} yıldız`}
              accessibilityState={{ selected: rating === value }}
              style={styles.starButton}
            >
              <Ionicons name={value <= rating ? 'star' : 'star-outline'} size={28} color="#FFB800" />
            </TouchableOpacity>
          ))}
        </View>
        <TextInput
          style={styles.input}
          value={comment}
          onChangeText={setComment}
          placeholder="Deneyimini paylaş"
          placeholderTextColor={theme.COLORS.textSecondary}
          multiline
          maxLength={1000}
          textAlignVertical="top"
          accessibilityLabel={`${title} yorumu`}
        />
        <TouchableOpacity
          style={[styles.submitButton, isSubmitting && styles.disabled]}
          onPress={submitReview}
          disabled={isSubmitting}
          accessibilityRole="button"
        >
          {isSubmitting
            ? <ActivityIndicator color={theme.COLORS.card} />
            : <Text style={styles.submitText}>Yorum ve puan gönder</Text>}
        </TouchableOpacity>
        <Text style={styles.eligibilityHint}>Yorum yapmak için bu işletmeden çanta alıp teslim almış olmalısın.</Text>
        {!!errorMessage && <Text style={styles.error}>{errorMessage}</Text>}
        {!!successMessage && <Text style={styles.success}>{successMessage}</Text>}
      </View>

      {isLoading ? (
        <ActivityIndicator style={styles.loader} color={theme.COLORS.primary} />
      ) : reviewList.reviews.length > 0 ? (
        (expanded ? reviewList.reviews : reviewList.reviews.slice(0, 5)).map((review: Review) => (
          <View key={review.id} style={styles.reviewCard}>
            <View style={styles.reviewHeading}>
              <Text style={styles.reviewer}>{review.reviewer_name}</Text>
              <View style={styles.reviewRating}>
                <Ionicons name="star" size={14} color="#FFB800" />
                <Text style={styles.reviewRatingText}>{review.rating}</Text>
              </View>
            </View>
            <Text style={styles.reviewComment}>{review.comment}</Text>
            <Text style={styles.reviewDate}>{new Date(review.created_at).toLocaleDateString('tr-TR')}</Text>
            {target === 'business' && (
              <TouchableOpacity onPress={() => { setReportId(review.id); setReportMessage(''); setReportFeedback(''); }} accessibilityRole="button">
                <Text style={styles.success}>Yorumu bildir</Text>
              </TouchableOpacity>
            )}
            {reportId === review.id && (
              <View>
                <TextInput style={styles.input} value={reportMessage} onChangeText={setReportMessage}
                  placeholder="Bildirim nedenini açıkla" multiline maxLength={1000} />
                <TouchableOpacity onPress={reportReview} disabled={reporting} accessibilityRole="button">
                  <Text style={styles.success}>{reporting ? 'Gönderiliyor...' : 'Bildirimi gönder'}</Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={() => { setReportId(''); setReportFeedback(''); }}>
                  <Text style={styles.reviewDate}>Vazgeç</Text>
                </TouchableOpacity>
              </View>
            )}
          </View>
        ))
      ) : (
        <Text style={styles.empty}>Henüz yorum yok.</Text>
      )}
      {!isLoading && reviewList.reviews.length > 5 && (
        <TouchableOpacity onPress={() => setExpanded(!expanded)} accessibilityRole="button" accessibilityState={{ expanded }}>
          <Text style={styles.success}>{expanded ? 'Daha az göster' : `Tüm yorumları göster (${reviewList.reviews.length})`}</Text>
        </TouchableOpacity>
      )}
      {!!reportFeedback && <Text style={styles.error}>{reportFeedback}</Text>}
    </View>
  );
};

const styles = StyleSheet.create({
  section: { marginTop: theme.SIZES.xl },
  heading: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: theme.SIZES.s, marginBottom: theme.SIZES.m },
  title: { ...theme.FONTS.h3, color: theme.COLORS.text },
  summary: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  summaryText: { ...theme.FONTS.caption, color: theme.COLORS.textSecondary },
  form: { padding: theme.SIZES.m, borderRadius: theme.SIZES.cardRadius, backgroundColor: theme.COLORS.background, marginBottom: theme.SIZES.m },
  formTitle: { ...theme.FONTS.body2, fontWeight: '700', color: theme.COLORS.text },
  stars: { flexDirection: 'row', gap: theme.SIZES.xs, marginVertical: theme.SIZES.s },
  starButton: { minWidth: 40, minHeight: 40, alignItems: 'center', justifyContent: 'center' },
  input: { minHeight: 84, padding: theme.SIZES.m, borderRadius: theme.SIZES.radius, borderWidth: 1, borderColor: theme.COLORS.border, backgroundColor: theme.COLORS.card, color: theme.COLORS.text, textAlignVertical: 'top' },
  submitButton: { minHeight: 46, alignItems: 'center', justifyContent: 'center', borderRadius: theme.SIZES.buttonRadius, backgroundColor: theme.COLORS.primary, marginTop: theme.SIZES.s },
  disabled: { opacity: 0.6 },
  submitText: { ...theme.FONTS.body2, fontWeight: '700', color: theme.COLORS.card },
  eligibilityHint: { ...theme.FONTS.caption, color: theme.COLORS.textSecondary, marginTop: theme.SIZES.s },
  error: { ...theme.FONTS.caption, color: theme.COLORS.error, marginTop: theme.SIZES.s },
  success: { ...theme.FONTS.caption, color: theme.COLORS.primary, marginTop: theme.SIZES.s },
  loader: { marginVertical: theme.SIZES.m },
  reviewCard: { padding: theme.SIZES.m, marginBottom: theme.SIZES.s, borderRadius: theme.SIZES.radius, backgroundColor: theme.COLORS.background },
  reviewHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  reviewer: { ...theme.FONTS.body2, fontWeight: '700', color: theme.COLORS.text },
  reviewRating: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  reviewRatingText: { ...theme.FONTS.caption, fontWeight: '700', color: theme.COLORS.text },
  reviewComment: { ...theme.FONTS.body2, color: theme.COLORS.text, marginTop: theme.SIZES.s },
  reviewDate: { ...theme.FONTS.caption, color: theme.COLORS.textSecondary, marginTop: theme.SIZES.s },
  empty: { ...theme.FONTS.body2, color: theme.COLORS.textSecondary, paddingVertical: theme.SIZES.s },
});

export default ReviewSection;
