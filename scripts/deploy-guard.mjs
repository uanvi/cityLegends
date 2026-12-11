// Запобіжник перед публічним деплоєм (npm run deploy): лише з гілки dev і лише без незакомічених змін.
// dev = рівно те, що задеплоєно на dyvopys.com (див. AGENTS.md §10), тож деплой з іншої гілки чи з брудного дерева заборонено.
import { execFileSync } from 'node:child_process';

const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim();
const fail = (msg) => { console.error(`\n✋ Деплой зупинено: ${msg}\n`); process.exit(1); };

let branch, dirty;
try {
  branch = git('rev-parse', '--abbrev-ref', 'HEAD');
  dirty = git('status', '--porcelain');
} catch {
  fail('не вдалося прочитати стан git.');
}
if (branch !== 'dev') fail(`поточна гілка «${branch}», а деплоїти можна лише з «dev».\n   Перенесіть зміни на dev (rebase/merge, збірка, перевірка), перейдіть на dev і запустіть npm run deploy там.`);
if (dirty) fail(`у робочій копії є незакомічені зміни:\n${dirty.split('\n').map((l) => '   ' + l).join('\n')}\n   Закомітьте їх (через фіча-гілку → dev) або приберіть, щоб на сайт ішло рівно те, що в dev.`);
console.log(`✓ гілка dev, ${git('rev-parse', '--short', 'HEAD')}, без незакомічених змін — деплоїмо`);
