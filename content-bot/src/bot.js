const { Bot, InlineKeyboard } = require('grammy');
const { DateTime } = require('luxon');
const cfg = require('./config');
const store = require('./store');
const db = require('./notion');
const ai = require('./ai');
const windsor = require('./windsor');
const Q = require('./questions');
const media = require('./media');

const bot = new Bot(cfg.telegramToken);
const { REEL } = db;

// ================= yordamchilar =================
const now = () => DateTime.now().setZone(cfg.timezone);
const today = () => now().toISODate();
const tomorrow = () => now().plus({ days: 1 }).toISODate();

async function send(chatId, textStr, extra = {}) {
  const chunks = [];
  let rest = String(textStr || '');
  while (rest.length > 4000) {
    let cut = rest.lastIndexOf('\n', 4000);
    if (cut < 1000) cut = 4000;
    chunks.push(rest.slice(0, cut));
    rest = rest.slice(cut);
  }
  chunks.push(rest);
  let last;
  for (let i = 0; i < chunks.length; i++) {
    const isLast = i === chunks.length - 1;
    last = await bot.api.sendMessage(chatId, chunks[i] || '…', isLast ? extra : {});
  }
  return last;
}

const owner = () => store.get().ownerChatId;
const say = (t, extra) => send(owner(), t, extra);

async function busy(label, fn) {
  const chatId = owner();
  await say(`⏳ ${label}`);
  const timer = setInterval(() => bot.api.sendChatAction(chatId, 'typing').catch(() => {}), 4500);
  bot.api.sendChatAction(chatId, 'typing').catch(() => {});
  try {
    return await fn();
  } finally {
    clearInterval(timer);
  }
}

// Barcha AI so'rovlariga beriladigan brend konteksti (Notion'dan)
async function context() {
  const [passport, plan, audience, lessons] = await Promise.all([
    db.getDoc('Brend pasport'),
    db.getDoc('Zapusk rejasi'),
    db.getDoc('Auditoriya tahlili'),
    db.getDoc('Saboqlar'),
  ]);
  const parts = [];
  if (passport) parts.push(`## BREND PASPORT\n${passport.markdown}`);
  if (plan) {
    const days = plan.Sana ? Math.ceil(DateTime.fromISO(plan.Sana, { zone: cfg.timezone }).diff(now(), 'days').days) : null;
    parts.push(`## ZAPUSK REJASI (zapusk: ${plan.Sana || 'noma\'lum'}${days !== null ? `, ${days} kun qoldi` : ''})\n${plan.markdown}`);
  }
  if (audience) parts.push(`## AUDITORIYA TAHLILI\n${audience.markdown}`);
  if (lessons) parts.push(`## SABOQLAR (statistikadan)\n${lessons.markdown}`);
  parts.push(`Bugungi sana: ${today()}`);
  return parts.join('\n\n');
}

const notionLink = () => `https://www.notion.so/${cfg.notion.rootPageId}`;

// ================= kirish nazorati =================
bot.use(async (ctx, next) => {
  const uid = ctx.from && ctx.from.id;
  const s = store.get();
  const allowed = cfg.allowedUserId || s.ownerUserId;
  if (allowed && uid !== allowed) {
    if (ctx.chat && ctx.chat.type === 'private') await ctx.reply('Bu shaxsiy bot.');
    return;
  }
  if (!s.ownerUserId && uid) store.set({ ownerUserId: uid, ownerChatId: ctx.chat.id });
  else if (ctx.chat && ctx.chat.id !== s.ownerChatId) store.set({ ownerChatId: ctx.chat.id });
  return next();
});

// ================= 1-bosqich: Brend pasport =================
async function startPassport() {
  store.set({ step: 'passport_choice', answers: [], docBuffer: [], followUps: [], qIndex: 0 });
  await say(
    `Assalomu alaykum! Men sizning kontent-zavodingizman 🏭\n\nAvval sizni yaxshi tanib olishim kerak: kim ekansiz, nima sotasiz, nimangiz bilan boshqalardan farq qilasiz. Hammasini Notion'dagi "Brend pasport"ga yozib qo'yaman.\n\nQanday boshlaymiz?`,
    {
      reply_markup: new InlineKeyboard()
        .text('🗣 Savollarga javob beraman', 'pp:qa')
        .row()
        .text('📄 Tayyor hujjat / Notion link beraman', 'pp:doc'),
    }
  );
}

