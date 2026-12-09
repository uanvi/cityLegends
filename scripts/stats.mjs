// Звіт по анонімній аналітиці (Cloudflare Analytics Engine, dataset dyvopys_events). Події пише src/analytics.js → worker/public.js.
// Використання: npm run stats [-- днів]   (за замовчуванням 7; Analytics Engine зберігає дані ~3 місяці)
// Потрібні змінні середовища: CLOUDFLARE_ACCOUNT_ID і CLOUDFLARE_API_TOKEN (токен із правом Account → Account Analytics → Read).
// Колонки dataset: blob1=подія, blob2=шлях, blob3=мітка, blob4=реферер, blob5=пристрій, blob6=режим, blob7=країна, double1=значення.

const account = process.env.CLOUDFLARE_ACCOUNT_ID;
const token = process.env.CLOUDFLARE_API_TOKEN;
if (!account || !token) {
  console.error('Задайте CLOUDFLARE_ACCOUNT_ID і CLOUDFLARE_API_TOKEN (токен: Account Analytics → Read).');
  process.exit(1);
}
const days = Math.max(1, Math.min(90, parseInt(process.argv[2], 10) || 7));
const since = `timestamp > NOW() - INTERVAL '${days}' DAY`;
const T = 'dyvopys_events';

async function sql(query) {
  const res = await fetch(`https://api.cloudflare.com/client/v4/accounts/${account}/analytics_engine/sql`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: `${query} FORMAT JSON`,
  });
  const body = await res.text();
  if (!res.ok) throw new Error(`${res.status}: ${body.slice(0, 300)}`);
  return JSON.parse(body).data;
}

const n = (rows, key) => Number(rows.find((r) => r.k === key)?.n || 0);
const pct = (a, b) => (b ? `${Math.round((a / b) * 100)}%` : '—');

function table(title, rows) {
  console.log(`\n${title}`);
  if (!rows.length) return console.log('  (порожньо)');
  for (const r of rows) console.log(`  ${String(r.k).padEnd(34)} ${r.n}`);
}

console.log(`Дивопис — аналітика за ${days} дн.`);

const views = await sql(`SELECT blob2 AS k, SUM(_sample_interval) AS n FROM ${T} WHERE ${since} AND blob1='view' GROUP BY k ORDER BY n DESC LIMIT 20`);
table('Перегляди сторінок', views);

const dev = await sql(`SELECT blob5 AS k, SUM(_sample_interval) AS n FROM ${T} WHERE ${since} AND blob1='view' GROUP BY k ORDER BY n DESC`);
table('Пристрої (m — телефон, t — планшет, d — комп\'ютер)', dev);

const mode = await sql(`SELECT blob6 AS k, SUM(_sample_interval) AS n FROM ${T} WHERE ${since} AND blob1='view' GROUP BY k ORDER BY n DESC`);
table('Режим (scene — зі сценами, static — статична стаття)', mode);

const refs = await sql(`SELECT blob4 AS k, SUM(_sample_interval) AS n FROM ${T} WHERE ${since} AND blob1='view' AND blob4!='' GROUP BY k ORDER BY n DESC LIMIT 10`);
table('Звідки прийшли (зовнішні реферери)', refs);

const geo = await sql(`SELECT blob7 AS k, SUM(_sample_interval) AS n FROM ${T} WHERE ${since} AND blob1='view' GROUP BY k ORDER BY n DESC LIMIT 10`);
table('Країни', geo);

// Історія: воронка від відкриття до фіналу
const story = await sql(`SELECT blob2 AS p, SUM(_sample_interval) AS n FROM ${T} WHERE ${since} AND blob1='end' GROUP BY p ORDER BY n DESC`);
for (const { p, n: ended } of story) {
  const opened = n(await sql(`SELECT blob1 AS k, SUM(_sample_interval) AS n FROM ${T} WHERE ${since} AND blob2='${p}' AND blob1='view' GROUP BY k`), 'view');
  console.log(`\nІсторія ${p}: відкрили ${opened}, дочитали ${ended} (${pct(Number(ended), opened)})`);
  const secs = await sql(`SELECT blob3 AS k, SUM(_sample_interval) AS n FROM ${T} WHERE ${since} AND blob2='${p}' AND blob1='sec' GROUP BY k ORDER BY n DESC`);
  table('  Дійшли до секції (від найбільшого; різке падіння = місце, де відвалюються)', secs);
}

const depth = await sql(`SELECT blob3 AS k, SUM(_sample_interval) AS n FROM ${T} WHERE ${since} AND blob1='depth' GROUP BY k ORDER BY k`);
table('Глибина прокрутки, % (усі сторінки)', depth);

const time = await sql(`SELECT blob2 AS k, ROUND(AVG(double1)) AS n FROM ${T} WHERE ${since} AND blob1='leave' AND double1>3 GROUP BY k ORDER BY n DESC`);
table('Середній час із видимою вкладкою, с (без відвідувань <3 с)', time);

const clicks = await sql(`SELECT blob2 AS k2, blob3 AS k3, SUM(_sample_interval) AS n FROM ${T} WHERE ${since} AND blob1='click' GROUP BY k2, k3 ORDER BY n DESC LIMIT 15`);
table('Кліки (зі сторінки → куди)', clicks.map((r) => ({ k: `${r.k2} → ${r.k3}`, n: r.n })));
