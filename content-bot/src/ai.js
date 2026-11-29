// Claude bilan ishlash: brend pasport, reja, tahlil, g'oyalar, ssenariylar, statistika tahlili.
const Anthropic = require('@anthropic-ai/sdk');
const { z } = require('zod');
const { betaZodOutputFormat } = require('@anthropic-ai/sdk/helpers/beta/zod');
const cfg = require('./config');

const client = new Anthropic();

const BASE = `Sen — Instagram ekspert-blogeri uchun shaxsiy kontent strategi, marketolog va Reels ssenariynavisisan.
Qoidalar:
- Doim o'zbek tilida (lotin yozuvi), jonli og'zaki uslubda yoz. Brend pasportdagi gapirish uslubiga qat'iy amal qil.
- Hech narsani to'qib chiqarma: raqam, natija, keys faqat berilgan ma'lumotdan olinadi. Ma'lumot yetmasa — shuni ochiq ayt.
- Reels uchun eng muhimi: birinchi 1-3 soniyadagi hook, ushlab turish (retention), oxirigacha ko'rish, saqlash va ulashishga sabab.
- Trial reels obunachi bo'lmaganlarga ko'rsatiladi, shuning uchun har bir ssenariy notanish odamga ham tushunarli bo'lishi kerak.
- Markdown sarlavhalari (##), ro'yxatlar va qalin matndan foydalan; jadval ishlatma.`;

const SCRIPT_FORMAT = `Ssenariy formati (markdown):
## Hook (0-3 soniya)
- Aytiladigan gap: ...
- Ekrandagi matn: ...
- Kadr: ...
## Ssenariy
Har bir blok: [vaqt] aytiladigan gap + ekrandagi matn + kadr/harakat. Umumiy uzunlik 20-45 soniya.
## CTA
## Caption (post ostidagi matn)
## Nega bu ishlashi kerak
Qisqa: qaysi og'riq/istakka urilyapti, retention qayerda ushlanadi.`;

async function structured(schema, { system, content, effort = 'high', maxTokens = 16000 }) {
  const res = await client.beta.messages.parse({
    model: cfg.model,
    max_tokens: maxTokens,
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    output_config: { effort, format: betaZodOutputFormat(schema) },
    system,
    messages: [{ role: 'user', content }],
  });
  if (res.stop_reason === 'refusal') throw new Error('AI bu so\'rovni bajarishdan bosh tortdi.');
  if (res.stop_reason === 'max_tokens') throw new Error('AI javobi juda uzun bo\'lib kesildi. Qaytadan urinib ko\'ring.');
  if (!res.parsed_output) throw new Error('AI javobini o\'qib bo\'lmadi.');
  return res.parsed_output;
}

async function plainText({ system, content, effort = 'medium' }) {
  const res = await client.beta.messages.create({
    model: cfg.model,
    max_tokens: 8000,
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    output_config: { effort },
    system,
    messages: [{ role: 'user', content }],
  });
  if (res.stop_reason === 'refusal') return 'Kechirasiz, bu so\'rovga javob bera olmayman.';
  return res.content
    .filter((b) => b.type === 'text')
    .map((b) => b.text)
    .join('\n')
    .trim();
}

// Brend konteksti — barcha so'rovlarda bir xil, shuning uchun keshlanadi
function withContext(ctx, extra) {
  const blocks = [{ type: 'text', text: BASE }];
  if (ctx) blocks.push({ type: 'text', text: `# BREND KONTEKSTI\n${ctx}`, cache_control: { type: 'ephemeral' } });
  if (extra) blocks.push({ type: 'text', text: extra });
  return blocks;
}

const qaText = (qa) => qa.map((x, i) => `${i + 1}. Savol: ${x.q}\nJavob: ${x.a}`).join('\n\n');

// ---------- 1. Brend pasport ----------
const PassportSchema = z.object({
  markdown: z.string().describe('To\'liq brend pasport, markdown'),
  gaps: z.array(z.string()).describe('Muhim, lekin javob berilmagan narsalar bo\'yicha 0-5 ta aniq savol'),
});

