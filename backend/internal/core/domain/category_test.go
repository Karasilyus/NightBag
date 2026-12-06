package domain

import "testing"

func TestListingCategories(t *testing.T) {
	for _, value := range []BagCategory{"firin", "kafe", "yemek", "tatli", "pastane", "cay_evi", "restoran", "hizli_yemek", "market", "manav", "sarkuteri", "kasap", "diger"} {
		if !value.Valid() {
			t.Errorf("valid category rejected: %s", value)
		}
	}
	for _, value := range []BagCategory{"", "restaurant", "FIRIN"} {
		if value.Valid() {
			t.Errorf("invalid category accepted: %s", value)
		}
	}
}
