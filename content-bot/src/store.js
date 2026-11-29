// Botning suhbat holati (qaysi bosqichda ekanligi). Kontentning o'zi Notion'da saqlanadi.
const fs = require('fs');
const path = require('path');
const { dataDir } = require('./config');

const file = path.join(dataDir, 'state.json');

const defaults = {
  ownerChatId: null,
  ownerUserId: null,
  step: 'idle', // pastdagi bosqichlar bot.js da
  onboardingDone: false,
  qIndex: 0,
  answers: [], // joriy savol-javob sessiyasi [{q, a}]
  docBuffer: [], // hujjat rejimida yig'ilgan matnlar
  followUps: [], // AI bergan qo'shimcha savollar
  stats: null, // { queue: [reelId...], index, images: [] }
  messageIdea: {}, // telegram message_id -> idea page id
  lastDailyRun: null,
};

let state = load();

function load() {
  try {
    return { ...defaults, ...JSON.parse(fs.readFileSync(file, 'utf8')) };
  } catch {
    return { ...defaults };
  }
}

function save() {
  fs.mkdirSync(dataDir, { recursive: true });
  const tmp = file + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(state, null, 2));
  fs.renameSync(tmp, file);
}

function get() {
  return state;
}

function set(patch) {
  state = { ...state, ...patch };
  // xabar->g'oya xaritasi cheksiz o'smasin
  const keys = Object.keys(state.messageIdea);
  if (keys.length > 300) {
    for (const k of keys.slice(0, keys.length - 300)) delete state.messageIdea[k];
  }
  save();
  return state;
}

module.exports = { get, set };
