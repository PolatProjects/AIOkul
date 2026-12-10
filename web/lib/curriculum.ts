// 1-12. sınıf ders ve konu listesi. subjects tablosundaki id'lerle eşleşir.
// İlkokul ve ortaokul: sınıf bazında MEB dersleri (Türkiye Yüzyılı Maarif Modeli ünite/temalarına göre özet).
// Lise: YKS (TYT/AYT) konu listesi; TYT konuları 9-10. sınıf, AYT konuları 11-12. sınıf içeriğidir.
export type Track = "SAY" | "EA" | "SOZ" | "DIL";
export type Area =
  | "turkce" | "edebiyat" | "matematik" | "hayat" | "fen" | "fizik" | "kimya" | "biyoloji"
  | "sosyal" | "tarih" | "cografya" | "felsefe" | "din" | "ingilizce";
export type Subject = {
  id: string;
  /** Etiket öneki: "TYT", "AYT", "Lise" veya "5. Sınıf". Ekranda `${exam} ${name}` olarak görünür. */
  exam: string;
  name: string;
  grades: number[];
  area: Area;
  tracks?: Track[];
  topics: string[];
};

export const TRACKS: Record<Track, string> = { SAY: "Sayısal", EA: "Eşit ağırlık", SOZ: "Sözel", DIL: "Dil" };
export const GRADES = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
export type Stage = "ilkokul" | "ortaokul" | "lise";
export const stageOf = (grade: number): Stage => (grade <= 4 ? "ilkokul" : grade <= 8 ? "ortaokul" : "lise");
export const STAGE_LABEL: Record<Stage, string> = { ilkokul: "İlkokul", ortaokul: "Ortaokul", lise: "Lise" };
export const gradeLabel = (g: number) => `${g}. sınıf (${STAGE_LABEL[stageOf(g)]})`;

/** Sınıfın hazırlandığı merkezi sınav: 8. sınıf LGS, 11-12. sınıf YKS. */
export const targetExam = (grade: number): "LGS" | "YKS" | null => (grade === 8 ? "LGS" : grade >= 11 ? "YKS" : null);

/** Uzman AI öğretmenler: her biri kendi alanında. */
export const AREAS: Record<Area, { name: string; teacher: string; expertise: string }> = {
  turkce: { name: "Türkçe", teacher: "AI Türkçe Öğretmeni", expertise: "okuma-anlama, sözcük ve cümle bilgisi, dil bilgisi, yazım ve noktalama, paragraf, yazma becerisi" },
  edebiyat: { name: "Edebiyat", teacher: "AI Edebiyat Öğretmeni", expertise: "Türk edebiyatı dönemleri, şiir bilgisi, edebi sanatlar, eser ve yazar bilgisi, metin çözümleme" },
  matematik: { name: "Matematik", teacher: "AI Matematik Öğretmeni", expertise: "sayılar ve işlemler, cebir, geometri, problemler, veri ve olasılık; lisede limit, türev, integral" },
  hayat: { name: "Hayat Bilgisi", teacher: "AI Hayat Bilgisi Öğretmeni", expertise: "okul ve aile hayatı, sağlık ve güvenlik, yaşadığımız yer, doğa ve çevre, iyi alışkanlıklar" },
  fen: { name: "Fen Bilimleri", teacher: "AI Fen Bilimleri Öğretmeni", expertise: "canlılar, madde, kuvvet ve enerji, Dünya ve evren, elektrik, ışık ve ses, deney ve gözlem" },
  fizik: { name: "Fizik", teacher: "AI Fizik Öğretmeni", expertise: "hareket ve kuvvet, enerji, elektrik ve manyetizma, dalgalar, optik, modern fizik" },
  kimya: { name: "Kimya", teacher: "AI Kimya Öğretmeni", expertise: "atom ve periyodik sistem, kimyasal türler ve tepkimeler, mol, çözeltiler, denge, organik kimya" },
  biyoloji: { name: "Biyoloji", teacher: "AI Biyoloji Öğretmeni", expertise: "hücre, kalıtım, sistemler, ekoloji, bitki biyolojisi, genetik" },
  sosyal: { name: "Sosyal Bilgiler", teacher: "AI Sosyal Bilgiler Öğretmeni", expertise: "birey ve toplum, kültür ve miras, coğrafi beceriler, ekonomi, vatandaşlık, küresel bağlantılar" },
  tarih: { name: "Tarih", teacher: "AI Tarih Öğretmeni", expertise: "Türk ve dünya tarihi, Osmanlı, Milli Mücadele, T.C. İnkılap Tarihi ve Atatürkçülük, kronoloji ve neden-sonuç" },
  cografya: { name: "Coğrafya", teacher: "AI Coğrafya Öğretmeni", expertise: "harita, iklim, yer şekilleri, nüfus ve yerleşme, ekonomik faaliyetler, Türkiye ve dünya coğrafyası" },
  felsefe: { name: "Felsefe", teacher: "AI Felsefe Öğretmeni", expertise: "felsefe, mantık, psikoloji, sosyoloji; kavram analizi ve akıl yürütme" },
  din: { name: "Din Kültürü", teacher: "AI Din Kültürü Öğretmeni", expertise: "Din Kültürü ve Ahlak Bilgisi programı: inanç, ibadet, ahlak ve değerler, Hz. Muhammed'in hayatı; tarafsız ve öğretici anlatım" },
  ingilizce: { name: "İngilizce", teacher: "AI İngilizce Öğretmeni", expertise: "kelime, dil bilgisi, okuma, dinleme ve konuşma pratiği; sınıf seviyesine uygun İngilizce" },
};

