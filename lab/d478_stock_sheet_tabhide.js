// d478 · 2026-09-29 代码：追加③——看板「调加价·本机测算」弹层被页签条和问AI盖住（用户 09-29 19:51 真机截图，审核派 docs/派活-报价自提价减90运费-20260929.md 末节）
// 根因：看板的页签条是原生 custom-tab-bar（getTabBar），渲染在页面之上，弹层 z-index 压不过，只能开弹层时让它退场（hide）。
//   本页 _tabHide 只接了 kpi 弹层；报价块的两个弹层（调加价、走势）开关都没调，preflight【二十一】只看「页里有没有 _tabHide」，漏了。
// 覆盖：调加价开→藏、✕/遮罩关→回、按这个算→回且表格重算、恢复默认→回；走势开→藏、关→回；弹层开着切出去再回来（onShow）仍藏；
//   壳：内部滚动 + 底部安全区 + 输入框 cursor-spacing（键盘不压输入框）；全仓页签页上每个弹层的「开」都配了 _tabHide(true)（只盘点，其他页本来就齐）。
// 反证（临时副本改坏，子进程重跑）：N1 撤调加价开时的藏 → h1、g1 红；N2 撤关时的回 → h1、h2、h3 红；N3 onShow 只认 kpi → h5 红；N4 撤走势开时的藏 → h4、g1 红。
const fs = require('fs'), os = require('os'), path = require('path'), cp = require('child_process');
require('./_tmpclean.js');   // 问1090-03：临时目录退出／被信号杀都清
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const CHILD = process.env.D478_CHILD === '1';
const ROOT = path.join(__dirname, '..'), MP = path.join(ROOT, 'miniprogram');
let bad = 0; const R = {};
const ok = (id, c, m) => { R[id] = !!c; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const rd = f => fs.readFileSync(path.join(MP, f), 'utf8');

async function main() {
  console.log('\n① 看板真本（领导）：两个报价弹层开关时页签条进退');
  const { S } = require('./load');
  const { mkPage } = require('./mpload');
  const W = globalThis.wx; const store = {};
  W.getStorageSync = k => (k === 'user_role' ? 'boss' : store[k]);
  W.setStorageSync = (k, v) => { store[k] = v; };
  W.removeStorageSync = k => { delete store[k]; };
  W.pageScrollTo = () => {};
  W.createSelectorQuery = () => ({ select: () => ({ boundingClientRect: () => ({ exec: cb => cb([null]) }), fields: () => ({ exec: cb => cb([null]) }) }) });
  S.prices = [{ _id: 'p1', date: '2026-09-28', items: [{ category: '螺纹钢', diameter: 12, mill: 3205 }] },
              { _id: 'p2', date: '2026-09-29', items: [{ category: '螺纹钢', diameter: 12, mill: 3225 }] }];
  const call = async a => (a === 'qBoot' ? { orders: [], prices: S.prices } : []);
  const b = mkPage('pages/stock/index.js', { call, alert: () => {}, askNotice: async () => true });
  const tb = { data: { hide: false }, setData(o) { Object.assign(this.data, o); }, refresh() {} };
  b.getTabBar = () => tb;
  b.onLoad && b.onLoad({}); b.onShow && b.onShow(); await sleep(120);
  const hid = () => tb.data.hide === true, row12 = () => ((b.data.dp && b.data.dp.rows) || []).find(x => x.dia === 12) || {};
  const ev = { type: 'close', detail: {}, currentTarget: { dataset: {} } };   // 壳 triggerEvent('close') 进来的事件对象

  b.openDpAdd(); const h1a = hid() && b.data.dpAddOpen;
  let thrown = '';
  try { b.closeDpAdd(ev); } catch (e) { thrown = e.message; }
  ok('h1', h1a && !hid() && !b.data.dpAddOpen && !thrown, '调加价：开时页签条退场（' + h1a + '），点✕关后回来（hide=' + tb.data.hide + '）' + (thrown ? ' 抛错：' + thrown : ''));

  b.openDpAdd(); b.onDpCatAdd({ currentTarget: { dataset: { i: 0 } }, detail: { value: '30' } }); b.applyDpAdd(); await sleep(10);
  ok('h2', !hid() && !b.data.dpAddOpen && row12().add === '+30', '按这个算：弹层收、页签条回（hide=' + tb.data.hide + '）、表格重算加价 ' + row12().add);

  b.openDpAdd(); b.resetDpAdd(); await sleep(10);
  ok('h3', !hid() && !b.data.dpAddOpen && row12().add === '+15', '恢复默认：弹层收、页签条回（hide=' + tb.data.hide + '）、加价回 ' + row12().add);

  b.openDpTrend({ currentTarget: { dataset: { dia: 12 } } }); const h4a = hid() && b.data.dpTrendOpen;
  b.closeDpTrend(); await sleep(10);
  ok('h4', h4a && !hid() && !b.data.dpTrendOpen, '走势：开时页签条退场（' + h4a + '），关后回来（hide=' + tb.data.hide + '）');

  b.openDpAdd(); b.onHide && b.onHide(); const off = tb.data.hide;
  b.setData({ dpAddOpen: true }); b.onShow && b.onShow(); await sleep(60);
  ok('h5', off === false && hid(), '弹层开着切出去（onHide 放回 hide=' + off + '）再回来：onShow 重新藏（hide=' + tb.data.hide + '）');
  b.closeDpAdd(ev);

  console.log('\n② 弹层壳：内容能滚到底、底部留安全区、键盘不压输入框');
  const sw = rd('components/sheet/index.wxml'), ss = rd('components/sheet/index.wxss'), stw = rd('pages/stock/index.wxml');
  const dpa = (stw.match(/<sheet show="\{\{dpAddOpen\}\}"[\s\S]*?<\/sheet>/) || [''])[0];
  const ins = dpa.match(/<input\b[^>]*>/g) || [];
  ok('w1', /<scroll-view scroll-y class="sheet-sc">/.test(sw) && /\.sheet\{[^}]*padding-bottom:env\(safe-area-inset-bottom\)/.test(ss)
    && /\.sheet-act\{[^}]*env\(safe-area-inset-bottom\)/.test(ss) && ins.length >= 2 && ins.every(x => /cursor-spacing="\d+"/.test(x)),
    '壳内 scroll-view 滚动、弹层与按钮区都留安全区；调加价 ' + ins.length + ' 个输入框都带 cursor-spacing');

  console.log('\n③ 全仓盘点：页签页上每个弹层「开」的地方都藏页签条');
  const app = JSON.parse(rd('app.json')), tabs = ((app.tabBar && app.tabBar.list) || []).map(x => x.pagePath);
  const miss = [], seen = [];
  fs.readdirSync(path.join(MP, 'pages')).forEach(pg => {
    const d = 'pages/' + pg; if (!fs.existsSync(path.join(MP, d, 'index.wxml'))) return;
    const pj = fs.existsSync(path.join(MP, d, 'index.json')) ? rd(d + '/index.json') : '';
    if (!(pj.indexOf('custom-tab-bar') >= 0 || tabs.indexOf(d + '/index') >= 0)) return;
    const w = rd(d + '/index.wxml').replace(/<!--[\s\S]*?-->/g, '');
    const js = ['index.js', 'logic.js'].filter(f => fs.existsSync(path.join(MP, d, f))).map(f => rd(d + '/' + f)).join('\n');
    // 问1169⑩（问1168-03）：提计划页的弹层「开」落在 add-tool 的懒加载模块里（lazy-plan.js／logic-plan.js），一并扫，只增不减
    const jsX = pg === 'plan' ? ['pages/add-tool/lazy-plan.js', 'pages/add-tool/logic-plan.js'].filter(f => fs.existsSync(path.join(MP, f))).map(f => rd(f)).join('\n') : '';
    const re = /<(sheet|[a-z]+-sheet)\b[^>]*?\bshow="\{\{\s*(\w+)[^}]*\}\}"/g; let m;
    while ((m = re.exec(w))) {
      const key = m[2], hits = []; const r2 = new RegExp('\\b' + key + '\\s*:\\s*true', 'g'); let h;
      for (const J of [js, jsX]) { r2.lastIndex = 0; while ((h = r2.exec(J))) hits.push(J.slice(Math.max(0, h.index - 400), h.index + 400).indexOf('_tabHide(true)') >= 0); }
      seen.push(pg + ':' + key);
      if (!hits.length || hits.some(x => !x)) miss.push(pg + ':' + key + (hits.length ? '' : '（没找到开的地方）'));
    }
  });
  ok('g1', seen.length >= 10 && !miss.length, '页签页弹层 ' + seen.length + ' 个，开时都藏页签条' + (miss.length ? '；缺：' + miss.join('、') : ''));
}

const rep = (a, b) => s => { if (s.indexOf(a) < 0) throw new Error('没找到：' + a.slice(0, 40)); return s.replace(a, b); };
const ST = 'miniprogram/pages/stock/index.js';
const MUTS = {
  N1: { want: ['h1', 'g1'], files: { [ST]: rep('specOpts } }); this._tabHide(true);', 'specOpts } });') } },
  N2: { want: ['h1', 'h2', 'h3'], files: { [ST]: rep('cb && cb.call && cb); this._tabHide(false); },', 'cb && cb.call && cb); },') } },
  // 2026-10-28 问150：问108-P（f73ae50d）在 onShow 这句加了资金卡半屏 fsShow，反证原文随之更新，删掉的仍是调加价、走势两个（判据不变）
  N3: { want: ['h5'], files: { [ST]: rep('if (D.kpiSheet || D.sbOpen || D.fsShow || D.dpAddOpen || D.dpTrendOpen) this._tabHide(true);', 'if (D.kpiSheet || D.sbOpen || D.fsShow) this._tabHide(true);') } },
  N4: { want: ['h4', 'g1'], files: { [ST]: rep("rows } }); this._tabHide(true);", 'rows } });') } }
};
function mutate(key) {
  const M = MUTS[key], tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'd478-'));
  fs.mkdirSync(path.join(tmp, 'lab'));
  fs.readdirSync(__dirname).filter(f => /\.js$/.test(f)).forEach(f => fs.copyFileSync(path.join(__dirname, f), path.join(tmp, 'lab', f)));
  ['node_modules', 'vendor', 'stubs'].forEach(d => { if (fs.existsSync(path.join(__dirname, d))) fs.symlinkSync(path.join(__dirname, d), path.join(tmp, 'lab', d)); });
  fs.cpSync(path.join(ROOT, 'cloudfunctions/api'), path.join(tmp, 'cloudfunctions/api'), { recursive: true });
  fs.cpSync(MP, path.join(tmp, 'miniprogram'), { recursive: true });
  Object.keys(M.files).forEach(f => { const fp = path.join(tmp, f); fs.writeFileSync(fp, M.files[f](fs.readFileSync(fp, 'utf8'))); });
  const r = cp.spawnSync(process.execPath, [path.join(tmp, 'lab', path.basename(__filename))], { env: Object.assign({}, process.env, { D478_CHILD: '1' }), encoding: 'utf8', maxBuffer: 1 << 26 });
  fs.rmSync(tmp, { recursive: true, force: true });
  const out = r.stdout || '';
  return { red: M.want.filter(id => out.indexOf('RESULT ' + id + '=0') >= 0), other: Object.keys(R).filter(id => M.want.indexOf(id) < 0 && out.indexOf('RESULT ' + id + '=0') >= 0), tail: (out + (r.stderr || '')).trim().split('\n').slice(-2).join(' | ') };
}

(async () => {
  console.log('\n【d478】看板报价弹层不被页签条和问AI盖住');
  try { await main(); } catch (e) { console.error(e); bad++; }
  if (CHILD) { Object.keys(R).forEach(k => console.log('RESULT ' + k + '=' + (R[k] ? 1 : 0))); process.exit(0); }
  console.log('\n══ 反证：改坏后目标项必须报红 ══');
  Object.keys(MUTS).forEach(k => {
    const x = mutate(k);
    ok('m' + k, x.red.length === MUTS[k].want.length, k + ' 报红 ' + x.red.length + '/' + MUTS[k].want.length + '（' + MUTS[k].want.join('、') + '）；其余项红 ' + (x.other.join('、') || '无') + (x.red.length ? '' : ' 子进程末行：' + x.tail));
  });
  console.log(bad ? `\n❌ d478 有 ${bad} 处不对` : '\n✅ d478 全部通过');
  process.exit(bad ? 1 : 0);
})();
