import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

// Генерація 4 скрол-реактивних ембієнт-стемів для «Моря під Лаврою» через Google Lyria (Interactions API).
// Запуск: GEMINI_API_KEY="..." node scripts/gen-audio-lavra.mjs [--full] [--dry-run]

const ENDPOINT = 'https://generativelanguage.googleapis.com/v1beta/interactions';
const OUT_DIR = path.resolve('public/audio');
const dryRun = process.argv.includes('--dry-run');
const model = process.argv.includes('--full') ? 'lyria-3.5' : 'lyria-3-clip-preview';

const STEMS = [
  {
    id: 'surface',
    file: 'lavra-surface.mp3',
    art: 'public/art/01-kyiv-hills-900.webp',
    prompt:
      'Strictly instrumental dark historical ambient score, seamless loopable texture, no vocals, no drums, no percussion. ' +
      'High windswept hills above the Dnipro river in 17th-century Kyiv, sparse bowed cello harmonics, distant warm wooden bandura resonance, ' +
      'subtle breath of wind over ancient stone, contemplative, minimal, eerie stillness.',
  },
  {
    id: 'caves',
    file: 'lavra-caves.mp3',
    art: 'public/art/04-tunnel-far-900.webp',
    prompt:
      'Strictly instrumental subterranean dark ambient soundscape, seamless loop, no vocals, no drums. ' +
      'Deep clay monastery caves beneath Kyiv, ultra-low resonant drone, faint hollow acoustic air, ' +
      'rare delicate water droplets echoing in damp earth, mysterious, intimate, meditative.',
  },
  {
    id: 'sea',
    file: 'lavra-sea.mp3',
    art: 'public/art/13-abyss-900.webp',
    prompt:
      'Strictly instrumental dark cinematic ambient score, seamless loop, no vocals, no drums. ' +
      'Vast subterranean black ocean beneath ancient rock vaults, slow heavy swell of dark strings, ' +
      'deep sub-bass tide breathing like a sleeping beast, distant salt surf in a cavern, awe and dread.',
  },
  {
    id: 'vault',
    file: 'lavra-vault.mp3',
    art: 'public/art/18-listening-900.webp',
    prompt:
      'Strictly instrumental atmospheric ambient, seamless loop, no vocals, no drums. ' +
      'Ascending through thick earth back toward sleeping city, very distant muffled bronze cathedral bell resonance filtered through stone, ' +
      'quiet cello sustain, solemn stillness, lingering mystery.',
  },
];

async function webpToJpegBase64(filePath) {
  const buf = await sharp(filePath).resize(768, 768, { fit: 'inside' }).jpeg({ quality: 82 }).toBuffer();
  return buf.toString('base64');
}

function extractAudio(interaction) {
  if (interaction?.output_audio?.data) {
    return Buffer.from(interaction.output_audio.data, 'base64');
  }
  for (const step of interaction?.steps || []) {
    if (step?.type !== 'model_output') continue;
    for (const block of step.content || []) {
      if (block?.type === 'audio' && block?.data) {
        return Buffer.from(block.data, 'base64');
      }
    }
  }
  return null;
}

async function main() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!dryRun && !apiKey) {
    console.error('Помилка: змінна середовища GEMINI_API_KEY не задана.');
    console.error('Задайте ключ і повторіть: $env:GEMINI_API_KEY="..."; npm run audio:lavra');
    process.exit(1);
  }

  await fs.mkdir(OUT_DIR, { recursive: true });
  const tracks = {};

  for (const stem of STEMS) {
    const imgB64 = await webpToJpegBase64(path.resolve(stem.art));
    const body = {
      model,
      input: [
        { type: 'text', text: stem.prompt },
        { type: 'image', mime_type: 'image/jpeg', data: imgB64 },
      ],
    };

    if (dryRun) {
      console.log(`[dry-run] ${stem.id} -> ${stem.file} (model: ${model}, image: ${stem.art}, b64 len: ${imgB64.length})`);
      continue;
    }

    console.log(`Генерую ${stem.id} через ${model}...`);
    const res = await fetch(ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Api-Revision': '2026-05-20',
        'x-goog-api-key': apiKey,
      },
      body: JSON.stringify(body),
    });

    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Lyria API error (${res.status}) для ${stem.id}: ${errText}`);
    }

    const json = await res.json();
    const audio = extractAudio(json);
    if (!audio) throw new Error(`Аудіо-блок відсутній у відповіді для ${stem.id}`);

    const outPath = path.join(OUT_DIR, stem.file);
    await fs.writeFile(outPath, audio);
    tracks[stem.id] = stem.file;
    console.log(`Збережено ${outPath} (${Math.round(audio.length / 1024)} КБ)`);
  }

  if (!dryRun) {
    await fs.writeFile(path.join(OUT_DIR, 'manifest.json'), JSON.stringify({ model, tracks }, null, 2) + '\n');
    console.log('Оновлено public/audio/manifest.json');
  }
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
