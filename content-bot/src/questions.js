// Bot so'raydigan savollar. Xohlagancha o'zgartiring — bot avtomatik moslashadi.

const PASSPORT = [
  'Ismingiz va Instagram\'da qanday nom bilan tanilasiz?',
  'Qisqacha: nima bilan shug\'ullanasiz? Bir-ikki jumlada.',
  'Qaysi mahsulotni sotmoqchisiz? (kurs nomi, formati, davomiyligi, narxi)',
  'Kursdan keyin o\'quvchi aniq qanday natijaga erishadi? Raqam bilan bo\'lsa yaxshi.',
  'Ideal mijozingiz kim? Yoshi, kasbi, shahri, daromadi, hozirgi holati.',
  'Uning eng katta 3 ta og\'rig\'i (muammosi) nima? Kechasi nima haqida o\'ylaydi?',
  'U nimani xohlaydi, orzusi nima? 6-12 oydan keyin o\'zini qayerda ko\'rmoqchi?',
  'U sizdan sotib olmaslik uchun qanday bahonalar (e\'tirozlar) aytadi?',
  'Sizning tajribangiz: nechta yil, nechta o\'quvchi/mijoz, eng katta natijalaringiz?',
  'Sizni raqobatchilardan nima ajratib turadi? Nega aynan sizdan o\'rganish kerak?',
  'Sizning shaxsiy hikoyangiz: qayerdan boshlagansiz, qanday qiyinchiliklardan o\'tgansiz?',
  'Qadriyatlaringiz va pozitsiyangiz: nimaga qarshisiz, nimani yoqlaysiz? (masalan: "tez boylik"ka qarshiman)',
  'Gapirish uslubingiz qanday? (do\'stona, qattiq, hazilkash, ekspert...) Qaysi so\'zlarni ko\'p ishlatasiz?',
  'Qaysi mavzularda gapirmaysiz yoki qaysi so\'zlarni ishlatmaysiz?',
  'Raqobatchilaringiz kimlar (2-3 ta akkaunt) va ularda nima yoqmaydi?',
  'Hozir Instagram\'da nechta obunachi bor va qaysi reels\'laringiz eng yaxshi ishlagan?',
  'Kontentdan asosiy maqsad nima? (obunachi, DM\'ga yozish, kursga ro\'yxat...) Qanday CTA ishlatasiz?',
];

const CASE = [
  'Bu keys kim haqida? (ism yoki taxallus, yoshi, kasbi, shahri)',
  'U sizga kelishidan oldin qanday holatda edi? Raqamlar bilan (daromad, ko\'nikma, natija).',
  'Uning asosiy muammosi va og\'rig\'i nima edi?',
  'Nega aynan sizni tanladi? Nima ishontirdi?',
  'U qanday e\'tirozlar bilan kelgan, qo\'rquvlari nima edi?',
  'O\'qish jarayonida nima qildingiz? Asosiy qadamlar, eng muhim burilish nuqtasi.',
  'Qanday qiyinchiliklar bo\'ldi va qanday yengildi?',
  'Yakuniy natija: aniq raqamlar va qancha vaqtda?',
  'U natija haqida o\'z so\'zlari bilan nima dedi? (iqtibos, otziv)',
  'Bu keysdan auditoriya uchun asosiy saboq nima?',
];

module.exports = { PASSPORT, CASE };
