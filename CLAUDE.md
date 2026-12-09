# AIOkul için çalışma notları

- Ürün dili Türkçe; arayüz metinleri, commit mesajları ve dokümanlar Türkçe yazılır. Kod tanımlayıcıları İngilizce veya ASCII Türkçe olabilir.
- Öğrenci verisi öğrenciye aittir. Yeni bir tablo öğrenci verisi tutuyorsa `student_id` ile tutulur ve okuma politikası `can_view_student(student_id, '<kapsam>')` kullanır.
- Her yeni tabloda RLS açılır ve `supabase/tests/rls_test.sql` içine en az bir "görebilir" ve bir "göremez" testi eklenir.
- Kamera görüntüsü saklanmaz; yalnızca yapılandırılmış sonuç (adım, hata türü, süre) yazılır.
- 18 yaş altı kullanıcılar için kamera ve AI özellikleri veli izni olmadan açılmaz.
