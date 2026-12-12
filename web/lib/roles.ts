export const ROLE_LABEL: Record<string, string> = {
  okul_yoneticisi: "Okul yöneticisi", ogretmen: "Öğretmen", sinif_ogretmeni: "Sınıf öğretmeni", rehberlik: "Rehber öğretmen",
  koc: "Koç", ogrenci: "Öğrenci", veli: "Veli",
  yayin_yoneticisi: "Yayınevi yöneticisi", yayin_editoru: "Yayın editörü", yayin_satis: "Satış sorumlusu",
};
export const STAFF_LABEL: Record<string, string> = {
  superadmin: "Süper admin", destek: "Destek", finans: "Finans", icerik: "İçerik denetimi",
};
/** Kurum türüne göre davet edilebilecek roller. */
export const INVITE_ROLES: Record<string, string[]> = {
  okul: ["ogretmen", "sinif_ogretmeni", "rehberlik", "koc", "ogrenci", "okul_yoneticisi"],
  yayinevi: ["yayin_editoru", "yayin_satis", "yayin_yoneticisi"],
};
export const AUDIT_LABEL: Record<string, string> = {
  uyelik_eklendi: "Üye eklendi", uyelik_guncellendi: "Üyelik etkinleştirildi", uyelik_durduruldu: "Üyelik pasifleştirildi", uyelik_silindi: "Üyelik silindi",
  basvuru_yapildi: "Başvuru yapıldı", basvuru_onaylandi: "Başvuru onaylandı", basvuru_reddedildi: "Başvuru reddedildi", kurum_durumu: "Kurum durumu değişti",
  davet_olusturuldu: "Davet oluşturuldu", davet_iptal: "Davet iptal edildi", davet_kabul: "Davet kabul edildi", calisan_kaldirildi: "Çalışan kaldırıldı",
  koc_baglandi: "Koç bağlandı", veli_baglandi: "Veli bağlandı",
};