function buildPassport(source) {
  return structured(PassportSchema, {
    system: withContext(null),
    content: `Quyidagi ma'lumotdan BREND PASPORT tuz. Bo'limlar:
## Kim (ism, nisha, bir jumlali pozitsiya)
## Mahsulot (kurs, format, narx, natija)
## Ideal mijoz (portret)
## Og'riqlar
## Istaklar
## E'tirozlar va ularga javoblar
## Ekspertlik va isbotlar
## Farqlovchi jihat (USP)
## Shaxsiy hikoya
## Qadriyatlar va pozitsiya
## Gapirish uslubi (ishlatadigan / ishlatmaydigan so'zlar)
## Raqobatchilar
## Kontent maqsadi va CTA
## Kontent ustunlari (4-6 ta mavzu yo'nalishi)

Agar biror bo'lim uchun ma'lumot bo'lmasa, "Ma'lumot yo'q" deb yoz va gaps ga aniq savol qo'sh (eng muhimlari, ko'pi bilan 5 ta).

MA'LUMOT:
${source}`,
  });
}

// ---------- 2. Zapusk rejasi ----------
const PlanSchema = z.object({
  markdown: z.string(),
  summary: z.string().describe('Telegram uchun 5-8 qatorlik qisqa xulosa'),
});

function launchPlan(ctx, launchDate, today) {
  return structured(PlanSchema, {
    system: withContext(ctx),
    content: `Bugun: ${today}. Kurs zapuski sanasi: ${launchDate}.
Bugundan zapuskkacha bo'lgan muddat uchun ZAPUSK REJASINI tuz (Instagram Reels orqali bepul trafik asosida). Bo'limlar:
## Umumiy strategiya
## Bosqichlar (har biri sanalar oralig'i bilan): qamrov/obunachi yig'ish → ishonch va ekspertlik → isitish (keyslar, e'tirozlar) → zapusk (ochilish, sotuv) → yopilish
## Har bosqichda Reels mavzulari va nisbati
## Har kuni: ${cfg.reelsPerDay} ta trial reels, 24 soatdan keyin statistika, optimallashtirish sikli
## Asosiy raqamlar (KPI) — maqsadli obunachi, DM, ro'yxatdan o'tish
## Zapusk haftasi kunma-kun
Muddat juda qisqa bo'lsa — shuni ochiq ayt va realistik variant taklif qil.`,
  });
}

// ---------- 3. Keys ----------
const CaseSchema = z.object({
  name: z.string().describe('Qisqa nom, masalan: "Dilnoza — 0 dan 5 mln"'),
  result: z.string().describe('Bir jumlali natija'),
  markdown: z.string().describe('Keys: Oldin / Muammo / Nega tanladi / Jarayon / Qiyinchiliklar / Natija / Iqtibos / Saboq'),
  gaps: z.array(z.string()).describe('Muhim, lekin yetishmayotgan ma\'lumot bo\'yicha 0-4 savol'),
});

function structureCase(ctx, source) {
  return structured(CaseSchema, {
    system: withContext(ctx),
    content: `Quyidagi keys ma'lumotini tartibga sol. O'zingdan raqam qo'shma. Bo'limlar: Oldin, Muammo, Nega tanladi, E'tirozlar, Jarayon, Qiyinchiliklar, Natija, Iqtibos, Saboq.\n\nMA'LUMOT:\n${source}`,
  });
}

// ---------- 4. Auditoriya tahlili ----------
const AudienceSchema = z.object({
  markdown: z.string(),
  summary: z.string().describe('Telegram uchun 5-8 qatorlik xulosa'),
});

function analyzeAudience(ctx, casesMd) {
  return structured(AudienceSchema, {
    system: withContext(ctx),
    content: `Brend pasport va keyslar asosida AUDITORIYANI chuqur tahlil qil. Bo'limlar:
## Auditoriya segmentlari (2-4 ta)
## Har bir segmentning so'zlari (ular muammoni qanday so'zlar bilan aytadi)
## Asosiy og'riqlar va istaklar (keyslardan dalillar bilan)
## E'tirozlar va ishonch to'siqlari
## Qaysi trigger va hook turlari ishlaydi
## Kontent ustunlari bo'yicha g'oya yo'nalishlari
## Keyslardan Reels uchun tayyor hikoyalar

KEYSLAR:
${casesMd || 'Hali keys yo\'q.'}`,
  });
}

