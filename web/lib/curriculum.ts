// YKS konu listesi (ÖSYM müfredatına göre hazırlanmış özet). subjects tablosundaki id'lerle eşleşir.
export type Track = "SAY" | "EA" | "SOZ" | "DIL";
export type Subject = { id: string; exam: "TYT" | "AYT"; name: string; tracks?: Track[]; topics: string[] };

export const TRACKS: Record<Track, string> = { SAY: "Sayısal", EA: "Eşit ağırlık", SOZ: "Sözel", DIL: "Dil" };

export const SUBJECTS: Subject[] = [
  { id: "tyt-tr", exam: "TYT", name: "Türkçe", topics: ["Sözcükte Anlam", "Cümlede Anlam", "Paragraf", "Ses Bilgisi", "Yazım Kuralları", "Noktalama İşaretleri", "Sözcük Türleri", "Fiiller, Ek Fiil, Fiilimsi", "Cümlenin Ögeleri", "Cümle Türleri", "Anlatım Bozuklukları"] },
  { id: "tyt-tm", exam: "TYT", name: "Temel Matematik", topics: ["Temel Kavramlar", "Sayı Basamakları", "Bölme ve Bölünebilme", "EBOB-EKOK", "Rasyonel Sayılar", "Basit Eşitsizlikler", "Mutlak Değer", "Üslü Sayılar", "Köklü Sayılar", "Çarpanlara Ayırma", "Oran-Orantı", "Denklem Çözme", "Sayı-Kesir Problemleri", "Yaş Problemleri", "Yüzde, Kâr-Zarar", "Karışım Problemleri", "Hareket Problemleri", "İşçi-Havuz Problemleri", "Kümeler", "Mantık", "Fonksiyonlar", "Permütasyon-Kombinasyon", "Olasılık", "Veri ve İstatistik", "Polinomlar", "2. Dereceden Denklemler"] },
  { id: "tyt-geo", exam: "TYT", name: "Geometri", topics: ["Doğruda ve Üçgende Açılar", "Özel Üçgenler", "Üçgende Alan ve Benzerlik", "Çokgenler ve Dörtgenler", "Çember ve Daire", "Katı Cisimler", "Analitik Geometri (Nokta-Doğru)"] },
  { id: "tyt-fiz", exam: "TYT", name: "Fizik", topics: ["Fizik Bilimine Giriş", "Madde ve Özellikleri", "Hareket ve Kuvvet", "İş, Güç, Enerji", "Isı ve Sıcaklık", "Basınç ve Kaldırma Kuvveti", "Elektrostatik", "Elektrik Akımı", "Manyetizma", "Dalgalar", "Optik"] },
  { id: "tyt-kim", exam: "TYT", name: "Kimya", topics: ["Kimya Bilimi", "Atom ve Periyodik Sistem", "Türler Arası Etkileşimler", "Maddenin Halleri", "Kimyanın Temel Kanunları", "Mol Kavramı", "Karışımlar", "Asitler, Bazlar, Tuzlar", "Kimya Her Yerde"] },
  { id: "tyt-bio", exam: "TYT", name: "Biyoloji", topics: ["Canlıların Ortak Özellikleri", "Canlıların Temel Bileşenleri", "Hücre ve Organeller", "Canlıların Sınıflandırılması", "Hücre Bölünmeleri", "Kalıtım", "Ekosistem Ekolojisi"] },
  { id: "tyt-tar", exam: "TYT", name: "Tarih", topics: ["Tarih Bilimi", "İlk Çağ Uygarlıkları", "İlk Türk Devletleri", "İslam Tarihi", "Türk-İslam Devletleri", "Osmanlı Kuruluş ve Yükselme", "Osmanlı Duraklama ve Gerileme", "19. Yüzyılda Osmanlı", "Milli Mücadele", "Atatürk İlke ve İnkılapları"] },
  { id: "tyt-cog", exam: "TYT", name: "Coğrafya", topics: ["Doğa ve İnsan", "Harita Bilgisi", "İklim Bilgisi", "Yer Şekilleri", "Nüfus ve Yerleşme", "Ekonomik Faaliyetler", "Bölgeler", "Doğal Afetler"] },
  { id: "tyt-fel", exam: "TYT", name: "Felsefe", topics: ["Felsefeye Giriş", "Bilgi Felsefesi", "Varlık Felsefesi", "Ahlak Felsefesi", "Sanat Felsefesi", "Din Felsefesi", "Siyaset Felsefesi", "Bilim Felsefesi"] },
  { id: "tyt-din", exam: "TYT", name: "Din Kültürü", topics: ["İnanç", "İbadet", "Ahlak ve Değerler", "Hz. Muhammed", "Din ve Hayat"] },
  { id: "ayt-mat", exam: "AYT", name: "Matematik", tracks: ["SAY", "EA"], topics: ["Fonksiyonlar (ileri)", "Polinomlar (ileri)", "2. Derece Eşitsizlikler", "Parabol", "Trigonometri", "Logaritma", "Diziler", "Limit ve Süreklilik", "Türev", "Türev Uygulamaları", "İntegral", "Analitik Geometri", "Çemberin Analitiği", "Dönüşüm Geometrisi", "Katı Cisimler (AYT)"] },
  { id: "ayt-fiz", exam: "AYT", name: "Fizik", tracks: ["SAY"], topics: ["Vektörler", "Bağıl Hareket", "Newton Yasaları", "Atışlar", "İş-Enerji ve Momentum", "Tork ve Denge", "Elektrik Alan ve Potansiyel", "Manyetik Alan ve İndüksiyon", "Alternatif Akım", "Çembersel Hareket", "Basit Harmonik Hareket", "Dalga Mekaniği", "Atom Fiziği", "Modern Fizik"] },
  { id: "ayt-kim", exam: "AYT", name: "Kimya", tracks: ["SAY"], topics: ["Modern Atom Teorisi", "Gazlar", "Sıvı Çözeltiler", "Kimyasal Tepkimelerde Enerji", "Tepkime Hızı", "Kimyasal Denge", "Asit-Baz Dengesi", "Çözünürlük Dengesi", "Elektrokimya", "Organik Kimya"] },
  { id: "ayt-bio", exam: "AYT", name: "Biyoloji", tracks: ["SAY"], topics: ["Sinir Sistemi", "Endokrin Sistem", "Duyu Organları", "Destek ve Hareket", "Sindirim Sistemi", "Dolaşım ve Bağışıklık", "Solunum Sistemi", "Boşaltım Sistemi", "Üreme ve Gelişme", "Protein Sentezi", "Fotosentez ve Kemosentez", "Hücresel Solunum", "Bitki Biyolojisi", "Komünite ve Popülasyon"] },
  { id: "ayt-edb", exam: "AYT", name: "Edebiyat", tracks: ["EA", "SOZ"], topics: ["Şiir Bilgisi", "Edebi Sanatlar", "İslamiyet Öncesi Türk Edebiyatı", "Geçiş Dönemi", "Divan Edebiyatı", "Halk Edebiyatı", "Tanzimat Edebiyatı", "Servet-i Fünun", "Milli Edebiyat", "Cumhuriyet Dönemi", "Edebi Akımlar"] },
  { id: "ayt-tar", exam: "AYT", name: "Tarih", tracks: ["EA", "SOZ"], topics: ["Osmanlı Kültür ve Medeniyeti", "20. Yüzyıl Başında Osmanlı", "Milli Mücadele (AYT)", "Atatürkçülük", "İki Savaş Arası Dönem", "II. Dünya Savaşı", "Soğuk Savaş", "Yumuşama ve Sonrası", "Küreselleşen Dünya"] },
  { id: "ayt-cog", exam: "AYT", name: "Coğrafya", tracks: ["EA", "SOZ"], topics: ["Ekosistem", "Nüfus Politikaları", "Türkiye Ekonomisi", "Türkiye'nin Jeopolitiği", "Küresel Ortam ve Bölgeler", "Çevre ve Toplum"] },
  { id: "ayt-fgr", exam: "AYT", name: "Felsefe Grubu", tracks: ["SOZ"], topics: ["Mantık", "Psikoloji", "Sosyoloji", "Felsefe (AYT)"] },
];

export const subjectsFor = (track: Track) =>
  SUBJECTS.filter((s) => s.exam === "TYT" || (s.tracks?.includes(track) ?? false));

export const subjectName = (id: string) => {
  const s = SUBJECTS.find((x) => x.id === id);
  return s ? `${s.exam} ${s.name}` : id;
};

// Deneme bölümü → zayıflığını etkilediği dersler
export const SECTION_SUBJECTS: Record<string, string[]> = {
  "Türkçe": ["tyt-tr"],
  "Sosyal Bilimler": ["tyt-tar", "tyt-cog", "tyt-fel", "tyt-din"],
  "Temel Matematik": ["tyt-tm", "tyt-geo"],
  "Fen Bilimleri": ["tyt-fiz", "tyt-kim", "tyt-bio"],
};

export type Status = "yok" | "calisiyor" | "bitti" | "tekrar";
export const STATUSES: [Status, string][] = [
  ["yok", "Başlanmadı"],
  ["calisiyor", "Çalışıyorum"],
  ["bitti", "Bitti"],
  ["tekrar", "Tekrar lazım"],
];