const skipKb = () => new InlineKeyboard().text('⏭ O\'tkazib yuborish', 'q:skip');

async function askQuestion(list, index, prefix) {
  await say(`${prefix} ${index + 1}/${list.length}\n\n${list[index]}`, { reply_markup: skipKb() });
}

async function finishPassport(source) {
  const res = await busy('Brend pasportni tuzyapman…', async () => ai.buildPassport(source));
  await db.upsertDoc('Brend pasport', 'Brend pasport', res.markdown);
  const s = store.get();
  if (res.gaps.length && s.step !== 'passport_followup') {
    store.set({ step: 'passport_followup', followUps: res.gaps, qIndex: 0, docBuffer: [source] });
    await say(`✅ Pasportning birinchi varianti Notion'ga saqlandi.\n\nYana ${res.gaps.length} ta aniqlashtiruvchi savolim bor:`);
    return askQuestion(res.gaps, 0, '❓ Qo\'shimcha savol');
  }
  await say(`✅ Brend pasport tayyor va Notion'ga saqlandi:\n${notionLink()}\n\nXohlasangiz, Notion'da o'zingiz tahrirlashingiz mumkin — men doim oxirgi versiyani o'qiyman.`);
  return startLaunch();
}

// ================= 2-bosqich: Zapusk =================
async function startLaunch() {
  store.set({ step: 'launch_date' });
  await say('📅 Kursingizni qachon ishga tushirmoqchisiz (zapusk sanasi)?\n\nMasalan: 15.02.2027 yoki "1-mart".');
}

async function handleLaunchDate(input) {
  let iso = null;
  const m = input.match(/(\d{1,2})[./-](\d{1,2})[./-](\d{4})/);
  if (m) iso = DateTime.fromObject({ day: +m[1], month: +m[2], year: +m[3] }).toISODate();
  else if (/^\d{4}-\d{2}-\d{2}$/.test(input.trim())) iso = input.trim();
  else iso = await ai.parseDate(input, today());
  if (!iso || !DateTime.fromISO(iso).isValid) return say('Sanani tushunmadim. Iltimos, 15.02.2027 ko\'rinishida yozing.');
  if (iso <= today()) return say('Bu sana o\'tib ketgan yoki bugun. Kelajakdagi sanani yozing.');

  const ctx = await context();
  const plan = await busy(`Zapusk rejasini tuzyapman (${iso})…`, () => ai.launchPlan(ctx, iso, today()));
  await db.upsertDoc('Zapusk rejasi', `Zapusk rejasi — ${iso}`, plan.markdown, { date: iso });
  await say(`✅ Zapusk rejasi Notion'ga saqlandi.\n\n${plan.summary}`);
  if (!store.get().onboardingDone) return startCase();
  store.set({ step: 'idle' });
}

// ================= 3-bosqich: Keyslar =================
async function startCase() {
  store.set({ step: 'case_choice', answers: [], docBuffer: [], followUps: [], qIndex: 0 });
  await say('📚 Endi keyslar. Oxirgi keysingiz haqida bilishim kerak — shu orqali auditoriyangizni tushunaman.\n\nQanday berasiz?', {
    reply_markup: new InlineKeyboard()
      .text('🗣 Savollarga javob beraman', 'cs:qa')
      .row()
      .text('📄 Hujjat / matn / Notion link', 'cs:doc'),
  });
}