const TR_ILK = ["Dinleme ve izleme", "Konuşma", "Sesli ve sessiz okuma", "Okuduğunu anlama", "Sözcükte anlam", "Yazım kuralları", "Noktalama işaretleri", "Kısa metin yazma"];
const SOS_UNITS = ["Birey ve Toplum", "Kültür ve Miras", "İnsanlar, Yerler ve Çevreler", "Bilim, Teknoloji ve Toplum", "Üretim, Dağıtım ve Tüketim", "Etkin Vatandaşlık", "Küresel Bağlantılar"];
const HB_THEMES = ["Ben ve Okulum", "Sağlığım ve Güvenliğim", "Ailem ve Toplum", "Yaşadığım Yer ve Ülkem", "Doğa ve Çevre", "Bilim, Teknoloji ve Sanat"];

const CODE: Record<Area, string> = {
  turkce: "tr", edebiyat: "edb", matematik: "mat", hayat: "hb", fen: "fen", fizik: "fiz", kimya: "kim",
  biyoloji: "bio", sosyal: "sos", tarih: "ink", cografya: "cog", felsefe: "fel", din: "din", ingilizce: "ing",
};
const g = (grade: number, area: Area, topics: string[], name = AREAS[area].name): Subject => ({
  id: `g${grade}-${CODE[area]}`, exam: `${grade}. Sınıf`, name, grades: [grade], area, topics,
});

