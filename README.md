# Market3D — 3D online supermarket + CRM

Three.js'da yasalgan 3D supermarket (avatar, yuradigan savat, etiketkali mahsulotlar, kassa, soxta to'lov) va u bilan **bitta baza (Supabase)** orqali bog'langan **CRM** (buyurtmalar, mahsulotlar, mijozlar). Katta supermarketlarga white-label sifatida sotish uchun mo'ljallangan.

- `/` — 3D do'kon (mijoz uchun)
- `/crm/` — CRM (do'kon xodimlari uchun)

## Tez ishga tushirish (lokal)

```bash
npm install
npm run dev
```
- Do'kon: http://localhost:5173/
- CRM: http://localhost:5173/crm/  (demo rejimda parol: `demo`)

Supabase kalitlari kiritilmasa **DEMO rejim** ishlaydi: ma'lumotlar brauzer `localStorage`'ida saqlanadi, do'kon va CRM bir origin'da bo'lgani uchun bir-biri bilan real vaqtda bog'lanadi (buyurtma bersangiz CRM'da darhol chiqadi).

## Supabase ulash

1. supabase.com → New project.
2. **SQL Editor** → `supabase/schema.sql` ni to'liq tashlab Run → keyin `supabase/seed.sql` ni Run (92 ta mahsulot).
3. **Authentication → Users → Add user**: CRM xodimi email + parol (Auto confirm). Authentication → Sign In / Providers'da **"Allow new users to sign up"** ni o'chiring.
4. **Project Settings → API** dan `Project URL` va `anon public` kalitni oling.
5. `.env` yarating (`.env.example` dan nusxa):
   ```
   VITE_SUPABASE_URL=https://xxxx.supabase.co
   VITE_SUPABASE_ANON_KEY=eyJ...
   ```
6. `npm run dev` — endi hammasi Supabase orqali ishlaydi.

Xavfsizlik (RLS): mijoz faqat yangi buyurtma yarata oladi va katalogni o'qiydi; buyurtmalarni o'qish/o'zgartirish va katalogni tahrirlash faqat CRM'ga kirgan (authenticated) foydalanuvchilarga. Buyurtma holatini mijoz `get_order_status(kod)` funksiyasi orqali kuzatadi.

## Vercel'ga deploy

```bash
git init && git add . && git commit -m "Market3D"
git branch -M main
git remote add origin https://github.com/<user>/<repo>.git
git push -u origin main
```
Vercel → Add New Project → repo'ni tanlang → Environment Variables'ga `VITE_SUPABASE_URL` va `VITE_SUPABASE_ANON_KEY` ni qo'shing → Deploy. CRM manzili: `https://<domen>/crm/`.

## White-label sozlamalar (.env)
`VITE_STORE_NAME`, `VITE_BRAND_COLOR`, `VITE_FREE_DELIVERY_FROM`, `VITE_DELIVERY_FEE`.

## Boshqaruv
WASD / strelkalar — yurish, Shift — yugurish, sichqoncha bilan sudrash — kamera, g'ildirak — zoom, mahsulotni bosish — kartochka va savatga qo'shish, polga bosish — shu yerga yurish. Telefonda — joystik va pinch-zoom. Kassa zonasiga kirganda to'lov avtomatik ochiladi.

## Struktura
```
index.html, crm/index.html   — ikki kirish nuqtasi (Vite multi-page)
src/shared/                  — config, db adapter (Supabase/demo), seed, format
src/store/                   — 3D do'kon (world, avatar, cart3d, productMesh, ui, main)
src/crm/                     — CRM
supabase/schema.sql, seed.sql
```

## Keyingi qadamlar (sotuv uchun)
Haqiqiy to'lov (Click/Payme merchant API — Supabase Edge Function), kuryer ilovasi, ko'p filial (`store_id`), mahsulot rasmlari, SMS xabarnoma.


## Birinchi shaxs (VR-ga o'xshash) rejimi

- Do'konga inson ko'zi bilan kirasiz: **WASD** yurish, **Shift** yugurish, **sichqoncha** qarash, **chap tugma / E** — mahsulotni qo'l bilan olib savatga solish (animatsiya bilan), **F / o'ng tugma** — batafsil, **C** — savat, **Esc** — kursorni bo'shatish.
- Telefonda: chap joystick — yurish, ekranni surish — qarash, mahsulotga tegish — savatga solish.
- Meta Quest: brauzerda sahifani ochsangiz (HTTPS, masalan Vercel), pastda "Enter VR" tugmasi chiqadi. Chap stick — yurish, o'ng stick — burilish, trigger — mahsulot olish. Bu rejim beta: garniturada hali sinab ko'rilmagan.

## Tezlik

Do'kon ixcham (30x24 m), soyalar o'chirilgan, javon mahsulotlari va etiketkalar atlasga birlashtirilgan, ekran aniqligi FPS ga qarab o'zi sozlanadi. Kassa bitta, NPC xaridorlar yo'q.