async function finishCase(source) {
  const ctx = await context();
  const c = await busy('Keysni tahlil qilyapman…', () => ai.structureCase(ctx, source));
  const s = store.get();
  if (c.gaps.length && s.step !== 'case_followup') {
    store.set({ step: 'case_followup', followUps: c.gaps, qIndex: 0, docBuffer: [source] });
    await say(`Keysni tushundim. ${c.gaps.length} ta aniqlashtiruvchi savol:`);
    return askQuestion(c.gaps, 0, '❓ Qo\'shimcha savol');
  }
  await db.addCase(c.name, c.result, c.markdown);
  store.set({ step: 'case_more' });
  await say(`✅ Keys saqlandi: ${c.name}\nNatija: ${c.result}\n\nYana keys qo'shasizmi? Keys qancha ko'p bo'lsa, auditoriyani shuncha aniq tushunaman.`, {
    reply_markup: new InlineKeyboard().text('➕ Yana keys', 'cs:more').text('✅ Yetarli, tahlil qil', 'cs:done'),
  });
}

async function runAudienceAndIdeas() {
  store.set({ step: 'idle' });
  const casesMd = await db.allCasesMarkdown();
  const ctx = await context();
  const aud = await busy('Auditoriyangizni tahlil qilyapman…', () => ai.analyzeAudience(ctx, casesMd));
  await db.upsertDoc('Auditoriya tahlili', 'Auditoriya tahlili', aud.markdown);
  await say(`✅ Auditoriya tahlili Notion'ga saqlandi.\n\n${aud.summary}`);
  await sendIdeas(10);
  if (!store.get().onboardingDone) {
    store.set({ onboardingDone: true });
    await say(
      `🎉 Tayyorlov tugadi! Endi asosiy sikl:\n\n` +
        `1️⃣ Har kuni ${cfg.reelsPerDay} ta ssenariy beraman → suratga olib, Instagram'ga TRIAL reels qilib joylaysiz va "✅ Trialga joyladim" ni bosasiz.\n` +
        `2️⃣ Har kuni soat ${cfg.dailyTime} da kechagi trial reels'lar statistikasini so'rayman — har biriga skrinshot tashlaysiz.\n` +
        `3️⃣ Tahlil qilaman: ko'tarilgani → asosiy lentaga; ko'tarilmagani → xatosini tuzatib, qayta yozaman va yana trial'ga.\n` +
        `4️⃣ Har bir natijadan saboq olib, keyingi ssenariylarni yaxshilab boraman.\n\n` +
        `Buyruqlar:\n/reels — ${cfg.reelsPerDay} ta yangi ssenariy\n/goyalar — 10 ta yangi g'oya\n/statistika — statistikani hozir topshirish\n/keys — yangi keys qo'shish\n/zapusk — zapusk sanasini o'zgartirish\n/pasport — brend pasportni qayta to'ldirish\n/holat — umumiy holat\n\nBirinchi ssenariylar uchun /reels ni bosing.`
    );
  }
}

// ================= G'oyalar va ssenariy =================
async function sendIdeas(count) {
  const ctx = await context();
  const avoid = await db.recentIdeaTitles();
  const ideas = await busy(`${count} ta g'oya o'ylayapman…`, () => ai.generateIdeas(ctx, count, avoid));
  await say('💡 G\'oyalar. Yoqqanini "👍 Yoqdi" bilan belgilang yoki xabarga "yoqdi" deb javob yozing — darhol ssenariy yozaman.');
  for (const idea of ideas) {
    const page = await db.addIdea(idea);
    const msg = await say(`💡 ${idea.name}\n\n🎣 Hook: ${idea.hook}\n\n🎯 ${idea.angle}`, {
      reply_markup: new InlineKeyboard().text('👍 Yoqdi', `like:${page.id}`).text('👎', `skip:${page.id}`),
    });
    store.set({ messageIdea: { ...store.get().messageIdea, [msg.message_id]: page.id } });
  }
}

async function scriptFromIdea(ideaId) {
  const idea = await db.getPage(ideaId);
  await db.setIdeaStatus(ideaId, 'Yoqdi');
  const ctx = await context();
  const sc = await busy(`"${idea.Nomi}" uchun ssenariy yozyapman…`, () =>
    ai.writeScript(ctx, { name: idea.Nomi, hook: idea.Hook, angle: idea.Burchak })
  );
  const reel = await db.createReel({ name: sc.name, hook: sc.hook, script: sc.markdown, plannedDate: tomorrow() });
  await db.setIdeaStatus(ideaId, 'Ssenariy yozildi');
  await sendReel(reel.id, sc.name, sc.markdown, 1);
}

