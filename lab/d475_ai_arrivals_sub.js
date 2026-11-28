// d475 · 2026-09-29 代码：AI 欢迎页、聊天快捷条不再有「核实」（审核 09-29 派，Codex 终修）
//   撤「核实到货」后，「今日到货」的副标题原来写「今天到了几车、核实没有」，和实际回答「N 车、X 吨」对不上 → 改「今天到了几车、多少吨」。
//   逐岗（领导、管理员、库管、物采、业务经理）拼 quickList 下发的 quicks（聊天快捷条）、welcome（欢迎页 WELCOME_PICK）、greeting：
//   label/sub 与整段下发文字都不含「核实」；有「今日到货」的岗位，它的副标题含「吨」。
// 反证（临时副本上改坏，子进程重跑，本仓文件不动）：R1 塞回原句 → 各岗「不含核实」「含吨」必须红。
const fs = require('fs'), os = require('os'), path = require('path'), cp = require('child_process');
require('./_tmpclean.js');   // 问1090-03：临时目录退出／被信号杀都清
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const CHILD = process.env.D475_CHILD === '1';
let bad = 0; const R = {};
const ok = (id, c, m) => { R[id] = !!c; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const ROLES = [['boss', '领导'], ['admin', '管理员'], ['keeper', '库管'], ['purchase', '物采'], ['sales', '业务经理']];
const ARR = ['boss', 'admin', 'keeper', 'purchase'];

async function main() {
  const { load, S, as } = require('./load');
  const ai = load('cloudfunctions/ai/index.js');
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = ROLES.map(([r]) => Object.assign({ _id: 'u' + r, _openid: 'o-' + r, name: '人' + r, role: r, status: 'active', phoneVerified: true }, r === 'boss' ? { orgUnit: '公司领导' } : {}));
  for (const [r, cn] of ROLES) {
    console.log('\n· ' + cn);
    as('o-' + r); const x = await ai.main({ action: 'quickList' });
    const d = (x && x.ok && x.data) || {};
    const q = d.quicks || [], w = d.welcome || [];
    ok('q' + r, q.length > 0 && q.every(i => !/核实/.test(i.label + i.sub)), '聊天快捷条 ' + q.length + ' 条，label/sub 无「核实」：' + q.map(i => i.label + '·' + i.sub).join('｜'));
    ok('w' + r, w.length > 0 && w.every(i => !/核实/.test(i.label + i.sub)), '欢迎页 ' + w.length + ' 条，label/sub 无「核实」：' + w.map(i => i.label + '·' + i.sub).join('｜'));
    ok('a' + r, x && x.ok && !/核实/.test(JSON.stringify(d)), '整段下发（含开场白）无「核实」');
    if (ARR.indexOf(r) >= 0) {
      const aq = q.find(i => i.key === 'arrivals'), aw = w.find(i => i.key === 'arrivals');
      ok('t' + r, !!aq && !!aw && /吨/.test(aq.sub) && /吨/.test(aw.sub), '「今日到货」快捷条、欢迎页都在，副标题含「吨」：' + (aq ? aq.sub : '无') + ' / ' + (aw ? aw.sub : '无'));
    }
  }
}

const MUTS = {
  R1: { want: ARR.map(r => 'q' + r).concat(ARR.map(r => 'w' + r), ARR.map(r => 'a' + r), ARR.map(r => 't' + r)),
    f: s => { const a = "arrivals: '今天到了几车、多少吨'"; if (s.indexOf(a) < 0) throw new Error('R1 没找到'); return s.replace(a, () => "arrivals: '今天到了几车、核实没有'"); } }
};
function mutate(key) {
  const M = MUTS[key], src = path.join(__dirname, '..'), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'd475-'));
  fs.mkdirSync(path.join(tmp, 'lab'));
  fs.readdirSync(__dirname).filter(f => /\.js$/.test(f)).forEach(f => fs.copyFileSync(path.join(__dirname, f), path.join(tmp, 'lab', f)));
  ['node_modules', 'vendor', 'stubs'].forEach(d => { if (fs.existsSync(path.join(__dirname, d))) fs.symlinkSync(path.join(__dirname, d), path.join(tmp, 'lab', d)); });
  fs.cpSync(path.join(src, 'cloudfunctions/ai'), path.join(tmp, 'cloudfunctions/ai'), { recursive: true });
  const fp = path.join(tmp, 'cloudfunctions/ai/index.js');
  fs.writeFileSync(fp, M.f(fs.readFileSync(fp, 'utf8')));
  const r = cp.spawnSync(process.execPath, [path.join(tmp, 'lab', path.basename(__filename))], { env: Object.assign({}, process.env, { D475_CHILD: '1' }), encoding: 'utf8', maxBuffer: 1 << 26 });
  fs.rmSync(tmp, { recursive: true, force: true });
  const red = M.want.filter(id => (r.stdout || '').indexOf('RESULT ' + id + '=0') >= 0);
  const other = Object.keys(R).filter(id => M.want.indexOf(id) < 0 && (r.stdout || '').indexOf('RESULT ' + id + '=0') >= 0);
  return { red, other, out: r.stdout || '', err: r.stderr || '' };
}

(async () => {
  console.log('\n【d475】AI 欢迎页、快捷条无「核实」，今日到货带吨');
  try { await main(); } catch (e) { console.error(e); bad++; }
  if (CHILD) { Object.keys(R).forEach(k => console.log('RESULT ' + k + '=' + (R[k] ? 1 : 0))); process.exit(0); }
  console.log('\n══ 反证：改坏后目标项必须报红 ══');
  Object.keys(MUTS).forEach(k => {
    const x = mutate(k);
    ok('m' + k, x.red.length === MUTS[k].want.length, k + ' 塞回原句「今天到了几车、核实没有」→ 报红 ' + x.red.length + '/' + MUTS[k].want.length + '；其余项红 ' + (x.other.join('、') || '无') + (x.red.length ? '' : ' 子进程末行：' + (x.out + x.err).trim().split('\n').slice(-2).join(' | ')));
  });
  console.log(bad ? '\n❌ d475 有 ' + bad + ' 处不对' : '\n✅ d475 全过');
  process.exit(bad ? 1 : 0);
})();
