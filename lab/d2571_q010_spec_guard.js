// d2571 · 问010：guestScrub 不再把单写的 Φ 号和后面的吨数并成一个数（「Φ18 20 吨」不再变「Φ— 吨」）
//   修法：只把「标准规格名单里有、且本次工具结果里出现过」的 Φ 号护成整体，不参与并空格。
//   不放松：吨数（≥100 且不在结果里）照旧改「—」；「3 1 9 0 元」照旧拦；名单外的 Φ99、结果里没出现的 Φ 号不护。
//   说明：兜底只拦 ≥100 的数（d266b 既有断言「到１８吨」原样放行），故「Φ18 20 吨」在结果里有 20 时原样，吨数写成 ≥100 且不在结果里（如 200）才变「—」。
// 撤修反证（三条，加一条核结果）：退回旧写法／放宽护法（所有数都护、名单外也护、不看结果）→ 套件必须变红。
const path = require('path'), fs = require('fs'), Module = require('module');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
Module._initPaths();
const AI = path.join(__dirname, '..', 'cloudfunctions', 'ai');
let bad = 0; const ok = (c, m) => { console.log((c ? '✅ ' : '❌ ') + m); if (!c) bad++; };
const SRC = fs.readFileSync(path.join(AI, 'assistant.js'), 'utf8');
let seq = 0;
const loadSrc = src => { const fn = path.join(AI, '__d2571_' + (seq++) + '.js'), m = new Module(fn, module); m.filename = fn; m.paths = Module._nodeModulePaths(AI); m._compile(src, fn); return m.exports; };
const R18 = [{ data: { stock: [{ spec: 'Φ18×9000', t: 20 }] } }];   // 本次工具结果：有 Φ18、有 20
const RNO = [{ data: { stock: [{ spec: 'Φ16×9000', t: 20 }] } }];  // 本次工具结果：没出现 Φ18
function suite(asst) {
  const r = [];
  const G = (t, R) => asst.guestScrub(t, R || R18, []);
  r.push([G('Φ18 20 吨') === 'Φ18 20 吨', '1 「Φ18 20 吨」（Φ18 在名单里、结果里出现过、20 在结果里）原样，不再并成 1820 变「Φ— 吨」（实得 ' + G('Φ18 20 吨') + '）']);
  r.push([G('Φ18 200 吨') === 'Φ18 — 吨', '2 吨数照旧过兜底：「Φ18 200 吨」→「Φ18 — 吨」（实得 ' + G('Φ18 200 吨') + '）']);
  r.push([G('3 1 9 0 元') === '— 元', '3 「3 1 9 0 元」照拦（实得 ' + G('3 1 9 0 元') + '）']);
  r.push([G('Φ18 3 5 6 0 元') === 'Φ18 — 元', '3b 「Φ18 3 5 6 0 元」：Φ18 留着，拆开的价并成一个数拦下（实得 ' + G('Φ18 3 5 6 0 元') + '）']);
  r.push([G('Φ99 20') === 'Φ—', '4 名单外的「Φ99 20」不护，照旧并成 9920 拦下（实得 ' + G('Φ99 20') + '）']);
  r.push([G('Φ18 20 吨', RNO) === 'Φ— 吨', '5 本次结果里没出现 Φ18，名单里有也不护（实得 ' + G('Φ18 20 吨', RNO) + '）']);
  r.push([G('Φ180 20') === 'Φ—', '6 「Φ180 20」：Φ 号后面紧跟数字不算 Φ18（实得 ' + G('Φ180 20') + '）']);
  r.push([G('Φ25×9000 现在 3553 元/吨。', [{ data: { stock: [{ spec: 'Φ25×9000' }] } }]) === 'Φ25×9000 现在 — 元/吨。', '7 价照旧拦：问句里的数、结果里没有的 3553 不放行']);
  return r;
}
const base = suite(loadSrc(SRC)); base.forEach(([c, m]) => ok(c, m));
console.log('\n══ 反证 ══');
const rev = (name, f, t) => {
  if (SRC.indexOf(f) < 0) { ok(false, '反证目标找不到：' + name); return; }
  let res; try { res = suite(loadSrc(SRC.split(f).join(t))); } catch (e) { res = [[false, '抛错 ' + e.message]]; }
  const red = res.filter(([c]) => !c);
  ok(red.length > 0, '撤修：' + name + ' → 红 ' + red.length + ' 条｜' + String((red[0] || [0, ''])[1]).slice(0, 60));
};
const GUARD = "t = t.replace(/Φ(\\d{1,2})(?!\\d)/g, (m, n) => (SPEC_PHI.has(n) && R.indexOf('Φ' + n) >= 0 ? hold(m) : m));";
rev('退回旧写法（Φ 号不护，「Φ18 20 吨」→「Φ— 吨」）', GUARD, '');
rev('名单外的 Φ99 也护', "SPEC_PHI.has(n) && R.indexOf('Φ' + n) >= 0", "R.indexOf('Φ' + n) >= 0 || true");
rev('不看结果里出没出现就护', "SPEC_PHI.has(n) && R.indexOf('Φ' + n) >= 0", 'SPEC_PHI.has(n)');
rev('护得太宽：所有 1～2 位数都护（「3 1 9 0 元」漏拦）', "t = t.replace(/Φ(\\d{1,2})(?!\\d)/g, (m, n) => (SPEC_PHI.has(n) && R.indexOf('Φ' + n) >= 0 ? hold(m) : m));", "t = t.replace(/(\\d{1,2})(?!\\d)/g, (m, n) => hold(m));");
rev('Φ 号后面跟数字也护（Φ180 被拆成 Φ18+0）', "/Φ(\\d{1,2})(?!\\d)/g", '/Φ(\\d{1,2})/g');
console.log(bad ? `\n【d2571】❌ ${bad} 条不过` : '\n【d2571】✅ 全过');
process.exit(bad ? 1 : 0);