async function sendReel(reelId, name, scriptMd, iteration) {
  await say(`🎬 ${name}${iteration > 1 ? ` (v${iteration} — optimallashtirilgan)` : ''}\n\n${scriptMd}`, {
    reply_markup: new InlineKeyboard().text('✅ Trialga joyladim', `trial:${reelId}`),
  });
}

// Ertangi kun uchun ssenariylar: qayta yozilganlar + yangilar (jami reelsPerDay)
async function sendDailyScripts(targetDate = tomorrow()) {
  const planned = (await db.reelsByStatus(REEL.PLANNED)).filter((r) => r['Rejadagi sana'] === targetDate);
  const missing = Math.max(0, cfg.reelsPerDay - planned.length);
  if (missing > 0) {
    const ctx = await context();
    const history = await db.reelHistory();
    const scripts = await busy(`${missing} ta yangi ssenariy yozyapman…`, () => ai.dailyScripts(ctx, missing, history));
    for (const sc of scripts) {
      const r = await db.createReel({ name: sc.name, hook: sc.hook, script: sc.markdown, plannedDate: targetDate });
      planned.push({ ...r, Iteratsiya: 1, _md: sc.markdown });
    }
  }
  await say(`📋 ${targetDate} uchun ${planned.length} ta reels. Suratga oling, TRIAL qilib joylang va har biri ostidagi tugmani bosing:`);
  for (const r of planned) {
    const md = r._md || (await db.readMarkdown(r.id));
    await sendReel(r.id, r.Nomi, md, r.Iteratsiya || 1);
  }
}

// ================= Kunlik statistika sikli =================
async function runDaily({ manual = false } = {}) {
  if (!owner() || !store.get().onboardingDone) return;
  store.set({ lastDailyRun: today() });
  const trials = await db.reelsByStatus(REEL.TRIAL);
  const cutoff = now().minus({ hours: manual ? 0 : 20 });
  const due = trials.filter((r) => !r['Trial sanasi'] || DateTime.fromISO(r['Trial sanasi']) <= cutoff);

  if (!due.length) {
    if (manual) await say(trials.length ? 'Trial\'dagi reels\'lar hali 24 soat to\'lmagan.' : 'Hozir trial\'da reels yo\'q.');
    return sendDailyScripts();
  }
  store.set({ step: 'stats', stats: { queue: due.map((r) => r.id), index: 0, images: [], analyses: [] } });
  await say(`📊 Statistika vaqti! ${due.length} ta trial reels 24 soatdan beri turibdi.\n\nHar biri uchun Instagram'dagi statistika skrinshotlarini (ko'rishlar, ushlab turish/retention, layk, saqlash, ulashish) yuboring.`);
  return askNextStat();
}

async function askNextStat() {
  const s = store.get().stats;
  if (!s || s.index >= s.queue.length) return finishStats();
  const reel = await db.getPage(s.queue[s.index]);
  store.set({ stats: { ...s, images: [] } });
  await say(
    `📊 ${s.index + 1}/${s.queue.length}: «${reel.Nomi}»\nHook: ${reel.Hook || '-'}\n\nSkrinshotlarni yuboring (bir nechta bo'lishi mumkin), keyin "✅ Tayyor" ni bosing.${cfg.windsorApiKey ? '\nSkrinshotsiz "Tayyor" bossangiz — Windsor\'dan avtomatik olishga harakat qilaman.' : ''}`,
    { reply_markup: new InlineKeyboard().text('✅ Tayyor', 'st:done').text('⏭ O\'tkazish', 'st:skip') }
  );
}

