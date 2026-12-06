import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, SafeAreaView, ScrollView, TouchableOpacity, TextInput, ActivityIndicator, Alert, KeyboardAvoidingView, Platform, Image } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import theme from '../constants/theme';
import { businessService } from '../services/business.service';
import { authService } from '../services/auth.service';
import { resolveMediaUrl } from '../services/api';
import { BUSINESS_CATEGORIES } from '../constants/businessCategories';
import type { LegacyNavigation, LegacyRoute } from '../navigation/ExpoScreen';

const QUANTITY_PRESETS = [1, 5, 10, 20];
type ListingField = 'originalPrice' | 'price' | 'quantity' | 'pickupDate' | 'pickupStart' | 'pickupEnd';

const CreateBagScreen = ({ route, navigation }: { navigation: LegacyNavigation; route: LegacyRoute }) => {
  const routeBusinessId = typeof route.params.businessId === 'string' ? route.params.businessId : undefined;
  const [loadedBusinessId, setLoadedBusinessId] = useState<string | undefined>();
  const [businessLoadError, setBusinessLoadError] = useState('');
  const [businessLoadAttempt, setBusinessLoadAttempt] = useState(0);
  const [activeCategory, setActiveCategory] = useState('Fırın');
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<ListingField, string>>>({});
  const [originalPrice, setOriginalPrice] = useState('350');
  const [price, setPrice] = useState('125');
  const [bagCount, setBagCount] = useState(12);
  const [pickupStart, setPickupStart] = useState('20:00');
  const [pickupEnd, setPickupEnd] = useState('21:00');
  const [pickupDayOffset, setPickupDayOffset] = useState(0);
  const [description, setDescription] = useState('Günün taze lezzetlerinden oluşan sürpriz seçki.');
  const [allergenNote, setAllergenNote] = useState('');
  const [selectedImage, setSelectedImage] = useState<ImagePicker.ImagePickerAsset | null>(null);
  const [businessPhotoUrl, setBusinessPhotoUrl] = useState<string | null>(null);
  const [isPickingPhoto, setIsPickingPhoto] = useState(false);
  const [isPublishing, setIsPublishing] = useState(false);
  const [approvalStatus, setApprovalStatus] = useState<'pending' | 'approved' | 'rejected' | undefined>();
  const parsedOriginalPrice = parseFloat(originalPrice.replace(',', '.')) || 0;
  const parsedPrice = parseFloat(price.replace(',', '.')) || 0;
  const discountPercent = parsedOriginalPrice > 0 && parsedPrice > 0
    ? Math.max(0, Math.round((1 - parsedPrice / parsedOriginalPrice) * 100))
    : 0;
  const businessId = routeBusinessId || loadedBusinessId;

  useEffect(() => {
    authService.getCurrentUser()
      .then((user) => setApprovalStatus(user?.business_approval_status))
      .catch((error) => console.error('İşletme onay durumu alınamadı:', error));
  }, []);

  useEffect(() => {
    let isCancelled = false;
    businessService.getMyBusiness()
      .then((business) => {
        if (isCancelled) return;
        setBusinessPhotoUrl(resolveMediaUrl(business.photo_url));
        if (!routeBusinessId) {
          setLoadedBusinessId(business.id);
          setBusinessLoadError('');
        }
      })
      .catch((error) => {
        console.error('İşletme profili yüklenemedi:', error);
        if (!isCancelled && !routeBusinessId) setBusinessLoadError('İşletme bilgisi yüklenemedi.');
      });

    return () => { isCancelled = true; };
  }, [routeBusinessId, businessLoadAttempt]);

  const pickBagPhoto = async () => {
    setIsPickingPhoto(true);
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [4, 3],
        quality: 0.8,
      });
      if (!result.canceled && result.assets[0]?.uri) {
        const image = result.assets[0];
        if (image.fileSize && image.fileSize > 5 * 1024 * 1024) {
          Alert.alert('Fotoğraf çok büyük', 'Fotoğraf 5 MB’tan küçük olmalı. Daha küçük bir JPEG veya PNG seçin.');
          return;
        }
        if (image.mimeType && !['image/jpeg', 'image/png'].includes(image.mimeType)) {
          Alert.alert('Desteklenmeyen fotoğraf', 'Yalnızca JPEG veya PNG fotoğrafları yükleyebilirsiniz.');
          return;
        }
        setSelectedImage(image);
      }
    } catch (error) {
      console.error('Çanta fotoğrafı seçilemedi:', error);
      Alert.alert('Fotoğraf seçilemedi', 'Lütfen tekrar deneyin.');
    } finally {
      setIsPickingPhoto(false);
    }
  };

  const getPickupDate = () => {
    const pickupDate = new Date();
    pickupDate.setDate(pickupDate.getDate() + pickupDayOffset);
    const year = pickupDate.getFullYear();
    const month = String(pickupDate.getMonth() + 1).padStart(2, '0');
    const day = String(pickupDate.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  };

  const selectedCategory = BUSINESS_CATEGORIES.find((category) => category.label === activeCategory)
    || BUSINESS_CATEGORIES[0];

  const updateValidatedField = (field: ListingField, value: string, update: (next: string) => void) => {
    update(value);
    setFieldErrors((current) => ({ ...current, [field]: undefined }));
  };

  const updateBagCount = (nextCount: number) => {
    setBagCount(Math.min(500, Math.max(1, nextCount)));
    setFieldErrors((current) => ({ ...current, quantity: undefined }));
  };

  const handlePublish = async () => {
    setFieldErrors({});
    if (approvalStatus === 'pending') {
      Alert.alert(
        'Onay bekleniyor',
        'İşletmeniz henüz onaylanmadı. Admin onayından sonra çanta yayınlayabilirsiniz.'
      );
      return;
    }
    if (approvalStatus === 'rejected') {
      Alert.alert(
        'Başvuru reddedildi',
        'İşletme kaydınız reddedildi. Çanta yayınlamak için kaydı yeniden inceletin.'
      );
      return;
    }
    if (!businessId) {
      Alert.alert('İşletme bulunamadı', businessLoadError || 'İlan yayımlamak için işletme bilgisi gerekli.');
      return;
    }

    const origVal = parseFloat(originalPrice.replace(',', '.'));
    const prVal = parseFloat(price.replace(',', '.'));

    const startFormatted = pickupStart.replace('.', ':').trim();
    const endFormatted = pickupEnd.replace('.', ':').trim();
    const timePattern = /^([01]\d|2[0-3]):[0-5]\d$/;
    const errors: Partial<Record<ListingField, string>> = {};
    if (!Number.isFinite(origVal) || origVal <= 0 || origVal > 99_999_999.99) {
      errors.originalPrice = 'Piyasa değeri 0’dan büyük ve 99.999.999,99 TL’den düşük olmalı.';
    }
    if (!Number.isFinite(prVal) || prVal <= 0 || prVal > origVal || prVal > 99_999_999.99) {
      errors.price = 'Çanta fiyatı 0’dan büyük, piyasa değerinden düşük ve 99.999.999,99 TL’den fazla olmamalı.';
    }
    if (!Number.isInteger(bagCount) || bagCount < 1 || bagCount > 500) {
      errors.quantity = '1 ile 500 arasında çanta adedi seçin.';
    }
    if (!timePattern.test(startFormatted)) {
      errors.pickupStart = 'Başlangıç saatini SS:DD biçiminde yazın (örn. 20:00).';
    }
    if (!timePattern.test(endFormatted)) {
      errors.pickupEnd = 'Bitiş saatini SS:DD biçiminde yazın (örn. 21:00).';
    }
    if (timePattern.test(startFormatted) && timePattern.test(endFormatted) && startFormatted >= endFormatted) {
      errors.pickupEnd = 'Teslim bitiş saati başlangıç saatinden sonra olmalı.';
    }
    if (
      pickupDayOffset === 0
      && timePattern.test(startFormatted)
      && startFormatted <= `${String(new Date().getHours()).padStart(2, '0')}:${String(new Date().getMinutes()).padStart(2, '0')}`
    ) {
      errors.pickupStart = 'Bugün için başlangıç saati şu andan ileri olmalı.';
    }
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      Alert.alert('Eksik veya hatalı bilgi', 'İşaretli alanları kontrol edip düzeltin.');
      return;
    }

    setIsPublishing(true);
    try {
      let photoUrl: string | undefined;
      if (selectedImage) {
        try {
          photoUrl = await businessService.uploadListingPhoto(selectedImage);
        } catch (error: any) {
          console.error('Çanta fotoğrafı yüklenemedi:', error);
          const serverMessage = error.response?.data?.error;
          Alert.alert(
            'Fotoğraf yüklenemedi',
            serverMessage
              ? `${serverMessage} JPEG veya PNG bir görsel deneyin, internet bağlantınızı kontrol edin ve yeniden yükleyin.`
              : 'Fotoğraf sunucuya aktarılamadı. JPEG veya PNG bir görsel deneyin, dosyanın boyutunu kontrol edip tekrar yükleyin.',
          );
          return;
        }
      }
      await businessService.createListing(businessId, {
        title: `${selectedCategory.label} sürpriz çantası`,
        category: selectedCategory.bagCategory,
        description: description.trim(),
        allergenNote: allergenNote.trim(),
        originalValue: origVal,
        price: prVal,
        quantity: bagCount,
        pickupDate: getPickupDate(),
        pickupStart: startFormatted,
        pickupEnd: endFormatted,
        photoUrl,
      });

      Alert.alert('Yayında!', `${bagCount} sürpriz çanta müşterilerin keşfetmesi için hazır.`);
      navigation.goBack();
    } catch (error: any) {
      const errMsg = error.response?.data?.error || error.message || 'Çantalar yayınlanırken bir sorun oluştu.';
      const lowerMessage = String(errMsg).toLocaleLowerCase('tr-TR');
      if (lowerMessage.includes('tarih')) {
        setFieldErrors((current) => ({ ...current, pickupDate: errMsg }));
      } else if (lowerMessage.includes('başlangıç') || lowerMessage.includes('pickup_start')) {
        setFieldErrors((current) => ({ ...current, pickupStart: errMsg }));
      } else if (lowerMessage.includes('saat') || lowerMessage.includes('pickup_end')) {
        setFieldErrors((current) => ({ ...current, pickupEnd: errMsg }));
      }
      Alert.alert('Yayınlama Hatası', errMsg);
    } finally {
      setIsPublishing(false);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <KeyboardAvoidingView
        style={styles.keyboardView}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={styles.header}>
          <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton} accessibilityRole="button" accessibilityLabel="Geri dön">
            <Ionicons name="arrow-back" size={22} color={theme.COLORS.text} />
          </TouchableOpacity>
          <View style={styles.headerTitleBox}>
            <Text style={styles.headerEyebrow}>İŞLETME PANELİ</Text>
            <Text style={styles.headerTitle}>Yeni çanta oluştur</Text>
          </View>
          <View style={styles.headerStep}>
            <Ionicons name="sparkles-outline" size={17} color={theme.COLORS.primary} />
          </View>
        </View>

        <ScrollView
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.heroCard}>
            <View style={styles.heroIcon}>
              <Ionicons name="bag-handle" size={25} color={theme.COLORS.primary} />
            </View>
            <View style={styles.heroCopy}>
              <Text style={styles.heroTitle}>Günün lezzetleri, yeni sahiplerini bekliyor.</Text>
              <Text style={styles.heroDescription}>Bilgileri tamamla, sürpriz çantanı hemen yayına al.</Text>
            </View>
            <View style={styles.heroDecoration}>
              <Ionicons name="leaf" size={34} color="#A8C9AF" />
            </View>
          </View>
          {businessLoadError ? (
            <Text accessibilityRole="alert" style={styles.businessError}>{businessLoadError}</Text>
          ) : null}

          <View style={styles.sectionHeading}>
            <View style={styles.stepBadge}><Text style={styles.stepNumber}>01</Text></View>
            <View>
              <Text style={styles.sectionTitle}>Çanta türü</Text>
              <Text style={styles.sectionDescription}>Sana en uygun kategoriyi seç</Text>
            </View>
          </View>
          <View style={styles.categoryGrid}>
            {BUSINESS_CATEGORIES.map((category) => {
              const isSelected = activeCategory === category.label;
              return (
                <TouchableOpacity
                  key={category.value}
                  style={[styles.categoryCard, isSelected && styles.categoryCardActive]}
                  onPress={() => setActiveCategory(category.label)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: isSelected }}
                >
                  <View style={[styles.categoryIcon, isSelected && styles.categoryIconActive]}>
                    <Ionicons name={category.icon} size={21} color={isSelected ? theme.COLORS.card : theme.COLORS.primary} />
                  </View>
                  <Text style={[styles.categoryText, isSelected && styles.categoryTextActive]}>{category.label}</Text>
                  {isSelected && <Ionicons name="checkmark-circle" size={18} color={theme.COLORS.primary} style={styles.categoryCheck} />}
                </TouchableOpacity>
              );
            })}
          </View>

          <View style={styles.sectionHeading}>
            <View style={styles.stepBadge}><Text style={styles.stepNumber}>02</Text></View>
            <View>
              <Text style={styles.sectionTitle}>Fiyatını belirle</Text>
              <Text style={styles.sectionDescription}>İndirimini müşterilerine göster</Text>
            </View>
          </View>
          <View style={styles.formCard}>
            <View style={styles.priceRow}>
              <View style={styles.priceInputBox}>
                <Text style={styles.inputLabel}>PİYASA DEĞERİ</Text>
                <View style={styles.inputWrapper}>
                  <TextInput
                    style={styles.input}
                    value={originalPrice}
                    onChangeText={(value) => updateValidatedField('originalPrice', value, setOriginalPrice)}
                    keyboardType="decimal-pad"
                    placeholder="350"
                    placeholderTextColor={theme.COLORS.textSecondary}
                    accessibilityLabel="Piyasa değeri"
                    accessibilityHint={fieldErrors.originalPrice}
                  />
                  <Text style={styles.currency}>₺</Text>
                </View>
                {fieldErrors.originalPrice ? <Text accessibilityRole="alert" style={styles.fieldError}>{fieldErrors.originalPrice}</Text> : null}
              </View>
              <View style={styles.priceInputBox}>
                <View style={styles.priceLabelRow}>
                  <Text style={styles.inputLabel}>ÇANTA FİYATI</Text>
                  {discountPercent > 0 && <Text style={styles.discountBadge}>%{discountPercent} indirim</Text>}
                </View>
                <View style={[styles.inputWrapper, styles.salePriceWrapper]}>
                  <TextInput
                    style={styles.input}
                    value={price}
                    onChangeText={(value) => updateValidatedField('price', value, setPrice)}
                    keyboardType="decimal-pad"
                    placeholder="125"
                    placeholderTextColor={theme.COLORS.textSecondary}
                    accessibilityLabel="İndirimli çanta fiyatı"
                    accessibilityHint={fieldErrors.price}
                  />
                  <Text style={styles.currency}>₺</Text>
                </View>
                {fieldErrors.price ? <Text accessibilityRole="alert" style={styles.fieldError}>{fieldErrors.price}</Text> : null}
              </View>
            </View>
            <View style={styles.savingsRow}>
              <Ionicons name="trending-down-outline" size={17} color={theme.COLORS.primary} />
              <Text style={styles.savingsText}>
                {discountPercent > 0 ? `Müşterin yaklaşık %${discountPercent} tasarruf eder` : 'İndirim oranı fiyatı girdikçe hesaplanır'}
              </Text>
            </View>
          </View>

          <View style={styles.sectionHeading}>
            <View style={styles.stepBadge}><Text style={styles.stepNumber}>03</Text></View>
            <View>
              <Text style={styles.sectionTitle}>Stok ve açıklama</Text>
              <Text style={styles.sectionDescription}>Kaç çanta hazır olduğunu belirt</Text>
            </View>
          </View>
          <View style={styles.formCard}>
            <View style={styles.quantityHeader}>
              <View>
                <Text style={styles.fieldTitle}>Yayınlanacak çanta</Text>
                <Text style={styles.fieldDescription}>Stok adedini seç</Text>
              </View>
              <View style={styles.counterControl}>
                <TouchableOpacity
                  style={[styles.counterButton, bagCount <= 1 && styles.counterButtonDisabled]}
                  onPress={() => updateBagCount(bagCount - 1)}
                  disabled={bagCount <= 1}
                  accessibilityRole="button"
                  accessibilityLabel="Çanta adedini azalt"
                >
                  <Ionicons name="remove" size={20} color={bagCount <= 1 ? theme.COLORS.textSecondary : theme.COLORS.text} />
                </TouchableOpacity>
                <Text style={styles.counterValue}>{bagCount}</Text>
                <TouchableOpacity
                  style={[styles.counterButton, bagCount >= 500 && styles.counterButtonDisabled]}
                  onPress={() => updateBagCount(bagCount + 1)}
                  disabled={bagCount >= 500}
                  accessibilityRole="button"
                  accessibilityLabel="Çanta adedini artır"
                >
                  <Ionicons name="add" size={20} color={theme.COLORS.primary} />
                </TouchableOpacity>
              </View>
            </View>
            {fieldErrors.quantity ? <Text accessibilityRole="alert" style={styles.fieldError}>{fieldErrors.quantity}</Text> : null}
            <View style={styles.quantityPresets}>
              {QUANTITY_PRESETS.map((quantity) => (
                <TouchableOpacity
                  key={quantity}
                  style={[styles.quantityPreset, bagCount === quantity && styles.quantityPresetActive]}
                  onPress={() => updateBagCount(quantity)}
                  accessibilityRole="button"
                >
                  <Text style={[styles.quantityPresetText, bagCount === quantity && styles.quantityPresetTextActive]}>
                    {quantity} adet
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
            <View style={styles.cardDivider} />
            <Text style={styles.inputLabel}>KISA AÇIKLAMA</Text>
            <TextInput
              style={styles.descriptionInput}
              value={description}
              onChangeText={setDescription}
              placeholder="Çantanı özel yapan lezzetlerden bahset..."
              placeholderTextColor={theme.COLORS.textSecondary}
              multiline
              maxLength={140}
              textAlignVertical="top"
              accessibilityLabel="Çanta açıklaması"
            />
            <Text style={styles.characterCount}>{description.length}/140</Text>
            <View style={styles.cardDivider} />
            <Text style={styles.inputLabel}>ALERJEN BİLGİSİ (İSTEĞE BAĞLI)</Text>
            <TextInput
              style={styles.descriptionInput}
              value={allergenNote}
              onChangeText={setAllergenNote}
              placeholder="Örn. gluten, süt ürünü veya kuruyemiş içerebilir"
              placeholderTextColor={theme.COLORS.textSecondary}
              multiline
              maxLength={200}
              textAlignVertical="top"
              accessibilityLabel="Çanta alerjen bilgisi"
            />
            <Text style={styles.fieldDescription}>
              Bilinen alerjenleri belirtin; bilgi müşterilere çanta detayında gösterilir.
            </Text>
            <View style={styles.cardDivider} />
            <Text style={styles.inputLabel}>ÇANTA FOTOĞRAFI (İSTEĞE BAĞLI)</Text>
            <Text style={styles.fieldDescription}>
              Fotoğraf eklemezsen işletme profil fotoğrafın kullanılır.
            </Text>
            <View style={styles.photoActions}>
              <TouchableOpacity
                style={styles.photoButton}
                onPress={pickBagPhoto}
                disabled={isPickingPhoto}
                accessibilityRole="button"
              >
                {isPickingPhoto
                  ? <ActivityIndicator color={theme.COLORS.primary} />
                  : <Ionicons name="image-outline" size={19} color={theme.COLORS.primary} />}
                <Text style={styles.photoButtonText}>{selectedImage ? 'Fotoğrafı değiştir' : 'Fotoğraf seç'}</Text>
              </TouchableOpacity>
              {selectedImage && (
                <TouchableOpacity
                  style={styles.removePhotoButton}
                  onPress={() => setSelectedImage(null)}
                  accessibilityRole="button"
                  accessibilityLabel="Çanta fotoğrafını kaldır"
                >
                  <Text style={styles.removePhotoText}>Kaldır</Text>
                </TouchableOpacity>
              )}
            </View>
            {(selectedImage?.uri || businessPhotoUrl) ? (
              <Image source={{ uri: selectedImage?.uri || businessPhotoUrl || undefined }} style={styles.photoPreview} />
            ) : null}
          </View>

          <View style={styles.sectionHeading}>
            <View style={styles.stepBadge}><Text style={styles.stepNumber}>04</Text></View>
            <View>
              <Text style={styles.sectionTitle}>Teslim alma zamanı</Text>
              <Text style={styles.sectionDescription}>Müşterilerin çantalarını alabileceği saat</Text>
            </View>
          </View>
          <View style={styles.formCard}>
            <View style={styles.dateOptions}>
              {[0, 1].map((dayOffset) => {
                const date = new Date();
                date.setDate(date.getDate() + dayOffset);
                const dateLabel = dayOffset === 0
                  ? 'Bugün'
                  : date.toLocaleDateString('tr-TR', { day: 'numeric', month: 'long' });
                return (
                  <TouchableOpacity
                    key={dayOffset}
                    style={[styles.dateOption, pickupDayOffset === dayOffset && styles.dateOptionActive]}
                    onPress={() => {
                      setPickupDayOffset(dayOffset);
                      setFieldErrors((current) => ({ ...current, pickupDate: undefined }));
                    }}
                    accessibilityRole="button"
                    accessibilityState={{ selected: pickupDayOffset === dayOffset }}
                  >
                    <Ionicons name="calendar-outline" size={17} color={pickupDayOffset === dayOffset ? theme.COLORS.primary : theme.COLORS.textSecondary} />
                    <Text style={[styles.dateOptionText, pickupDayOffset === dayOffset && styles.dateOptionTextActive]}>
                      {dateLabel}
                    </Text>
                    {pickupDayOffset === dayOffset && <Ionicons name="checkmark-circle" size={16} color={theme.COLORS.primary} />}
                  </TouchableOpacity>
                );
              })}
            </View>
            {fieldErrors.pickupDate ? <Text accessibilityRole="alert" style={styles.fieldError}>{fieldErrors.pickupDate}</Text> : null}
            <View style={styles.timeRow}>
              <View style={styles.timeBox}>
                <Text style={styles.inputLabel}>BAŞLANGIÇ</Text>
                <View style={styles.timeInputWrapper}>
                  <Ionicons name="time-outline" size={18} color={theme.COLORS.primary} />
                  <TextInput
                    style={styles.timeInput}
                    value={pickupStart}
                    onChangeText={(value) => updateValidatedField('pickupStart', value, setPickupStart)}
                    placeholder="20:00"
                    keyboardType="numbers-and-punctuation"
                    maxLength={5}
                    accessibilityLabel="Teslim alma başlangıç saati"
                  />
                </View>
                {fieldErrors.pickupStart ? <Text accessibilityRole="alert" style={styles.fieldError}>{fieldErrors.pickupStart}</Text> : null}
              </View>
              <View style={styles.timeArrow}><Ionicons name="arrow-forward" size={16} color={theme.COLORS.textSecondary} /></View>
              <View style={styles.timeBox}>
                <Text style={styles.inputLabel}>BİTİŞ</Text>
                <View style={styles.timeInputWrapper}>
                  <Ionicons name="time-outline" size={18} color={theme.COLORS.primary} />
                  <TextInput
                    style={styles.timeInput}
                    value={pickupEnd}
                    onChangeText={(value) => updateValidatedField('pickupEnd', value, setPickupEnd)}
                    placeholder="21:00"
                    keyboardType="numbers-and-punctuation"
                    maxLength={5}
                    accessibilityLabel="Teslim alma bitiş saati"
                  />
                </View>
                {fieldErrors.pickupEnd ? <Text accessibilityRole="alert" style={styles.fieldError}>{fieldErrors.pickupEnd}</Text> : null}
              </View>
            </View>
            <Text style={styles.timeHint}>24 saat biçimi kullan. Örnek: 20:00</Text>
          </View>

          <View style={styles.previewHeader}>
            <View style={styles.previewTitleRow}>
              <Ionicons name="eye-outline" size={19} color={theme.COLORS.primary} />
              <Text style={styles.previewTitle}>Müşteriler böyle görecek</Text>
            </View>
            <Text style={styles.previewHint}>Canlı önizleme</Text>
          </View>
          <View style={styles.previewCard}>
            {(selectedImage?.uri || businessPhotoUrl)
              ? <Image source={{ uri: selectedImage?.uri || businessPhotoUrl || undefined }} style={styles.previewPhoto} />
              : <View style={styles.previewCategoryIcon}>
                <Ionicons name={selectedCategory.icon} size={25} color={theme.COLORS.primary} />
              </View>}
            <View style={styles.previewInfo}>
              <Text style={styles.previewBusiness}>İşletmeniz</Text>
              <Text style={styles.previewBagTitle}>{selectedCategory.label} sürpriz çantası</Text>
              <View style={styles.previewMeta}>
                <Ionicons name="time-outline" size={13} color={theme.COLORS.textSecondary} />
                <Text style={styles.previewMetaText}>{pickupStart} – {pickupEnd}</Text>
                <Text style={styles.previewMetaDot}>·</Text>
                <Text style={styles.previewMetaText}>{bagCount} adet</Text>
              </View>
            </View>
            <View style={styles.previewPriceColumn}>
              <Text style={styles.previewPrice}>{parsedPrice > 0 ? `${parsedPrice} ₺` : '—'}</Text>
              {parsedOriginalPrice > 0 && <Text style={styles.previewOriginal}>{parsedOriginalPrice} ₺</Text>}
            </View>
          </View>
          <View style={styles.bottomSpacer} />
        </ScrollView>

        <View style={styles.bottomBar}>
          <View style={styles.bottomSummary}>
            <Text style={styles.bottomSummaryLabel}>YAYINLANACAK</Text>
            <Text style={styles.bottomSummaryValue}>{bagCount} çanta <Text style={styles.bottomSummaryPrice}>· {parsedPrice > 0 ? `${parsedPrice} ₺ / adet` : 'fiyat girin'}</Text></Text>
            {businessLoadError && !businessId ? (
              <TouchableOpacity onPress={() => setBusinessLoadAttempt((attempt) => attempt + 1)} accessibilityRole="button">
                <Text style={styles.businessIdError}>{businessLoadError} Tekrar dene</Text>
              </TouchableOpacity>
            ) : null}
          </View>
          <TouchableOpacity
            style={[styles.publishBtn, (isPublishing || !businessId) && styles.publishBtnDisabled]}
            onPress={handlePublish}
            disabled={isPublishing || !businessId}
            accessibilityRole="button"
          >
            {isPublishing ? (
              <ActivityIndicator color={theme.COLORS.card} />
            ) : !businessId ? (
              <Text style={styles.publishBtnText}>
                {businessLoadError ? 'İşletme bilgisi gerekli' : 'İşletme yükleniyor'}
              </Text>
            ) : (
              <>
                <Ionicons name="paper-plane-outline" size={18} color={theme.COLORS.card} />
                <Text style={styles.publishBtnText}>Çantayı yayınla</Text>
                <Ionicons name="arrow-forward" size={18} color={theme.COLORS.card} />
              </>
            )}
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.COLORS.background },
  keyboardView: { flex: 1, width: '100%', maxWidth: 860, alignSelf: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: theme.SIZES.l, paddingVertical: theme.SIZES.m, backgroundColor: theme.COLORS.background },
  backButton: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center', borderRadius: 21, backgroundColor: theme.COLORS.card, borderWidth: 1, borderColor: theme.COLORS.border },
  headerTitleBox: { flex: 1, marginLeft: theme.SIZES.m },
  headerEyebrow: { fontSize: 10, fontWeight: '700', letterSpacing: 1.1, color: theme.COLORS.primary, marginBottom: 3 },
  headerTitle: { ...theme.FONTS.h3, color: theme.COLORS.text },
  headerStep: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center', borderRadius: 19, backgroundColor: theme.COLORS.tagBackground },
  scrollContent: { paddingHorizontal: theme.SIZES.l, paddingTop: theme.SIZES.s, paddingBottom: theme.SIZES.m },
  heroCard: { flexDirection: 'row', alignItems: 'center', overflow: 'hidden', padding: theme.SIZES.m, marginBottom: theme.SIZES.xl, borderRadius: theme.SIZES.cardRadius, backgroundColor: '#E8F3EB' },
  heroIcon: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 16, backgroundColor: theme.COLORS.card },
  heroCopy: { flex: 1, marginLeft: theme.SIZES.m, marginRight: theme.SIZES.s },
  heroTitle: { ...theme.FONTS.body2, fontWeight: '700', lineHeight: 20, color: theme.COLORS.text, marginBottom: 3 },
  heroDescription: { ...theme.FONTS.caption, lineHeight: 17, color: theme.COLORS.textSecondary },
  heroDecoration: { opacity: 0.8 },
  businessError: { ...theme.FONTS.body2, color: theme.COLORS.error, marginBottom: theme.SIZES.m },
  sectionHeading: { flexDirection: 'row', alignItems: 'center', marginBottom: theme.SIZES.m },
  stepBadge: { width: 34, height: 34, alignItems: 'center', justifyContent: 'center', borderRadius: 12, backgroundColor: theme.COLORS.tagBackground, marginRight: theme.SIZES.s },
  stepNumber: { fontSize: 11, fontWeight: '800', color: theme.COLORS.primary },
  sectionTitle: { ...theme.FONTS.body1, fontWeight: '700', color: theme.COLORS.text },
  sectionDescription: { ...theme.FONTS.caption, color: theme.COLORS.textSecondary, marginTop: 2 },
  categoryGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: theme.SIZES.s, marginBottom: theme.SIZES.xl },
  categoryCard: { position: 'relative', flexDirection: 'row', alignItems: 'center', flexGrow: 1, flexBasis: '45%', minWidth: 128, padding: theme.SIZES.s, borderRadius: theme.SIZES.radius, backgroundColor: theme.COLORS.card, borderWidth: 1, borderColor: theme.COLORS.border },
  categoryCardActive: { backgroundColor: '#F2F8F3', borderColor: theme.COLORS.primary },
  categoryIcon: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center', borderRadius: 12, backgroundColor: theme.COLORS.tagBackground },
  categoryIconActive: { backgroundColor: theme.COLORS.primary },
  categoryText: { ...theme.FONTS.body2, fontWeight: '600', color: theme.COLORS.text, marginLeft: theme.SIZES.s },
  categoryTextActive: { color: theme.COLORS.primary },
  categoryCheck: { position: 'absolute', top: 5, right: 5 },
  formCard: { padding: theme.SIZES.m, marginBottom: theme.SIZES.xl, borderRadius: theme.SIZES.cardRadius, backgroundColor: theme.COLORS.card, borderWidth: 1, borderColor: theme.COLORS.border },
  priceRow: { flexDirection: 'row', flexWrap: 'wrap', gap: theme.SIZES.m },
  priceInputBox: { flex: 1, flexBasis: '45%', minWidth: 120 },
  priceLabelRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: theme.SIZES.s },
  inputLabel: { ...theme.FONTS.caption, fontWeight: '700', fontSize: 10, letterSpacing: 0.6, color: theme.COLORS.textSecondary, marginBottom: theme.SIZES.s },
  inputWrapper: { flexDirection: 'row', alignItems: 'center', height: 50, paddingHorizontal: theme.SIZES.m, borderRadius: theme.SIZES.radius, backgroundColor: theme.COLORS.background, borderWidth: 1, borderColor: theme.COLORS.border },
  salePriceWrapper: { borderColor: '#B9D2BE', backgroundColor: '#FAFCFA' },
  input: { flex: 1, ...theme.FONTS.h3, color: theme.COLORS.text, paddingVertical: 0 },
  currency: { ...theme.FONTS.body1, fontWeight: '600', color: theme.COLORS.textSecondary, marginLeft: theme.SIZES.xs },
  discountBadge: { paddingHorizontal: 7, paddingVertical: 4, overflow: 'hidden', borderRadius: 10, backgroundColor: theme.COLORS.tagBackground, color: theme.COLORS.primary, fontSize: 10, fontWeight: '700' },
  savingsRow: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingTop: theme.SIZES.m },
  savingsText: { ...theme.FONTS.caption, fontWeight: '600', color: theme.COLORS.primary },
  quantityHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  fieldTitle: { ...theme.FONTS.body2, fontWeight: '700', color: theme.COLORS.text },
  fieldDescription: { ...theme.FONTS.caption, color: theme.COLORS.textSecondary, marginTop: 3 },
  fieldError: { ...theme.FONTS.caption, color: theme.COLORS.error, marginTop: theme.SIZES.xs },
  counterControl: { flexDirection: 'row', alignItems: 'center', gap: theme.SIZES.s },
  counterButton: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center', borderRadius: 19, backgroundColor: theme.COLORS.background, borderWidth: 1, borderColor: theme.COLORS.border },
  counterButtonDisabled: { opacity: 0.55 },
  counterValue: { minWidth: 28, textAlign: 'center', ...theme.FONTS.h3, color: theme.COLORS.text },
  quantityPresets: { flexDirection: 'row', flexWrap: 'wrap', gap: theme.SIZES.s, marginTop: theme.SIZES.m },
  quantityPreset: { paddingHorizontal: theme.SIZES.m, paddingVertical: theme.SIZES.s, borderRadius: 16, borderWidth: 1, borderColor: theme.COLORS.border, backgroundColor: theme.COLORS.card },
  quantityPresetActive: { borderColor: theme.COLORS.primary, backgroundColor: theme.COLORS.tagBackground },
  quantityPresetText: { ...theme.FONTS.caption, color: theme.COLORS.textSecondary },
  quantityPresetTextActive: { color: theme.COLORS.primary, fontWeight: '700' },
  cardDivider: { height: 1, backgroundColor: theme.COLORS.border, marginVertical: theme.SIZES.m },
  descriptionInput: { minHeight: 76, padding: theme.SIZES.m, borderRadius: theme.SIZES.radius, backgroundColor: theme.COLORS.background, borderWidth: 1, borderColor: theme.COLORS.border, ...theme.FONTS.body2, color: theme.COLORS.text },
  photoActions: { flexDirection: 'row', alignItems: 'center', gap: theme.SIZES.m, marginTop: theme.SIZES.s },
  photoButton: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: theme.SIZES.s, paddingHorizontal: theme.SIZES.m, borderRadius: theme.SIZES.radius, borderWidth: 1, borderColor: theme.COLORS.border, backgroundColor: theme.COLORS.card },
  photoButtonText: { ...theme.FONTS.body2, color: theme.COLORS.primary, fontWeight: '700' },
  removePhotoButton: { minHeight: 44, justifyContent: 'center', paddingHorizontal: theme.SIZES.s },
  removePhotoText: { ...theme.FONTS.body2, color: theme.COLORS.error, fontWeight: '600' },
  photoPreview: { width: '100%', height: 170, marginTop: theme.SIZES.m, borderRadius: theme.SIZES.radius, backgroundColor: theme.COLORS.background },
  characterCount: { ...theme.FONTS.caption, fontSize: 10, textAlign: 'right', color: theme.COLORS.textSecondary, marginTop: theme.SIZES.xs },
  dateOptions: { flexDirection: 'row', gap: theme.SIZES.s, marginBottom: theme.SIZES.m },
  dateOption: { flex: 1, minHeight: 42, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingHorizontal: theme.SIZES.s, borderRadius: theme.SIZES.radius, borderWidth: 1, borderColor: theme.COLORS.border },
  dateOptionActive: { backgroundColor: theme.COLORS.tagBackground, borderColor: '#B9D2BE' },
  dateOptionText: { ...theme.FONTS.caption, color: theme.COLORS.textSecondary },
  dateOptionTextActive: { color: theme.COLORS.primary, fontWeight: '700' },
  timeRow: { flexDirection: 'row', alignItems: 'flex-end', gap: theme.SIZES.s },
  timeBox: { flex: 1, minWidth: 0 },
  timeArrow: { height: 50, justifyContent: 'center', paddingHorizontal: 2 },
  timeInputWrapper: { flexDirection: 'row', alignItems: 'center', gap: theme.SIZES.s, height: 50, paddingHorizontal: theme.SIZES.s, borderRadius: theme.SIZES.radius, backgroundColor: theme.COLORS.background, borderWidth: 1, borderColor: theme.COLORS.border },
  timeInput: { flex: 1, minWidth: 0, ...theme.FONTS.body1, fontWeight: '600', color: theme.COLORS.text, paddingVertical: 0 },
  timeHint: { ...theme.FONTS.caption, color: theme.COLORS.textSecondary, marginTop: theme.SIZES.s },
  previewHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: theme.SIZES.s },
  previewTitleRow: { flexDirection: 'row', alignItems: 'center', gap: theme.SIZES.s },
  previewTitle: { ...theme.FONTS.body2, fontWeight: '700', color: theme.COLORS.text },
  previewHint: { ...theme.FONTS.caption, color: theme.COLORS.primary, fontWeight: '600' },
  previewCard: { flexDirection: 'row', alignItems: 'center', padding: theme.SIZES.m, borderRadius: theme.SIZES.cardRadius, backgroundColor: theme.COLORS.card, borderWidth: 1, borderColor: theme.COLORS.border },
  previewCategoryIcon: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 14, backgroundColor: theme.COLORS.tagBackground },
  previewPhoto: { width: 48, height: 48, borderRadius: 14, backgroundColor: theme.COLORS.tagBackground },
  previewInfo: { flex: 1, minWidth: 0, marginHorizontal: theme.SIZES.s },
  previewBusiness: { ...theme.FONTS.caption, color: theme.COLORS.textSecondary, marginBottom: 3 },
  previewBagTitle: { ...theme.FONTS.body2, fontWeight: '700', color: theme.COLORS.text },
  previewMeta: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 5 },
  previewMetaText: { fontSize: 10, color: theme.COLORS.textSecondary },
  previewMetaDot: { color: theme.COLORS.textSecondary, marginHorizontal: 1 },
  previewPriceColumn: { alignItems: 'flex-end' },
  previewPrice: { ...theme.FONTS.body1, fontWeight: '700', color: theme.COLORS.primary },
  previewOriginal: { ...theme.FONTS.caption, color: theme.COLORS.textSecondary, textDecorationLine: 'line-through', marginTop: 2 },
  bottomSpacer: { height: 24 },
  bottomBar: { flexDirection: 'row', alignItems: 'center', gap: theme.SIZES.s, paddingHorizontal: theme.SIZES.l, paddingVertical: theme.SIZES.s, paddingBottom: Platform.OS === 'web' ? theme.SIZES.s : theme.SIZES.m, backgroundColor: theme.COLORS.card, borderTopWidth: 1, borderTopColor: theme.COLORS.border },
  bottomSummary: { flex: 1, minWidth: 0 },
  bottomSummaryLabel: { fontSize: 9, fontWeight: '700', letterSpacing: 0.7, color: theme.COLORS.textSecondary, marginBottom: 3 },
  bottomSummaryValue: { ...theme.FONTS.body2, fontWeight: '700', color: theme.COLORS.text },
  bottomSummaryPrice: { fontWeight: '400', color: theme.COLORS.textSecondary },
  publishBtn: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, paddingHorizontal: theme.SIZES.m, borderRadius: theme.SIZES.buttonRadius, backgroundColor: theme.COLORS.primary },
  publishBtnDisabled: { opacity: 0.65 },
  publishBtnText: { ...theme.FONTS.body2, fontWeight: '700', color: theme.COLORS.card },
  businessIdError: { ...theme.FONTS.caption, color: theme.COLORS.error, marginTop: theme.SIZES.xs },
});

export default CreateBagScreen;
