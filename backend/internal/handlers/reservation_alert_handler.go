package handlers

import (
	"net/http"

	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"

	"nightbag/internal/core/domain"
	"nightbag/internal/core/services"
)

type ReservationAdminAlert struct {
	ID            string `json:"id"`
	UserID        string `json:"user_id"`
	UserName      string `json:"user_name"`
	UserEmail     string `json:"user_email"`
	IncidentType  string `json:"incident_type"`
	IncidentDate  string `json:"incident_date"`
	IncidentCount int    `json:"incident_count"`
	CreatedAt     string `json:"created_at"`
	Acknowledged  bool   `json:"acknowledged"`
}

type ReservationAlertHandler struct {
	pool    *pgxpool.Pool
	authSvc *services.AuthService
}

func NewReservationAlertHandler(pool *pgxpool.Pool, authSvc *services.AuthService) *ReservationAlertHandler {
	return &ReservationAlertHandler{pool: pool, authSvc: authSvc}
}

func (h *ReservationAlertHandler) Register(mux *http.ServeMux) {
	mux.HandleFunc("GET /api/v1/admin/reservation-alerts", h.auth(h.list))
	mux.HandleFunc("PATCH /api/v1/admin/reservation-alerts/{id}", h.auth(h.acknowledge))
}

func (h *ReservationAlertHandler) auth(next func(http.ResponseWriter, *http.Request, string)) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		userID, ok, err := h.authSvc.UserID(r.Context(), r)
		if err != nil {
			writeError(w, err)
			return
		}
		if !ok {
			writeJSON(w, http.StatusUnauthorized, map[string]string{"error": "giriş yapmanız gerekiyor"})
			return
		}
		user, err := h.authSvc.GetAuthUser(r.Context(), userID)
		if err != nil {
			writeError(w, err)
			return
		}
		if user.Role != domain.RoleAdmin {
			writeJSON(w, http.StatusForbidden, map[string]string{"error": "bu işlem için admin yetkisi gerekir"})
			return
		}
		next(w, r, userID)
	}
}

func (h *ReservationAlertHandler) list(w http.ResponseWriter, r *http.Request, _ string) {
	rows, err := h.pool.Query(r.Context(), `
		SELECT a.id::text, a.user_id::text, u.full_name, u.email,
		       a.incident_type, COALESCE(to_char(a.incident_date, 'YYYY-MM-DD'), ''),
		       a.incident_count, to_char(a.created_at, 'YYYY-MM-DD"T"HH24:MI:SSOF'),
		       a.acknowledged_at IS NOT NULL
		FROM reservation_admin_alerts a
		JOIN users u ON u.id = a.user_id
		ORDER BY a.acknowledged_at NULLS FIRST, a.created_at DESC
		LIMIT 200`)
	if err != nil {
		writeError(w, err)
		return
	}
	defer rows.Close()

	alerts := []ReservationAdminAlert{}
	for rows.Next() {
		var alert ReservationAdminAlert
		if err := rows.Scan(
			&alert.ID, &alert.UserID, &alert.UserName, &alert.UserEmail,
			&alert.IncidentType, &alert.IncidentDate, &alert.IncidentCount,
			&alert.CreatedAt, &alert.Acknowledged,
		); err != nil {
			writeError(w, err)
			return
		}
		alerts = append(alerts, alert)
	}
	if err := rows.Err(); err != nil {
		writeError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"alerts": alerts})
}

func (h *ReservationAlertHandler) acknowledge(w http.ResponseWriter, r *http.Request, _ string) {
	id, ok := pathUUID(w, r, "id")
	if !ok {
		return
	}
	var req struct {
		Acknowledged *bool `json:"acknowledged"`
	}
	if !decode(w, r, &req) {
		return
	}
	if req.Acknowledged == nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "acknowledged alanı zorunlu"})
		return
	}
	var tag pgconn.CommandTag
	var err error
	if *req.Acknowledged {
		tag, err = h.pool.Exec(r.Context(),
			`UPDATE reservation_admin_alerts SET acknowledged_at = COALESCE(acknowledged_at, now()) WHERE id = $1`, id)
	} else {
		tag, err = h.pool.Exec(r.Context(),
			`UPDATE reservation_admin_alerts SET acknowledged_at = NULL WHERE id = $1`, id)
	}
	if err != nil {
		writeError(w, err)
		return
	}
	if tag.RowsAffected() == 0 {
		writeJSON(w, http.StatusNotFound, map[string]string{"error": "uyarı bulunamadı"})
		return
	}
	w.WriteHeader(http.StatusNoContent)
}