async function analyzeCurrentStat() {
  const s = store.get().stats;
  const reelId = s.queue[s.index];
  const reel = await db.getPage(reelId);
  const windsorRows = await windsor.recentReels();
  if (!s.images.length && !windsorRows) {
    return say('Hali skrinshot yubormadingiz. Iltimos, statistika skrinshotlarini yuboring.');
  }
  const scriptMd = await db.readMarkdown(reelId);
  const ctx = await context();
  const history = await db.reelHistory();
  const iteration = reel.Iteratsiya || 1;
  const images = await Promise.all(s.images.map(downloadImage));
  const res = await busy(`«${reel.Nomi}» statistikasini tahlil qilyapman…`, () =>
    ai.analyzeReel(ctx, { scriptMd, images, windsorRows, history, iteration })
  );

  const summary = `${res.analysis}\n\n${res.mistakes.map((x) => `• ${x}`).join('\n')}`;
  await db.saveReelStats(reelId, res.metrics, res.wentUp, summary);
  const m = res.metrics;
  const nums = `👁 ${m.views ?? '-'} | ❤️ ${m.likes ?? '-'} | 💾 ${m.saves ?? '-'} | 🔁 ${m.shares ?? '-'} | ⏱ ${m.avgWatchSec ?? '-'}s`;
  const analyses = [...s.analyses, { nomi: reel.Nomi, hook: reel.Hook, iteratsiya: iteration, kotarildi: res.wentUp, metrics: m, tahlil: summary }];

  if (res.wentUp) {
    await db.setReelStatus(reelId, REEL.WON);
    await say(`🚀 «${reel.Nomi}» KO'TARILDI!\n${nums}\n\n${summary}\n\n👉 Endi uni asosiy lentaga joylang.`, {
      reply_markup: new InlineKeyboard().text('📌 Asosiy lentaga joyladim', `main:${reelId}`),
    });
  } else if (iteration >= cfg.maxIterations || !res.rewrite) {
    await db.setReelStatus(reelId, REEL.ARCHIVE);
    await say(`📉 «${reel.Nomi}» ko'tarilmadi (${iteration}-urinish).\n${nums}\n\n${summary}\n\nBu g'oya ${iteration} marta sinaldi — arxivga o'tkazdim, saboqlarini keyingi ssenariylarda ishlataman.`);
  } else {
    await db.setReelStatus(reelId, REEL.REWRITTEN);
    const next = await db.createReel({
      name: res.rewrite.name,
      hook: res.rewrite.hook,
      script: res.rewrite.markdown,
      plannedDate: tomorrow(),
      iteration: iteration + 1,
      previousId: reelId,
    });
    await say(`📉 «${reel.Nomi}» ko'tarilmadi.\n${nums}\n\n${summary}\n\n✍️ Xatolarni tuzatib, v${iteration + 1} ni yozdim — ertangi ro'yxatga qo'shildi.`);
    void next;
  }
  store.set({ stats: { ...s, index: s.index + 1, images: [], analyses } });
  return askNextStat();
}

async function finishStats() {
  const s = store.get().stats;
  store.set({ step: 'idle', stats: null });
  if (s && s.analyses.length) {
    const ctx = await context();
    const old = await db.getDoc('Saboqlar');
    const lessons = await busy('Saboqlarni yangilayapman…', () => ai.updateLessons(ctx, old && old.markdown, s.analyses));
    await db.upsertDoc('Saboqlar', 'Saboqlar', lessons.markdown);
    const won = s.analyses.filter((a) => a.kotarildi).length;
    await say(`✅ Tahlil tugadi: ${won}/${s.analyses.length} ko'tarildi. Saboqlar Notion'da yangilandi.`);
  }
  return sendDailyScripts();
}

async function downloadImage(fileId) {
  const { buffer: buf, path: filePath } = await media.download(bot.api, fileId);
  const ext = (filePath.split('.').pop() || 'jpg').toLowerCase();
  const mediaType = ext === 'png' ? 'image/png' : ext === 'webp' ? 'image/webp' : 'image/jpeg';
  return { mediaType, data: buf.toString('base64') };
}

