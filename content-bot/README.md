# Kontent Zavodi — Telegram bot + Notion + Claude

Instagram Reels orqali bepul trafik yig'ish uchun shaxsiy kontent-yordamchi.
Bot sizni tanib oladi, zapuskni rejalashtiradi, keyslardan auditoriyani tushunadi,
har kuni ssenariy yozadi va trial reels statistikasiga qarab ularni optimallashtiradi.
Hamma narsa Notion'dagi **"Kontent Zavodi — @usmo_ai"** sahifasida saqlanadi.

## Bot qanday ishlaydi

**Tayyorgarlik (bir marta, `/start`):**

1. **Brend pasport.** Siz tanlaysiz: 17 ta savolga javob berasiz yoki tayyor hujjat / Notion link yuborasiz.
   Bot pasport tuzadi, yetishmayotgan joylar bo'yicha qo'shimcha savol beradi → Notion `Hujjatlar` bazasiga yozadi.
2. **Zapusk sanasi.** "Kurs qachon ishga tushadi?" → bot zapuskkacha bosqichma-bosqich reja tuzadi → Notion.
3. **Keyslar.** 10 ta savol yoki hujjat. Bir nechta keys qo'shish mumkin → Notion `Keyslar` bazasiga yoziladi.
4. **Auditoriya tahlili.** Pasport va keyslardan auditoriyani tahlil qiladi → Notion.
5. **G'oyalar.** 10 ta g'oya. "👍 Yoqdi" ni bossangiz (yoki xabarga "yoqdi" deb javob yozsangiz) — darhol ssenariy yozadi.

**Kunlik sikl (asosiy trafik manbai):**

```
Ssenariy (3 ta/kun) → suratga olasiz → Instagram'da TRIAL reels → "✅ Trialga joyladim"
        ↓ 24 soatdan keyin, har kuni 20:00 (Toshkent)
Bot statistika so'raydi → har bir reels uchun skrinshot tashlaysiz
        ↓
Claude skrinshotlarni o'qiydi va tahlil qiladi
   ├─ Ko'tarildi  → "Asosiy lentaga joylang"
   └─ Ko'tarilmadi → xatosini tuzatib v2 ni yozadi → ertaga yana trial
        ↓                         (3 marta ko'tarilmasa → arxiv)
"Saboqlar" hujjati yangilanadi → ertangi ssenariylar shu saboqlar asosida yoziladi
```

Windsor.ai API kaliti berilsa, bot statistikani avtomatik olishga ham harakat qiladi
(trial reels API'da ko'rinmasligi mumkin — unda skrinshot so'raydi).

## Buyruqlar

| Buyruq | Nima qiladi |
|---|---|
| `/start` | Tayyorgarlikni boshlash |
| `/reels` | Kunlik 3 ta ssenariy (qayta yozilganlar + yangilar) |
| `/goyalar` | 10 ta yangi g'oya |
| `/statistika` | Trial reels statistikasini hozir topshirish |
| `/keys` | Yangi keys qo'shish (auditoriya tahlili yangilanadi) |
| `/zapusk` | Zapusk sanasini o'zgartirish (reja qayta tuziladi) |
| `/pasport` | Brend pasportni qayta to'ldirish |
| `/holat` | Nechta reels rejada / trialda / ko'tarilgan |

Boshqa har qanday matn — brend kontekstini biladigan AI bilan oddiy suhbat.

## Nimalarni yuborish mumkin

- **Matn** — hamma joyda.
- **Ovozli xabar, audio fayl, dumaloq video** — bot matnga aylantiradi, "🎙 Tushundim: …" deb ko'rsatadi
  va xuddi yozgandek qabul qiladi (savollarga javob, keys, suhbat). `.env` da `ELEVENLABS_API_KEY`
  (o'zbek tilini yaxshiroq taniydi) yoki `OPENAI_API_KEY` kerak.
- **Hujjatlar** — PDF, Word (.docx), .txt, .md (20 MB gacha). Pasport va keys bosqichida, yoki savolga javob sifatida.
  Skanerlangan (rasm ko'rinishidagi) PDF dan ham Claude matnni o'qishga harakat qiladi.
- **Notion link** — sahifa botning integratsiyasiga ulangan bo'lishi kerak.
- **Skrinshotlar** — statistika vaqtida (rasm yoki fayl sifatida).

## Notion tuzilmasi (allaqachon yaratilgan)

- **Hujjatlar** — Brend pasport, Zapusk rejasi, Auditoriya tahlili, Saboqlar
- **Keyslar** — har bir keys alohida sahifa
- **G'oyalar** — holati: Yangi / Yoqdi / Ssenariy yozildi / Rad etildi
- **Reels** — ssenariy sahifa ichida; holat, iteratsiya, statistika raqamlari, tahlil

Notion'dagi matnni o'zingiz tahrirlashingiz mumkin — bot doim oxirgi versiyani o'qiydi.

## O'rnatish

1. **Telegram bot:** @BotFather → `/newbot` → tokenni oling.
2. **Claude API kaliti:** console.anthropic.com → API Keys.
3. **Notion integratsiya:** notion.so/profile/integrations → *New integration* → *Internal Integration Secret* ni oling.
   Keyin Notion'da **"Kontent Zavodi — @usmo_ai"** sahifasini oching → `•••` → *Connections* → shu integratsiyani qo'shing.
4. Sozlash:
   ```bash
   cd content-bot
   cp .env.example .env   # va qiymatlarni to'ldiring
   npm install
   npm start
   ```
5. Telegram'da botga `/start` yozing.

Bot 24/7 ishlashi kerak (kunlik 20:00 eslatma uchun): VPS, Railway, Render yoki shunga o'xshash
hostingda `npm start` buyrug'i bilan ishga tushiring. Suhbat holati `data/state.json` faylida saqlanadi —
hostingda bu papka o'chib ketmasligi kerak (persistent disk). Kontentning o'zi Notion'da, u yo'qolmaydi.

## Sozlamalar (`.env`)

| O'zgaruvchi | Standart | Izoh |
|---|---|---|
| `DAILY_TIME` | `20:00` | Statistika so'rash vaqti |
| `TIMEZONE` | `Asia/Tashkent` | |
| `REELS_PER_DAY` | `3` | Kuniga nechta ssenariy |
| `MAX_ITERATIONS` | `3` | Bir g'oya necha marta qayta yozilib sinaladi |
| `ALLOWED_USER_ID` | — | Faqat shu Telegram ID ga javob beradi |
| `WINDSOR_API_KEY` | — | Instagram statistikasini avtomatik olish |
| `ELEVENLABS_API_KEY` / `OPENAI_API_KEY` | — | Ovozli xabarlarni matnga aylantirish |

Savollarni o'zgartirish: `src/questions.js`.