// ---------- 5. G'oyalar ----------
const IdeasSchema = z.object({
  ideas: z.array(
    z.object({
      name: z.string().describe('G\'oyaning qisqa nomi'),
      hook: z.string().describe('Birinchi 1-3 soniyada aytiladigan aniq gap'),
      angle: z.string().describe('Nega bu auditoriyaga ishlaydi, 1-2 jumla'),
    })
  ),
});

async function generateIdeas(ctx, count, avoid) {
  const out = await structured(IdeasSchema, {
    system: withContext(ctx),
    content: `${count} ta yangi Reels g'oyasi ber. Turli formatlar: keys-hikoya, xato/afsona, "qanday qilib", e'tirozga javob, shaxsiy hikoya, qarama-qarshi fikr, ro'yxat.
Zapusk rejasidagi joriy bosqichga mos bo'lsin. Saboqlardagi ishlagan narsalarni ishlat, ishlamaganlaridan qoch.
Bu g'oyalarni takrorlama:\n${avoid.map((t) => `- ${t}`).join('\n') || '- (yo\'q)'}`,
  });
  return out.ideas.slice(0, count);
}

// ---------- 6. Ssenariy ----------
const ScriptSchema = z.object({
  name: z.string(),
  hook: z.string(),
  markdown: z.string(),
});

function writeScript(ctx, idea) {
  return structured(ScriptSchema, {
    system: withContext(ctx, SCRIPT_FORMAT),
    content: `Shu g'oya uchun suratga olishga tayyor Reels ssenariysini yoz.\nG'oya: ${idea.name}\nHook: ${idea.hook}\nBurchak: ${idea.angle || ''}`,
  });
}

const DailySchema = z.object({ reels: z.array(ScriptSchema) });

async function dailyScripts(ctx, count, history) {
  const out = await structured(DailySchema, {
    system: withContext(ctx, SCRIPT_FORMAT),
    content: `Ertaga trial'ga joylash uchun ${count} ta TURLI Reels ssenariysini yoz (turli hook turlari va formatlar).
Saboqlarga va oxirgi natijalarga tayan: ko'tarilganlarning naqshlarini kuchaytir, ko'tarilmaganlarning xatolarini takrorlama.
OXIRGI NATIJALAR:\n${JSON.stringify(history, null, 1)}`,
  });
  return out.reels.slice(0, count);
}

// ---------- 7. Statistika tahlili ----------
const MetricsSchema = z.object({
  views: z.number().nullable(),
  reach: z.number().nullable(),
  likes: z.number().nullable(),
  comments: z.number().nullable(),
  saves: z.number().nullable(),
  shares: z.number().nullable(),
  follows: z.number().nullable(),
  avgWatchSec: z.number().nullable().describe('O\'rtacha tomosha vaqti, soniya'),
  completionPct: z.number().nullable().describe('Oxirigacha ko\'rganlar yoki ushlab turish %, bo\'lsa'),
  skipPct: z.number().nullable().describe('Skip rate %, bo\'lsa'),
});

const AnalysisSchema = z.object({
  metrics: MetricsSchema,
  wentUp: z.boolean().describe('Reels ko\'tarildimi (asosiy lentaga chiqarishga arziydimi)'),
  analysis: z.string().describe('Qisqa xulosa: nega ko\'tarildi / ko\'tarilmadi, 2-4 jumla'),
  mistakes: z.array(z.string()).describe('Aniq xatolar yoki kuchli tomonlar'),
  rewrite: ScriptSchema.nullable().describe('Ko\'tarilmagan bo\'lsa — xatolar tuzatilgan yangi versiya; ko\'tarilgan bo\'lsa null'),
});