// ================= Hujjat yig'ish (pasport / keys) =================
async function collectDoc(ctx, input) {
  const s = store.get();
  let piece = input;
  const pageId = db.pageIdFromUrl(input);
  if (/notion\.(so|site|com)/.test(input) && pageId) {
    try {
      piece = await db.readMarkdown(pageId);
      await ctx.reply(`📥 Notion sahifasi o'qildi (${piece.length} belgi).`);
    } catch (e) {
      return ctx.reply(
        'Notion sahifasini o\'qiy olmadim. Sahifada ••• → Connections → botning integratsiyasini qo\'shing va linkni qayta yuboring. Yoki matnni shu yerga nusxalab tashlang.'
      );
    }
  }
  store.set({ docBuffer: [...s.docBuffer, piece] });
  return ctx.reply('Qabul qildim. Yana bo\'lsa yuboring, tugagach "✅ Tayyor" ni bosing.', {
    reply_markup: new InlineKeyboard().text('✅ Tayyor', 'doc:done'),
  });
}

// ================= Javoblarni qabul qilish =================
async function handleAnswer(answer) {
  const s = store.get();
  const list = { passport_q: Q.PASSPORT, case_q: Q.CASE }[s.step] || s.followUps;
  const answers = [...s.answers, { q: list[s.qIndex], a: answer }];
  const qIndex = s.qIndex + 1;
  store.set({ answers, qIndex });
  if (qIndex < list.length) {
    const prefix = s.step.endsWith('followup') ? '❓ Qo\'shimcha savol' : s.step === 'case_q' ? '📚 Keys savoli' : '🧬 Savol';
    return askQuestion(list, qIndex, prefix);
  }
  // savollar tugadi
  const qa = ai.qaText(answers);
  if (s.step === 'passport_q') return finishPassport(qa);
  if (s.step === 'passport_followup') return finishPassport(`${s.docBuffer.join('\n\n')}\n\nQO'SHIMCHA JAVOBLAR:\n${qa}`);
  if (s.step === 'case_q') return finishCase(qa);
  if (s.step === 'case_followup') return finishCase(`${s.docBuffer.join('\n\n')}\n\nQO'SHIMCHA JAVOBLAR:\n${qa}`);
}

// ================= Buyruqlar =================
bot.command('start', async (ctx) => {
  if (store.get().onboardingDone) {
    return ctx.reply('Qaytganingizdan xursandman! /reels — ssenariylar, /goyalar — g\'oyalar, /statistika — statistika, /holat — holat.');
  }
  return startPassport();
});
bot.command('pasport', () => startPassport());
bot.command('zapusk', () => startLaunch());
bot.command('keys', () => startCase());
bot.command('goyalar', () => sendIdeas(10));
bot.command('reels', () => sendDailyScripts(now().hour >= 18 ? tomorrow() : today()));
bot.command('statistika', () => runDaily({ manual: true }));
bot.command('holat', async () => {
  const [plan, planned, trial, won, main] = await Promise.all([
    db.getDoc('Zapusk rejasi'),
    db.reelsByStatus(REEL.PLANNED),
    db.reelsByStatus(REEL.TRIAL),
    db.reelsByStatus(REEL.WON),
    db.reelsByStatus(REEL.MAIN),
  ]);
  const days = plan && plan.Sana ? Math.ceil(DateTime.fromISO(plan.Sana, { zone: cfg.timezone }).diff(now(), 'days').days) : null;
  return say(
    `📊 Holat\n\n🚀 Zapusk: ${plan ? plan.Sana : 'belgilanmagan'}${days !== null ? ` (${days} kun qoldi)` : ''}\n📝 Rejada: ${planned.length}\n🧪 Trialda: ${trial.length}\n🔥 Ko'tarilgan (lentaga chiqarish kerak): ${won.length}\n📌 Asosiy lentada: ${main.length}\n\nNotion: ${notionLink()}`
  );
});

