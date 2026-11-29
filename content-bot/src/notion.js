// Notion — botning xotirasi. Barcha sahifa matni markdown sifatida yoziladi va o'qiladi.
const { Client } = require('@notionhq/client');
const cfg = require('./config');

const notion = new Client({ auth: cfg.notionToken });
const ds = cfg.notion;

// ---------- yordamchilar ----------
const text = (s) => ({ rich_text: s ? [{ text: { content: String(s).slice(0, 1990) } }] : [] });
const title = (s) => ({ title: [{ text: { content: String(s).slice(0, 190) } }] });
const select = (name) => ({ select: name ? { name } : null });
const date = (iso) => ({ date: iso ? { start: iso } : null });
const num = (n) => ({ number: n === null || n === undefined || Number.isNaN(Number(n)) ? null : Number(n) });

function plain(prop) {
  if (!prop) return null;
  switch (prop.type) {
    case 'title':
      return prop.title.map((t) => t.plain_text).join('');
    case 'rich_text':
      return prop.rich_text.map((t) => t.plain_text).join('');
    case 'select':
      return prop.select ? prop.select.name : null;
    case 'number':
      return prop.number;
    case 'date':
      return prop.date ? prop.date.start : null;
    case 'created_time':
      return prop.created_time;
    case 'last_edited_time':
      return prop.last_edited_time;
    default:
      return null;
  }
}

function flatten(page) {
  const out = { id: page.id, url: page.url };
  for (const [k, v] of Object.entries(page.properties || {})) out[k] = plain(v);
  return out;
}

async function query(dataSourceId, filter, sorts) {
  const results = [];
  let cursor;
  do {
    const res = await notion.dataSources.query({
      data_source_id: dataSourceId,
      filter,
      sorts,
      start_cursor: cursor,
      page_size: 100,
    });
    results.push(...res.results);
    cursor = res.has_more ? res.next_cursor : undefined;
  } while (cursor);
  return results.map(flatten);
}

async function create(dataSourceId, properties, markdown) {
  const page = await notion.pages.create({
    parent: { type: 'data_source_id', data_source_id: dataSourceId },
    properties,
    ...(markdown ? { markdown } : {}),
  });
  return flatten(page);
}

async function update(pageId, properties) {
  return flatten(await notion.pages.update({ page_id: pageId, properties }));
}

async function readMarkdown(pageId) {
  const res = await notion.pages.retrieveMarkdown({ page_id: pageId });
  return res.markdown || '';
}

async function writeMarkdown(pageId, markdown) {
  await notion.pages.updateMarkdown({
    page_id: pageId,
    type: 'replace_content',
    replace_content: { new_str: markdown, allow_deleting_content: true },
  });
}