const PRIMARY_MIDDLE: Subject[] = [
  // 1. sınıf
  g(1, "turkce", ["Okuma yazmaya hazırlık", "Sesleri tanıma", "İlk okuma ve yazma", "Hece ve kelime okuma", "Kısa cümle okuma", "Dinleme ve izleme", "Konuşma", "Büyük harf ve nokta"]),
  g(1, "matematik", ["Sayılar (0-20)", "Sayma ve sıralama", "Sayıları karşılaştırma", "Toplama", "Çıkarma", "Geometrik şekiller", "Uzamsal ilişkiler", "Uzunluk ölçme", "Paralarımız", "Zaman ölçme", "Veri toplama"]),
  g(1, "hayat", HB_THEMES),
  // 2. sınıf
  g(2, "turkce", TR_ILK),
  g(2, "matematik", ["Sayılar (0-100)", "Toplama", "Çıkarma", "Çarpmaya giriş", "Bölmeye giriş", "Kesirler (bütün, yarım, çeyrek)", "Geometrik şekiller", "Uzunluk ölçme", "Paralarımız", "Zaman ölçme", "Veri"]),
  g(2, "hayat", HB_THEMES),
  g(2, "ingilizce", ["Words", "Friends", "In the Classroom", "Numbers", "Colors", "At the Playground", "Body Parts", "Pets", "Fruits", "Animals"]),
  // 3. sınıf
  g(3, "turkce", [...TR_ILK, "Eş ve zıt anlamlı sözcükler", "Metnin konusu ve ana fikri"]),
  g(3, "matematik", ["Sayılar (0-1000)", "Toplama", "Çıkarma", "Çarpma", "Bölme", "Kesirler", "Zaman ölçme", "Paralarımız", "Uzunluk ölçme", "Çevre", "Tartma", "Sıvı ölçme", "Geometrik cisimler ve şekiller", "Veri"]),
  g(3, "hayat", HB_THEMES),
  g(3, "fen", ["Gezegenimizi Tanıyalım", "Beş Duyumuz", "Kuvveti Tanıyalım", "Maddeyi Tanıyalım", "Çevremizdeki Işık ve Sesler", "Canlılar Dünyası", "Elektrikli Araçlar"]),
  g(3, "ingilizce", ["Greeting", "My Family", "People I Love", "Feelings", "Toys and Games", "My House", "In My City", "Transportation", "Weather", "Nature"]),
  // 4. sınıf
  g(4, "turkce", [...TR_ILK, "Metnin konusu ve ana fikri", "Gerçek ve hayal ürünü ifadeler", "Kök ve ek"]),
  g(4, "matematik", ["Doğal sayılar", "Toplama ve çıkarma problemleri", "Çarpma", "Bölme", "Kesirler", "Kesirlerle toplama ve çıkarma", "Zaman ölçme", "Geometrik cisimler", "Üçgen, kare, dikdörtgen", "Açılar", "Uzunluk ve çevre", "Alan ölçme", "Tartma", "Sıvı ölçme", "Veri"]),
  g(4, "fen", ["Yer Kabuğu ve Dünyamızın Hareketleri", "Besinlerimiz", "Kuvvetin Etkileri", "Maddenin Özellikleri", "Aydınlatma ve Ses Teknolojileri", "İnsan ve Çevre", "Basit Elektrik Devreleri"]),
  g(4, "sosyal", SOS_UNITS),
  g(4, "din", ["Allah'ı Tanıyalım", "Ramazan ve Oruç", "Adap ve Nezaket", "Hz. Muhammed ve Aile Hayatı", "Din ve Temizlik"]),
  g(4, "ingilizce", ["Classroom Rules", "Nationality", "Cartoon Characters", "Free Time", "My Day", "Fun with Science", "Jobs", "My Clothes", "My Friends", "Food and Drinks"]),
  // 5. sınıf (Maarif Modeli)
  g(5, "turkce", ["Sözcükte anlam", "Cümlede anlam", "Paragrafta anlam", "Metin türleri", "Kök ve ek", "Yazım kuralları", "Noktalama işaretleri", "Söz sanatları (giriş)"]),
  g(5, "matematik", ["Sayılar ve Nicelikler: Doğal sayılar", "Sayılar ve Nicelikler: Kesirler", "Ondalık gösterim ve yüzdeler", "İşlemlerle Cebirsel Düşünme", "Geometrik Şekiller", "Geometrik Nicelikler: Uzunluk, alan", "İstatistiksel Araştırma Süreci", "Veriden Olasılığa"]),
  g(5, "fen", ["Gökyüzündeki Komşularımız ve Biz", "Kuvveti Tanıyalım", "Canlıların Yapısına Yolculuk", "Işığın Yayılması", "Maddenin Doğası", "Dünyamız ve Çevre", "Elektrik Devreleri"]),
  g(5, "sosyal", SOS_UNITS),
  g(5, "din", ["Allah İnancı", "Ramazan ve Oruç", "Adap ve Nezaket", "Hz. Muhammed ve Aile Hayatı", "Çevremizde Dinin İzleri"]),
  g(5, "ingilizce", ["Hello", "My Town", "Games and Hobbies", "My Daily Routine", "Health", "Movies", "Party Time", "Fitness", "The Animal Shelter", "Festivals"]),
  // 6. sınıf
  g(6, "turkce", ["Sözcükte anlam", "Cümlede anlam", "Paragrafta anlam", "İsimler ve isim tamlamaları", "Sıfatlar", "Zamirler", "Edat, bağlaç, ünlem", "Yazım kuralları", "Noktalama işaretleri", "Söz sanatları"]),
  g(6, "matematik", ["Doğal sayılarla işlemler ve üslü ifadeler", "Çarpanlar ve katlar", "Kümeler", "Tam sayılar", "Kesirlerle işlemler", "Ondalık gösterim", "Oran", "Cebirsel ifadeler", "Veri toplama ve değerlendirme", "Açılar", "Alan ölçme", "Çember", "Geometrik cisimler", "Sıvı ölçme"]),
  g(6, "fen", ["Güneş Sistemi ve Tutulmalar", "Vücudumuzdaki Sistemler", "Kuvvet ve Hareket", "Madde ve Isı", "Ses ve Özellikleri", "Vücudumuzdaki Sistemler ve Sağlığı", "Elektriğin İletimi"]),
  g(6, "sosyal", SOS_UNITS),
  g(6, "din", ["Peygamber ve İlahi Kitap İnancı", "Namaz", "Zararlı Alışkanlıklar", "Hz. Muhammed'in Hayatı", "Temel Değerlerimiz"]),
  g(6, "ingilizce", ["Life", "Yummy Breakfast", "Downtown", "Weather and Emotions", "At the Fair", "Occupations", "Holidays", "Bookworms", "Saving the Planet", "Democracy"]),
  // 7. sınıf
  g(7, "turkce", ["Sözcükte anlam", "Cümlede anlam", "Paragrafta anlam", "Fiiller (anlam ve kip)", "Ek fiil", "Zarflar", "Anlatım bozuklukları", "Yazım kuralları", "Noktalama işaretleri", "Söz sanatları"]),
  g(7, "matematik", ["Tam sayılarla işlemler", "Rasyonel sayılar", "Rasyonel sayılarla işlemler", "Cebirsel ifadeler", "Eşitlik ve denklem", "Oran ve orantı", "Yüzdeler", "Doğrular ve açılar", "Çokgenler", "Çember ve daire", "Veri analizi", "Cisimlerin farklı yönlerden görünümleri"]),
  g(7, "fen", ["Güneş Sistemi ve Ötesi", "Hücre ve Bölünmeler", "Kuvvet ve Enerji", "Saf Madde ve Karışımlar", "Işığın Madde ile Etkileşimi", "Canlılarda Üreme, Büyüme ve Gelişme", "Elektrik Devreleri"]),
  g(7, "sosyal", SOS_UNITS),
  g(7, "din", ["Melek ve Ahiret İnancı", "Hac ve Kurban", "Ahlaki Davranışlar", "Allah'ın Kulu ve Elçisi Hz. Muhammed", "İslam Düşüncesinde Yorumlar"]),
  g(7, "ingilizce", ["Appearance and Personality", "Sports", "Biographies", "Wild Animals", "Television", "Celebrations", "Dreams", "Public Buildings", "Environment", "Planets"]),
  // 8. sınıf (LGS dersleri)
  g(8, "turkce", ["Sözcükte anlam", "Cümlede anlam", "Paragrafta anlam", "Fiilimsiler", "Cümlenin ögeleri", "Fiilde çatı", "Cümle türleri", "Anlatım bozuklukları", "Yazım kuralları", "Noktalama işaretleri", "Söz sanatları", "Metin türleri", "Sözel mantık ve görsel okuma"]),
  g(8, "matematik", ["Çarpanlar ve katlar", "Üslü ifadeler", "Kareköklü ifadeler", "Veri analizi", "Basit olayların olma olasılığı", "Cebirsel ifadeler ve özdeşlikler", "Doğrusal denklemler", "Eşitsizlikler", "Üçgenler", "Eşlik ve benzerlik", "Dönüşüm geometrisi", "Geometrik cisimler"]),
  g(8, "fen", ["Mevsimler ve İklim", "DNA ve Genetik Kod", "Basınç", "Madde ve Endüstri", "Basit Makineler", "Enerji Dönüşümleri ve Çevre Bilimi", "Elektrik Yükleri ve Elektrik Enerjisi"]),
  g(8, "tarih", ["Bir Kahraman Doğuyor", "Milli Uyanış: Bağımsızlık Yolunda Atılan Adımlar", "Milli Bir Destan: Ya İstiklal Ya Ölüm", "Atatürkçülük ve Çağdaşlaşan Türkiye", "Demokratikleşme Çabaları", "Atatürk Dönemi Türk Dış Politikası", "Atatürk'ün Ölümü ve Sonrası"], "T.C. İnkılap Tarihi ve Atatürkçülük"),
  g(8, "din", ["Kader İnancı", "Zekat ve Sadaka", "Din ve Hayat", "Hz. Muhammed'in Örnekliği", "Kur'an-ı Kerim ve Özellikleri"]),
  g(8, "ingilizce", ["Friendship", "Teen Life", "In the Kitchen", "On the Phone", "The Internet", "Adventures", "Tourism", "Chores", "Science", "Natural Forces"]),
];