// ================= Tugmalar =================
bot.callbackQuery(/.*/, async (ctx) => {
  const data = ctx.callbackQuery.data;
  await ctx.answerCallbackQuery().catch(() => {});
  const [action, id] = data.split(/:(.+)/);
  const s = store.get();

  switch (action) {
    case 'pp':
      if (id === 'qa') {
        store.set({ step: 'passport_q', qIndex: 0, answers: [] });
        await say(`Zo'r! ${Q.PASSPORT.length} ta savol beraman. Batafsil javob bering — qancha ko'p yozsangiz, kontent shuncha aniq bo'ladi. Matn yozishingiz yoki ovozli xabar yuborishingiz mumkin 🎙`);
        return askQuestion(Q.PASSPORT, 0, '🧬 Savol');
      }
      store.set({ step: 'passport_doc', docBuffer: [] });
      return say('Brend pasport hujjatingizni yuboring: matn, ovozli xabar, PDF, Word (.docx), .txt/.md fayl yoki Notion link.\n\nNotion link bo\'lsa: sahifada ••• → Connections → botning integratsiyasini qo\'shing, aks holda o\'qiy olmayman.');
    case 'cs':
      if (id === 'qa') {
        store.set({ step: 'case_q', qIndex: 0, answers: [] });
        return askQuestion(Q.CASE, 0, '📚 Keys savoli');
      }
      if (id === 'doc') {
        store.set({ step: 'case_doc', docBuffer: [] });
        return say('Keys haqidagi barcha ma\'lumotni yuboring: matn, ovozli xabar, PDF, Word (.docx), .txt/.md fayl yoki Notion link. Tugagach "✅ Tayyor" ni bosing.');
      }
      if (id === 'more') return startCase();
      if (id === 'done') return runAudienceAndIdeas();
      return;
    case 'doc':
      if (!s.docBuffer.length) return say('Hali hech narsa yubormadingiz.');
      if (s.step === 'passport_doc') return finishPassport(s.docBuffer.join('\n\n'));
      if (s.step === 'case_doc') return finishCase(s.docBuffer.join('\n\n'));
      return;
    case 'q':
      if (['passport_q', 'case_q', 'passport_followup', 'case_followup'].includes(s.step)) return handleAnswer('(javob berilmadi)');
      return;
    case 'like':
      return scriptFromIdea(id);
    case 'skip':
      await db.setIdeaStatus(id, 'Rad etildi');
      return ctx.editMessageReplyMarkup({ reply_markup: undefined }).catch(() => {});
    case 'trial':
      await db.setReelStatus(id, REEL.TRIAL, { trialDate: now().toISO() });
      await ctx.editMessageReplyMarkup({ reply_markup: undefined }).catch(() => {});
      return say(`🧪 Belgilandi! 24 soatdan keyin (soat ${cfg.dailyTime} dagi tekshiruvda) statistikasini so'rayman.`);
    case 'main':
      await db.setReelStatus(id, REEL.MAIN);
      await ctx.editMessageReplyMarkup({ reply_markup: undefined }).catch(() => {});
      return say('📌 Zo\'r! Asosiy lentada deb belgiladim.');
    case 'st':
      if (s.step !== 'stats' || !s.stats) return say('Hozir statistika sessiyasi yo\'q. /statistika ni bosing.');
      if (id === 'skip') {
        store.set({ stats: { ...s.stats, index: s.stats.index + 1, images: [] } });
        return askNextStat();
      }
      return analyzeCurrentStat();
  }
});

