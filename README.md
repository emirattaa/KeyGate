# KeyGate

Serverless reklam tabanlı erişim anahtarı (Key) dağıtım sistemi.

## Kurulum

1. **Supabase**: Yeni proje oluştur, `supabase_schema.sql` içeriğini SQL Editor'de çalıştır.
2. **GitHub**: Bu klasördeki tüm dosyaları yeni bir GitHub deposuna yükle.
3. **Vercel**: GitHub deposunu Vercel'e bağla ve `Settings > Environment Variables` altına şu 3 değişkeni ekle:
   - `SUPABASE_URL`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `ADMIN_SECRET`
4. **Yayınla**: Deploy tamamlandığında ana sayfa (`/`) kullanıcılar için, `/admin` ise yönetim paneli için hazır olur.
