# Shajara

React + Vite frontend va Express + SQLite backend asosida qurilgan oilaviy shajara ilovasi.

## Asosiy imkoniyatlar

- Ro'yxatdan o'tish va kirish
- Avtomatik UNIQUE ID yaratish (`aa000001`, `aa000002`, ...)
- Profil va avatar boshqaruvi
- Profil va node rasmini qo'shish yoki olib tashlash
- React Flow asosidagi interaktiv daraxt
- Oddiy tugun qo'shish va ID orqali taklif yuborish
- Takliflarni qabul qilish/rad etish
- Tugun bio va commentlar
- Har bir o'zgarish uchun arxiv tarixi
- SQLite bazaga saqlash

## Ishga tushirish

```bash
npm install
npm run dev
```

Bu holatda:

- Frontend: `http://localhost:5173`
- Backend API: `http://localhost:3001`

## Production build

```bash
npm run build
npm start
```

## Muhit o'zgaruvchilari

- `PORT` - backend porti
- `CLIENT_ORIGIN` - frontend origin
- `DB_PATH` - SQLite fayl manzili
- `DATA_DIR` - ma'lumotlar papkasi
- `UPLOAD_DIR` - yuklangan fayllar papkasi

## Fayl tuzilmasi

- `src/` — React frontend
- `server/` — Express API, auth, SQLite va family graph logikasi
- `uploads/avatars/` — yuklangan rasmlar
- `data/shajara.sqlite` — lokal ma'lumotlar bazasi
