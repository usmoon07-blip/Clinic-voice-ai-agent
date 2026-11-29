// Ixtiyoriy: Instagram statistikasini Windsor.ai orqali avtomatik olish.
// Trial reels API'da ko'rinmasligi mumkin — unda bot skrinshot so'raydi.
const cfg = require('./config');

const FIELDS = [
  'media_id',
  'media_caption',
  'media_product_type',
  'timestamp',
  'media_views',
  'media_reach',
  'media_like_count',
  'media_comments_count',
  'media_saved',
  'media_shares',
  'media_reel_avg_watch_time',
  'media_reel_skip_rate',
  'media_follows',
];

async function recentReels() {
  if (!cfg.windsorApiKey) return null;
  const url = new URL('https://connectors.windsor.ai/instagram');
  url.searchParams.set('api_key', cfg.windsorApiKey);
  url.searchParams.set('date_preset', 'last_3d');
  url.searchParams.set('fields', FIELDS.join(','));
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(60000) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = await res.json();
    const rows = (json.data || []).filter((r) => !r.media_product_type || r.media_product_type === 'REELS');
    return rows.length ? rows : null;
  } catch (e) {
    console.warn('[windsor] statistika olinmadi:', e.message);
    return null;
  }
}

module.exports = { recentReels };