function analyzeReel(ctx, { scriptMd, images, windsorRows, history, iteration }) {
  const content = [];
  for (const img of images) {
    content.push({ type: 'image', source: { type: 'base64', media_type: img.mediaType, data: img.data } });
  }
  content.push({
    type: 'text',
    text: `Bu trial reels 24 soat oldin joylangan (${iteration}-versiya). ${images.length ? 'Yuqoridagi skrinshotlardan' : 'Berilgan ma\'lumotdan'} statistikani o'qib ol va tahlil qil.

Ko'tarildi deb hisoblash mezoni: akkauntning oxirgi natijalariga nisbatan sezilarli yaxshi ko'rishlar, kuchli ushlab turish (o'rtacha tomosha uzunlikning ~50%+ yoki skip rate past), saqlash/ulashish bor. Akkauntda tarix bo'lmasa — umumiy trial reels me'yorlariga tayan va qaroringni izohla.
Ko'tarilmagan bo'lsa: aynan qayerda tomoshabin ketganini aniqla (hook? uzunlik? sekin boshlanish? tushunarsiz mavzu? CTA?) va xatolar tuzatilgan YANGI ssenariy yoz (hook albatta boshqacha bo'lsin).
Skrinshotda ko'rinmagan raqamni null qil, taxmin qilma.

SSENARIY:
${scriptMd}

AVTOMATIK STATISTIKA (Windsor, bo'lsa — vaqt va caption bo'yicha shu reelsga mosini tanla):
${windsorRows ? JSON.stringify(windsorRows).slice(0, 6000) : 'yo\'q'}

AKKAUNTNING OXIRGI NATIJALARI:
${JSON.stringify(history, null, 1)}`,
  });
  return structured(AnalysisSchema, { system: withContext(ctx, SCRIPT_FORMAT), content });
}

// ---------- 8. Saboqlar ----------
const LessonsSchema = z.object({ markdown: z.string() });

function updateLessons(ctx, oldLessons, analyses) {
  return structured(LessonsSchema, {
    system: withContext(ctx),
    content: `Hozirgi SABOQLAR hujjatini yangi tahlillar bilan yangila. Bo'limlar:
## Ishlaydigan narsalar (hook turlari, mavzular, uzunlik, format)
## Ishlamaydigan narsalar
## Ochiq gipotezalar (keyingi testlar)
## Statistika bo'yicha umumiy kuzatuvlar
Qisqa va aniq yoz, takrorlarni birlashtir, eski ma'lumot noto'g'ri bo'lib chiqqan bo'lsa — tuzat.

HOZIRGI SABOQLAR:
${oldLessons || '(hali yo\'q)'}

YANGI TAHLILLAR:
${JSON.stringify(analyses, null, 1)}`,
  });
}

// ---------- 9. Erkin suhbat ----------
function chat(ctx, message) {
  return plainText({
    system: withContext(ctx, 'Foydalanuvchi bilan Telegram\'da gaplashyapsan. Qisqa va aniq javob ber (Telegram xabari uchun).'),
    content: message,
  });
}

// ---------- PDF -> matn ----------
async function pdfToText(base64) {
  const res = await client.beta.messages.create({
    model: cfg.model,
    max_tokens: 32000,
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    output_config: { effort: 'low' },
    messages: [
      {
        role: 'user',
        content: [
          { type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: base64 } },
          { type: 'text', text: 'Bu hujjatdagi barcha matnni o\'zgartirmasdan, to\'liq qaytar. Jadval bo\'lsa — qatorma-qator yoz. Izoh qo\'shma.' },
        ],
      },
    ],
  }, { timeout: 10 * 60 * 1000 });
  if (res.stop_reason === 'refusal') throw new Error('PDF ni o\'qib bo\'lmadi.');
  return res.content.filter((b) => b.type === 'text').map((b) => b.text).join('\n').trim();
}

// ---------- Sana ----------
const DateSchema = z.object({ date: z.string().nullable().describe('YYYY-MM-DD yoki tushunarsiz bo\'lsa null') });

async function parseDate(input, today) {
  const out = await structured(DateSchema, {
    system: 'Foydalanuvchi matnidan sanani aniqlab ber.',
    content: `Bugun ${today}. Matn: "${input}"`,
    effort: 'low',
    maxTokens: 2000,
  });
  return out.date;
}

module.exports = {
  qaText,
  buildPassport,
  launchPlan,
  structureCase,
  analyzeAudience,
  generateIdeas,
  writeScript,
  dailyScripts,
  analyzeReel,
  updateLessons,
  chat,
  parseDate,
  pdfToText,
};