// Notion havolasidan sahifa ID sini ajratish
function pageIdFromUrl(s) {
  const m = String(s).replace(/-/g, '').match(/([0-9a-f]{32})(?:[?#]|$|\b)/i);
  return m ? m[1] : null;
}

// ---------- Hujjatlar (Brend pasport, Zapusk rejasi, Auditoriya tahlili, Saboqlar) ----------
async function getDoc(type) {
  const rows = await query(ds.docs, { property: 'Turi', select: { equals: type } }, [
    { timestamp: 'last_edited_time', direction: 'descending' },
  ]);
  if (!rows.length) return null;
  const row = rows[0];
  return { ...row, markdown: await readMarkdown(row.id) };
}

async function upsertDoc(type, name, markdown, extra = {}) {
  const existing = await query(ds.docs, { property: 'Turi', select: { equals: type } });
  const props = { Nomi: title(name), Turi: select(type) };
  if (extra.date) props.Sana = date(extra.date);
  if (existing.length) {
    const row = await update(existing[0].id, props);
    await writeMarkdown(row.id, markdown);
    return row;
  }
  return create(ds.docs, props, markdown);
}

// ---------- Keyslar ----------
async function addCase(name, result, markdown) {
  return create(
    ds.cases,
    { Nomi: title(name), Natija: text(result), Sana: date(new Date().toISOString().slice(0, 10)) },
    markdown
  );
}

async function allCasesMarkdown() {
  const rows = await query(ds.cases, undefined, [{ timestamp: 'created_time', direction: 'ascending' }]);
  const parts = [];
  for (const r of rows) parts.push(`## Keys: ${r.Nomi}\n${await readMarkdown(r.id)}`);
  return parts.join('\n\n');
}

// ---------- G'oyalar ----------
async function addIdea({ name, hook, angle }) {
  return create(ds.ideas, { Nomi: title(name), Hook: text(hook), Burchak: text(angle), Holat: select('Yangi') });
}

async function getPage(pageId) {
  return flatten(await notion.pages.retrieve({ page_id: pageId }));
}

async function setIdeaStatus(pageId, status) {
  return update(pageId, { Holat: select(status) });
}

async function recentIdeaTitles(limit = 60) {
  const rows = await query(ds.ideas, undefined, [{ timestamp: 'created_time', direction: 'descending' }]);
  return rows.slice(0, limit).map((r) => r.Nomi);
}

// ---------- Reels ----------
const REEL = {
  PLANNED: 'Rejada',
  TRIAL: 'Trialda',
  WON: 'Kotarildi - asosiy lentaga',
  MAIN: 'Asosiy lentada',
  REWRITTEN: 'Qayta yozildi',
  ARCHIVE: 'Arxiv',
};

async function createReel({ name, hook, script, plannedDate, iteration = 1, previousId = null }) {
  return create(
    ds.reels,
    {
      Nomi: title(name),
      Hook: text(hook),
      Holat: select(REEL.PLANNED),
      'Rejadagi sana': date(plannedDate),
      Iteratsiya: num(iteration),
      'Oldingi versiya': text(previousId),
    },
    script
  );
}

async function reelsByStatus(status) {
  return query(ds.reels, { property: 'Holat', select: { equals: status } }, [
    { timestamp: 'created_time', direction: 'ascending' },
  ]);
}

async function setReelStatus(pageId, status, extra = {}) {
  const props = { Holat: select(status) };
  if (extra.trialDate) props['Trial sanasi'] = date(extra.trialDate);
  return update(pageId, props);
}

async function saveReelStats(pageId, m, verdict, analysis) {
  return update(pageId, {
    Korishlar: num(m.views),
    Qamrov: num(m.reach),
    Layklar: num(m.likes),
    Kommentlar: num(m.comments),
    Saqlashlar: num(m.saves),
    Ulashishlar: num(m.shares),
    Obunachilar: num(m.follows),
    'Ortacha tomosha sek': num(m.avgWatchSec),
    'Toliq korish foiz': num(m.completionPct),
    Natija: select(verdict ? 'Kotarildi' : 'Kotarilmadi'),
    Tahlil: text(analysis),
  });
}

// Tahlil uchun oxirgi natijalar tarixi (nima ishladi / nima ishlamadi)
async function reelHistory(limit = 30) {
  const rows = await query(ds.reels, { property: 'Natija', select: { is_not_empty: true } }, [
    { timestamp: 'created_time', direction: 'descending' },
  ]);
  return rows.slice(0, limit).map((r) => ({
    nomi: r.Nomi,
    hook: r.Hook,
    natija: r.Natija,
    korishlar: r.Korishlar,
    toliq_korish_foiz: r['Toliq korish foiz'],
    ortacha_tomosha_sek: r['Ortacha tomosha sek'],
    tahlil: r.Tahlil,
  }));
}

module.exports = {
  REEL,
  pageIdFromUrl,
  readMarkdown,
  writeMarkdown,
  getDoc,
  upsertDoc,
  addCase,
  allCasesMarkdown,
  addIdea,
  getPage,
  setIdeaStatus,
  recentIdeaTitles,
  createReel,
  reelsByStatus,
  setReelStatus,
  saveReelStats,
  reelHistory,
};
