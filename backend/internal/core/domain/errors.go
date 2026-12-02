package domain

import "errors"

var (
	ErrInvalidInput        = errors.New("geçersiz istek")
	ErrComplaintPickupRequired = errors.New("şikayet göndermek için çantayı teslim almış olmalısınız")
	ErrNotFound            = errors.New("çanta ilanı bulunamadı")
	ErrReservationNotFound = errors.New("rezervasyon bulunamadı")
	ErrUserNotFound        = errors.New("kullanıcı bulunamadı")
	ErrForbidden           = errors.New("bu işletme için yetkiniz yok")
	ErrListingNotAvailable = errors.New("bu çanta şu an rezerve edilemez")
	ErrInsufficientStock   = errors.New("yeterli çanta kalmadı")
	ErrPickupWindowPassed  = errors.New("teslim alma saati geçti")
	ErrNotCancellable      = errors.New("bu rezervasyon iptal edilemez")
	ErrEmailTaken          = errors.New("bu e-posta adresi zaten kayıtlı")
	ErrInvalidCredentials  = errors.New("e-posta veya şifre hatalı")
	ErrBusinessNotFound    = errors.New("işletme bulunamadı")
	ErrOwnListing          = errors.New("kendi işletmenizin çantasını rezerve edemezsiniz")
	ErrReservationLimit    = errors.New("aktif rezervasyon çanta sınırına ulaştınız")
	ErrRefundPending       = errors.New("iade sonucu doğrulanamadı; tekrar iptal isteği göndermeyin")
	ErrRefundFailed        = errors.New("iade tamamlanamadı")
	ErrRefundNotRetryable  = errors.New("iade şu anda tamamlanamadı; destek ekibiyle iletişime geçin")
	ErrPaymentProvider     = errors.New("ödeme sağlayıcısına bağlanılamadı")
	ErrPaymentRejected     = errors.New("ödeme sağlayıcısı isteği reddetti")
	ErrUserBanned          = errors.New("hesabınız engellenmiş")
	ErrBusinessPending     = errors.New("işletmeniz onay bekliyor")
	ErrBusinessRejected    = errors.New("işletme kaydınız reddedildi")
)