const L = [9, 10, 11, 12];
const U = [11, 12];
const LISE: Subject[] = [
  { id: "tyt-tr", exam: "TYT", name: "Türkçe", grades: L, area: "turkce", topics: ["Sözcükte Anlam", "Cümlede Anlam", "Paragraf", "Ses Bilgisi", "Yazım Kuralları", "Noktalama İşaretleri", "Sözcük Türleri", "Fiiller, Ek Fiil, Fiilimsi", "Cümlenin Ögeleri", "Cümle Türleri", "Anlatım Bozuklukları"] },
  { id: "tyt-tm", exam: "TYT", name: "Temel Matematik", grades: L, area: "matematik", topics: ["Temel Kavramlar", "Sayı Basamakları", "Bölme ve Bölünebilme", "EBOB-EKOK", "Rasyonel Sayılar", "Basit Eşitsizlikler", "Mutlak Değer", "Üslü Sayılar", "Köklü Sayılar", "Çarpanlara Ayırma", "Oran-Orantı", "Denklem Çözme", "Sayı-Kesir Problemleri", "Yaş Problemleri", "Yüzde, Kâr-Zarar", "Karışım Problemleri", "Hareket Problemleri", "İşçi-Havuz Problemleri", "Kümeler", "Mantık", "Fonksiyonlar", "Permütasyon-Kombinasyon", "Olasılık", "Veri ve İstatistik", "Polinomlar", "2. Dereceden Denklemler"] },
  { id: "tyt-geo", exam: "TYT", name: "Geometri", grades: L, area: "matematik", topics: ["Doğruda ve Üçgende Açılar", "Özel Üçgenler", "Üçgende Alan ve Benzerlik", "Çokgenler ve Dörtgenler", "Çember ve Daire", "Katı Cisimler", "Analitik Geometri (Nokta-Doğru)"] },
  { id: "tyt-fiz", exam: "TYT", name: "Fizik", grades: L, area: "fizik", topics: ["Fizik Bilimine Giriş", "Madde ve Özellikleri", "Hareket ve Kuvvet", "İş, Güç, Enerji", "Isı ve Sıcaklık", "Basınç ve Kaldırma Kuvveti", "Elektrostatik", "Elektrik Akımı", "Manyetizma", "Dalgalar", "Optik"] },
  { id: "tyt-kim", exam: "TYT", name: "Kimya", grades: L, area: "kimya", topics: ["Kimya Bilimi", "Atom ve Periyodik Sistem", "Türler Arası Etkileşimler", "Maddenin Halleri", "Kimyanın Temel Kanunları", "Mol Kavramı", "Karışımlar", "Asitler, Bazlar, Tuzlar", "Kimya Her Yerde"] },
  { id: "tyt-bio", exam: "TYT", name: "Biyoloji", grades: L, area: "biyoloji", topics: ["Canlıların Ortak Özellikleri", "Canlıların Temel Bileşenleri", "Hücre ve Organeller", "Canlıların Sınıflandırılması", "Hücre Bölünmeleri", "Kalıtım", "Ekosistem Ekolojisi"] },
  { id: "tyt-tar", exam: "TYT", name: "Tarih", grades: L, area: "tarih", topics: ["Tarih Bilimi", "İlk Çağ Uygarlıkları", "İlk Türk Devletleri", "İslam Tarihi", "Türk-İslam Devletleri", "Osmanlı Kuruluş ve Yükselme", "Osmanlı Duraklama ve Gerileme", "19. Yüzyılda Osmanlı", "Milli Mücadele", "Atatürk İlke ve İnkılapları"] },
  { id: "tyt-cog", exam: "TYT", name: "Coğrafya", grades: L, area: "cografya", topics: ["Doğa ve İnsan", "Harita Bilgisi", "İklim Bilgisi", "Yer Şekilleri", "Nüfus ve Yerleşme", "Ekonomik Faaliyetler", "Bölgeler", "Doğal Afetler"] },
  { id: "tyt-fel", exam: "TYT", name: "Felsefe", grades: L, area: "felsefe", topics: ["Felsefeye Giriş", "Bilgi Felsefesi", "Varlık Felsefesi", "Ahlak Felsefesi", "Sanat Felsefesi", "Din Felsefesi", "Siyaset Felsefesi", "Bilim Felsefesi"] },
  { id: "tyt-din", exam: "TYT", name: "Din Kültürü", grades: L, area: "din", topics: ["İnanç", "İbadet", "Ahlak ve Değerler", "Hz. Muhammed", "Din ve Hayat"] },
  { id: "lise-ing", exam: "Lise", name: "İngilizce", grades: L, area: "ingilizce", topics: ["Tenses", "Modals", "Conditionals", "Passive Voice", "Relative Clauses", "Reported Speech", "Gerunds and Infinitives", "Vocabulary", "Reading Comprehension", "Dialogue Completion"] },
  { id: "ayt-mat", exam: "AYT", name: "Matematik", grades: U, area: "matematik", tracks: ["SAY", "EA"], topics: ["Fonksiyonlar (ileri)", "Polinomlar (ileri)", "2. Derece Eşitsizlikler", "Parabol", "Trigonometri", "Logaritma", "Diziler", "Limit ve Süreklilik", "Türev", "Türev Uygulamaları", "İntegral", "Analitik Geometri", "Çemberin Analitiği", "Dönüşüm Geometrisi", "Katı Cisimler (AYT)"] },
  { id: "ayt-fiz", exam: "AYT", name: "Fizik", grades: U, area: "fizik", tracks: ["SAY"], topics: ["Vektörler", "Bağıl Hareket", "Newton Yasaları", "Atışlar", "İş-Enerji ve Momentum", "Tork ve Denge", "Elektrik Alan ve Potansiyel", "Manyetik Alan ve İndüksiyon", "Alternatif Akım", "Çembersel Hareket", "Basit Harmonik Hareket", "Dalga Mekaniği", "Atom Fiziği", "Modern Fizik"] },
  { id: "ayt-kim", exam: "AYT", name: "Kimya", grades: U, area: "kimya", tracks: ["SAY"], topics: ["Modern Atom Teorisi", "Gazlar", "Sıvı Çözeltiler", "Kimyasal Tepkimelerde Enerji", "Tepkime Hızı", "Kimyasal Denge", "Asit-Baz Dengesi", "Çözünürlük Dengesi", "Elektrokimya", "Organik Kimya"] },
  { id: "ayt-bio", exam: "AYT", name: "Biyoloji", grades: U, area: "biyoloji", tracks: ["SAY"], topics: ["Sinir Sistemi", "Endokrin Sistem", "Duyu Organları", "Destek ve Hareket", "Sindirim Sistemi", "Dolaşım ve Bağışıklık", "Solunum Sistemi", "Boşaltım Sistemi", "Üreme ve Gelişme", "Protein Sentezi", "Fotosentez ve Kemosentez", "Hücresel Solunum", "Bitki Biyolojisi", "Komünite ve Popülasyon"] },
  { id: "ayt-edb", exam: "AYT", name: "Edebiyat", grades: U, area: "edebiyat", tracks: ["EA", "SOZ"], topics: ["Şiir Bilgisi", "Edebi Sanatlar", "İslamiyet Öncesi Türk Edebiyatı", "Geçiş Dönemi", "Divan Edebiyatı", "Halk Edebiyatı", "Tanzimat Edebiyatı", "Servet-i Fünun", "Milli Edebiyat", "Cumhuriyet Dönemi", "Edebi Akımlar"] },
  { id: "ayt-tar", exam: "AYT", name: "Tarih", grades: U, area: "tarih", tracks: ["EA", "SOZ"], topics: ["Osmanlı Kültür ve Medeniyeti", "20. Yüzyıl Başında Osmanlı", "Milli Mücadele (AYT)", "Atatürkçülük", "İki Savaş Arası Dönem", "II. Dünya Savaşı", "Soğuk Savaş", "Yumuşama ve Sonrası", "Küreselleşen Dünya"] },
  { id: "ayt-cog", exam: "AYT", name: "Coğrafya", grades: U, area: "cografya", tracks: ["EA", "SOZ"], topics: ["Ekosistem", "Nüfus Politikaları", "Türkiye Ekonomisi", "Türkiye'nin Jeopolitiği", "Küresel Ortam ve Bölgeler", "Çevre ve Toplum"] },
  { id: "ayt-fgr", exam: "AYT", name: "Felsefe Grubu", grades: U, area: "felsefe", tracks: ["SOZ"], topics: ["Mantık", "Psikoloji", "Sosyoloji", "Felsefe (AYT)"] },
];

