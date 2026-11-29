const cron = require('node-cron');
const cfg = require('./config');
const { bot, runDaily } = require('./bot');

const [hh, mm] = cfg.dailyTime.split(':').map(Number);

cron.schedule(
  `${mm} ${hh} * * *`,
  () => {
    runDaily().catch((e) => console.error('[cron] kunlik sikl xatosi:', e));
  },
  { timezone: cfg.timezone }
);

bot.api
  .setMyCommands([
    { command: 'reels', description: 'Kunlik ssenariylar' },
    { command: 'goyalar', description: '10 ta yangi g\'oya' },
    { command: 'statistika', description: 'Trial reels statistikasini topshirish' },
    { command: 'keys', description: 'Yangi keys qo\'shish' },
    { command: 'zapusk', description: 'Zapusk sanasini o\'zgartirish' },
    { command: 'pasport', description: 'Brend pasportni qayta to\'ldirish' },
    { command: 'holat', description: 'Umumiy holat' },
  ])
  .catch((e) => console.warn('[bot] buyruqlar ro\'yxati o\'rnatilmadi:', e.message));

bot.start({
  onStart: (me) => console.log(`[bot] @${me.username} ishga tushdi. Kunlik sikl: ${cfg.dailyTime} (${cfg.timezone})`),
});

process.once('SIGINT', () => bot.stop());
process.once('SIGTERM', () => bot.stop());