// ================= Xabarlar =================
const QA_STEPS = ['passport_q', 'case_q', 'passport_followup', 'case_followup'];
bot.on(['message:photo', 'message:document'], async (ctx) => {
  const s = store.get();
  const doc = ctx.message.document;
  const isImage = ctx.message.photo || (doc && /^image\//.test(doc.mime_type || ''));

  if (s.step === 'stats' && isImage) {
    const fileId = ctx.message.photo ? ctx.message.photo[ctx.message.photo.length - 1].file_id : doc.file_id;
    const images = [...store.get().stats.images, fileId];
    store.set({ stats: { ...store.get().stats, images } });
    return ctx.reply(`📸 ${images.length} ta skrinshot qabul qilindi. Yana bo'lsa yuboring yoki "✅ Tayyor" ni bosing.`, {
      reply_markup: new InlineKeyboard().text('✅ Tayyor', 'st:done'),
    });
  }

  const acceptsDoc = ['passport_doc', 'case_doc', ...QA_STEPS].includes(s.step);
  if (acceptsDoc && doc) {
    if (doc.file_size && doc.file_size > 20 * 1024 * 1024) return ctx.reply('Fayl juda katta (Telegram botlar 20 MB gacha yuklay oladi).');
    const { buffer } = await media.download(ctx.api, doc.file_id);
    const isPdf = /\.pdf$/i.test(doc.file_name || '') || doc.mime_type === 'application/pdf';
    const extract = () => media.documentToText(buffer, doc.file_name || '', doc.mime_type || '');
    const content = isPdf ? await busy('PDF ni o\'qiyapman…', extract) : await extract();
    if (content === null) return ctx.reply('Bu fayl turini o\'qiy olmayman. PDF, Word (.docx), .txt yoki .md yuboring — yoki matnni nusxalab tashlang.');
    if (!content.trim()) return ctx.reply('Fayldan matn topilmadi (balki u rasm ko\'rinishida skanerlangan). Matnini nusxalab yuboring.');
    if (QA_STEPS.includes(s.step)) return handleAnswer(content);
    return collectDoc(ctx, content);
  }
  if (isImage) return ctx.reply('Skrinshotlarni statistika vaqtida yuboring (/statistika).');
  return ctx.reply('Faylni pasport yoki keys bosqichida yuboring (/pasport yoki /keys).');
});

// Ovozli xabar, audio fayl, dumaloq video -> matn
bot.on(['message:voice', 'message:audio', 'message:video_note'], async (ctx) => {
  const m = ctx.message;
  const item = m.voice || m.audio || m.video_note;
  if (!media.canTranscribe()) {
    return ctx.reply('Ovozli xabarlar hali yoqilmagan (.env da ELEVENLABS_API_KEY yoki OPENAI_API_KEY kerak). Hozircha matn bilan yozing.');
  }
  if (item.file_size && item.file_size > 20 * 1024 * 1024) return ctx.reply('Audio juda katta (20 MB gacha).');
  const { buffer, path: filePath } = await media.download(ctx.api, item.file_id);
  const filename = m.voice ? 'voice.ogg' : (m.audio && m.audio.file_name) || filePath.split('/').pop();
  const t = await busy('Ovozli xabarni tinglayapman…', () => media.transcribe(buffer, filename));
  if (!t) return ctx.reply('Ovozdan matn chiqmadi. Qaytadan yozib ko\'ring yoki matn bilan yuboring.');
  await say(`🎙 Tushundim:\n«${t.length > 1500 ? t.slice(0, 1500) + '…' : t}»`);
  return handleText(ctx, t);
});

bot.on('message:text', async (ctx) => {
  const t = ctx.message.text.trim();
  if (t.startsWith('/')) return ctx.reply('Bunday buyruq yo\'q. /holat ni bosing.');
  return handleText(ctx, t);
});

async function handleText(ctx, t) {
  const s = store.get();

  // G'oya xabariga "yoqdi" deb javob
  const replyTo = ctx.message.reply_to_message;
  if (replyTo && s.messageIdea[replyTo.message_id] && /yoq(d|a)|like|👍|ssenariy/i.test(t)) {
    return scriptFromIdea(s.messageIdea[replyTo.message_id]);
  }

  switch (s.step) {
    case 'passport_q':
    case 'case_q':
    case 'passport_followup':
    case 'case_followup':
      return handleAnswer(t);
    case 'passport_doc':
    case 'case_doc':
      return collectDoc(ctx, t);
    case 'launch_date':
      return handleLaunchDate(t);
    case 'passport_choice':
    case 'case_choice':
    case 'case_more':
      return ctx.reply('Yuqoridagi tugmalardan birini tanlang 👆');
    case 'stats':
      return ctx.reply('Hozir statistika yig\'yapmiz: skrinshot yuboring yoki "✅ Tayyor"/"⏭ O\'tkazish" ni bosing.');
    default: {
      const answer = await busy('O\'ylayapman…', async () => ai.chat(await context(), t));
      return say(answer);
    }
  }
}

bot.catch(async (err) => {
  console.error('[bot] xato:', err.error || err);
  const chatId = owner();
  if (chatId) {
    await bot.api
      .sendMessage(chatId, `⚠️ Xatolik: ${(err.error && err.error.message) || err.message}\nQaytadan urinib ko'ring.`)
      .catch(() => {});
  }
});

module.exports = { bot, runDaily };