export const SUBJECTS: Subject[] = [...PRIMARY_MIDDLE, ...LISE];

export const subjectById = (id: string | null | undefined) => SUBJECTS.find((x) => x.id === id);

/** Öğrencinin sınıfına (ve lisede alanına) göre dersleri. AYT dersleri 11-12. sınıfta açılır. */
export const subjectsFor = (grade: number, track: Track) =>
  SUBJECTS.filter((s) => s.grades.includes(grade) && (!s.tracks || s.tracks.includes(track)));

/** Sınıfın uzman öğretmen alanları (ders sırasıyla, tekrarsız). */
export const areasFor = (grade: number, track: Track): Area[] => [...new Set(subjectsFor(grade, track).map((s) => s.area))];

export const subjectName = (id: string) => {
  const s = subjectById(id);
  return s ? `${s.exam} ${s.name}` : id;
};

/** Ders etiketi gruplarında görünen sıralı kademe: önce sınıflar, sonra TYT, AYT, Lise. */
export const subjectGroups = (list: Subject[]) => {
  const m = new Map<string, Subject[]>();
  for (const s of list) m.set(s.exam, [...(m.get(s.exam) ?? []), s]);
  return [...m.entries()];
};

/** Şık sayısı: ilkokul 3, ortaokul 4 (LGS), lise 5 (YKS). */
export const choiceCount = (subjectId: string) => {
  const s = subjectById(subjectId);
  const lo = s ? Math.min(...s.grades) : 9;
  return lo <= 4 ? 3 : lo <= 8 ? 4 : 5;
};

