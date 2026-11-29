// Fayllar: Telegram'dan yuklab olish, ovozni matnga aylantirish, PDF/Word'dan matn olish.
const mammoth = require('mammoth');
const cfg = require('./config');
const ai = require('./ai');

async function download(api, fileId) {
  const file = await api.getFile(fileId);
  const res = await fetch(`https://api.telegram.org/file/bot${cfg.telegramToken}/${file.file_path}`);
  if (!res.ok) throw new Error(`Faylni yuklab bo'lmadi (${res.status})`);
  return { buffer: Buffer.from(await res.arrayBuffer()), path: file.file_path };
}

// ---------- Ovoz -> matn ----------
// ElevenLabs Scribe o'zbek tilini yaxshi taniydi; OpenAI Whisper — muqobil.
async function transcribe(buffer, filename = 'voice.ogg') {
  if (cfg.elevenlabsApiKey) {
    const form = new FormData();
    form.append('file', new Blob([buffer]), filename);
    form.append('model_id', cfg.elevenlabsSttModel);
    form.append('language_code', 'uzb');
    const res = await fetch('https://api.elevenlabs.io/v1/speech-to-text', {
      method: 'POST',
      headers: { 'xi-api-key': cfg.elevenlabsApiKey },
      body: form,
      signal: AbortSignal.timeout(180000),
    });
    if (!res.ok) throw new Error(`Ovozni matnga aylantirib bo'lmadi (ElevenLabs ${res.status}: ${(await res.text()).slice(0, 200)})`);
    return ((await res.json()).text || '').trim();
  }
  if (cfg.openaiApiKey) {
    const form = new FormData();
    form.append('file', new Blob([buffer]), filename);
    form.append('model', cfg.openaiSttModel);
    form.append('language', 'uz');
    const res = await fetch('https://api.openai.com/v1/audio/transcriptions', {
      method: 'POST',
      headers: { Authorization: `Bearer ${cfg.openaiApiKey}` },
      body: form,
      signal: AbortSignal.timeout(180000),
    });
    if (!res.ok) throw new Error(`Ovozni matnga aylantirib bo'lmadi (OpenAI ${res.status}: ${(await res.text()).slice(0, 200)})`);
    return ((await res.json()).text || '').trim();
  }
  return null; // kalit yo'q
}

const canTranscribe = () => Boolean(cfg.elevenlabsApiKey || cfg.openaiApiKey);

// ---------- Hujjat -> matn ----------
async function documentToText(buffer, fileName = '', mime = '') {
  const name = fileName.toLowerCase();
  if (/\.(txt|md|markdown)$/.test(name) || mime.startsWith('text/')) return buffer.toString('utf8');
  if (name.endsWith('.pdf') || mime === 'application/pdf') {
    if (buffer.length > 30 * 1024 * 1024) throw new Error('PDF juda katta (30 MB dan oshmasin).');
    return ai.pdfToText(buffer.toString('base64'));
  }
  if (name.endsWith('.docx') || mime.includes('wordprocessingml')) {
    const { value } = await mammoth.extractRawText({ buffer });
    return value;
  }
  return null; // qo'llab-quvvatlanmaydi
}

module.exports = { download, transcribe, canTranscribe, documentToText };
