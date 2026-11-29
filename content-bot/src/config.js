require('dotenv').config();

function required(name) {
  const v = process.env[name];
  if (!v) {
    console.error(`[config] ${name} .env faylida yo'q. .env.example ga qarang.`);
    process.exit(1);
  }
  return v;
}

module.exports = {
  telegramToken: required('TELEGRAM_BOT_TOKEN'),
  // Bot faqat shu Telegram foydalanuvchisiga javob beradi (raqamli ID). Bo'sh bo'lsa — birinchi /start bosgan odam egasi bo'ladi.
  allowedUserId: process.env.ALLOWED_USER_ID ? Number(process.env.ALLOWED_USER_ID) : null,

  notionToken: required('NOTION_TOKEN'),
  notion: {
    rootPageId: process.env.NOTION_ROOT_PAGE_ID || '427ad076fce58110ad95f16f5f3feff2',
    docs: process.env.NOTION_DS_DOCS || '427ad076-fce5-818a-a65f-000b4e378cac',
    cases: process.env.NOTION_DS_CASES || '427ad076-fce5-814d-8a39-000be5be6e05',
    ideas: process.env.NOTION_DS_IDEAS || '427ad076-fce5-8153-8f05-000b77eff98b',
    reels: process.env.NOTION_DS_REELS || '427ad076-fce5-81db-903f-000bf84a3ce6',
  },

  // ANTHROPIC_API_KEY ni SDK o'zi o'qiydi
  model: process.env.CLAUDE_MODEL || 'claude-opus-5-5',

  // Ixtiyoriy: Instagram statistikasini avtomatik olish uchun (Windsor.ai)
  windsorApiKey: process.env.WINDSOR_API_KEY || null,

  // Ovozli xabarlar uchun (bittasi yetarli). ElevenLabs o'zbek tilini yaxshiroq taniydi.
  elevenlabsApiKey: process.env.ELEVENLABS_API_KEY || null,
  elevenlabsSttModel: process.env.ELEVENLABS_STT_MODEL || 'scribe_v1',
  openaiApiKey: process.env.OPENAI_API_KEY || null,
  openaiSttModel: process.env.OPENAI_STT_MODEL || 'whisper-1',

  timezone: process.env.TIMEZONE || 'Asia/Tashkent',
  dailyTime: process.env.DAILY_TIME || '20:00', // HH:MM
  reelsPerDay: Number(process.env.REELS_PER_DAY || 3),
  maxIterations: Number(process.env.MAX_ITERATIONS || 3),
  dataDir: process.env.DATA_DIR || require('path').join(__dirname, '..', 'data'),
};