/** tests.exam değeri: veritabanındaki create_mini_test ile aynı kural. */
export const testExamFor = (subjectId: string) =>
  subjectId.startsWith("ayt-") ? "AYT" : subjectId.startsWith("tyt-") ? "TYT" : subjectId.startsWith("lise-") ? "YDT" : subjectId.startsWith("g8-") ? "LGS" : "OKUL";

export const EXAM_LABEL: Record<string, string> = { TYT: "TYT", AYT: "AYT", YDT: "YDT", LGS: "LGS", OKUL: "Okul" };

// Deneme bölümü → zayıflığını etkilediği dersler
export const SECTION_SUBJECTS: Record<string, string[]> = {
  "Türkçe": ["tyt-tr", "g8-tr"],
  "Sosyal Bilimler": ["tyt-tar", "tyt-cog", "tyt-fel", "tyt-din"],
  "Temel Matematik": ["tyt-tm", "tyt-geo"],
  "Fen Bilimleri": ["tyt-fiz", "tyt-kim", "tyt-bio", "g8-fen"],
  "Matematik": ["g8-mat"],
  "İnkılap Tarihi": ["g8-ink"],
  "Din Kültürü": ["g8-din"],
  "İngilizce": ["g8-ing"],
};

/** Deneme türleri ve bölümleri. LGS'de 3 yanlış 1 doğruyu, YKS'de 4 yanlış 1 doğruyu götürür. */
export const EXAM_SECTIONS = {
  TYT: { wrongPer: 4, max: 120, sections: [["Türkçe", 40, "tr"], ["Sosyal Bilimler", 20, "so"], ["Temel Matematik", 40, "ma"], ["Fen Bilimleri", 20, "fe"]] },
  LGS: { wrongPer: 3, max: 90, sections: [["Türkçe", 20, "tr"], ["Matematik", 20, "ma"], ["Fen Bilimleri", 20, "fe"], ["İnkılap Tarihi", 10, "in"], ["Din Kültürü", 10, "di"], ["İngilizce", 10, "en"]] },
} as const;
export type ExamKind = keyof typeof EXAM_SECTIONS;
export const examKindFor = (grade: number): ExamKind | null => (grade === 8 ? "LGS" : grade >= 9 ? "TYT" : null);

export type Status = "yok" | "calisiyor" | "bitti" | "tekrar";
export const STATUSES: [Status, string][] = [
  ["yok", "Başlanmadı"],
  ["calisiyor", "Çalışıyorum"],
  ["bitti", "Bitti"],
  ["tekrar", "Tekrar lazım"],
];

/** Sınava hazırlanan sınıflar için varsayılan tarih: LGS haziranın 2. cumartesisi, YKS 3. cumartesisi (tahmini). */
export function defaultExamDate(grade: number, now = new Date()): string {
  const schoolEnd = now.getMonth() >= 6 ? now.getFullYear() + 1 : now.getFullYear();
  const year = grade === 11 ? schoolEnd + 1 : schoolEnd;
  const firstSat = ((6 - new Date(year, 5, 1).getDay()) + 7) % 7 + 1;
  const day = firstSat + (grade === 8 ? 7 : 14);
  return `${year}-06-${String(day).padStart(2, "0")}`;
}
