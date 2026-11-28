// d480 · 2026-09-29 领导审批规格价第一步（docs/派活-领导审批规格价-分两步落地-20260929.md，定稿 ui-preview/20260929-领导审批-规格三价-第二版）
// ① 服务端 qPlanDoc：review.specs 每规格 销售价（quotePrice）/ 今日指导价（priceOf，与盈亏小票「当日指导价」同口径）/ 差额 ▲▼比指导 ±；
//    缺销售价、缺指导价写「未录入」、差额「—」；跟 review 同门——业务经理、库管、客户的返回里没有。
// ② 纯函数 specPrices：放假日归并到前一工作日、不认假日残留期（照 price.js 日历，09-25 中秋）；件数为 0 不写件；只算第一步，没有成本字段。
// ③ 审批卡（planapprove 与 pg-approve 同一份）：前 2 个规格＋销售单价，另 N 个规格 ›；单价只给能批的人（canReview）；卡暖米黄不套玻璃。
// ④ 详情：规格三价块在 plan.review.specs 下，未录入 / — 照写；类名不和详情页已有的撞。
// ⑤ planpl 三份镜像一致；report 挪分包后路径不变。
// 反证（临时副本改坏，子进程重跑）：N1 指导价改取建龙价 → a1 红；N2 缺指导价写 0 → a2 红；N3 服务端不下发 specs → a1、a3 红；
//   N4 卡上放 3 行 → c1 红；N5 卡上单价不看 canReview → c2 红。
const fs = require('fs'), os = require('os'), path = require('path'), cp = require('child_process');
require('./_tmpclean.js');   // 问1090-03：临时目录退出／被信号杀都清
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const CHILD = process.env.D480_CHILD === '1';
const ROOT = path.join(__dirname, '..'), MP = path.join(ROOT, 'miniprogram');
let bad = 0; const R = {};
const ok = (id, c, m) => { R[id] = !!c; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const rd = f => fs.readFileSync(path.join(ROOT, f), 'utf8');

async function main() {
  const { load, S, as } = require('./load');
  const { mkPage } = require('./mpload');
  const api = load('cloudfunctions/api/index.js');
  const ITEMS = [{ diameter: 20, category: '螺纹钢', mill: 3205 }, { diameter: 16, category: '螺纹钢', mill: 3100 }, { diameter: 22, category: '螺纹钢', mill: 3200 }];
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [
    { _id: 'b', _openid: 'o-b', name: '领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '公司领导' },
    { _id: 'k', _openid: 'o-k', name: '库管', role: 'keeper', status: 'active', phoneVerified: true, orgUnit: '物资贸易总部' },
    { _id: 's', _openid: 'o-s', name: '业务甲', role: 'sales', status: 'active', phoneVerified: true, orgUnit: '物资贸易总部' },
    { _id: 'g', _openid: 'o-g', name: '客户', role: 'guest', status: 'active', phoneVerified: true, company: '演练客户', companyKey: '演练客户' }
  ];
  S.orders = [{ _id: 'in1', code: 'RK-1', mode: 'in', date: '2026-09-01', voided: false, items: [{ spec: 'Φ20×12000', weight: 40 }], totalWeight: 40 }];
  S.prices = [{ _id: 'P', date: '2026-08-27', spread: 103, createTime: '2026-08-27T01:00:00Z', items: ITEMS }];
  S.plans = []; S.requests = []; S.counters = []; S.oplogs = [];
  const rows = [
    { cat: '螺纹钢', spec: 'Φ20×12000', pieces: 10, weight: 20, quotePrice: 3300 },   // 指导 3102 → ▲ +198
    { cat: '螺纹钢', spec: 'Φ22×9000', pieces: 5, weight: 8.2, quotePrice: 3000 },    // 指导 3097 → ▼ −97
    { cat: '螺纹钢', spec: 'Φ25×9000', pieces: 4, weight: 6, quotePrice: 3400 },      // 价目表没有 Φ25 → 指导未录入
    { cat: '螺纹钢', spec: 'Φ16×9000', pieces: 0, weight: 5.5 }                          // 没填报价 → 销售未录入（指导 2997）
  ];
  S.plans.push({ _id: 'p1', schemeCode: 'FA-p1', status: 'pending', _openid: 'o-g', salesOpenid: 'o-s', salesManager: '业务甲',
    customerName: '演练客户', projectName: '项目', address: '山西省运城市', planDate: '2026-09-29', delivery: 'self', payMode: 'cash',
    rows: rows, trucks: [{ truckNo: '晋A12345', driver: '司机', rows: rows }], totalWeight: 39.7, logs: [], createTime: new Date() });
  const doc = async who => { as(who); const r = await api.main({ action: 'qPlanDoc', id: 'p1' }); return r.ok ? r.data.plan : { err: r.msg }; };

  console.log('\n① 服务端 qPlanDoc：规格三价只给能批的人');
  const d = await doc('o-b'), sp = (d.review && d.review.specs) || [];
  const by = k => sp.find(x => x.spec.indexOf(k) === 0) || {};
  const s20 = by('Φ20'), s22 = by('Φ22'), s25 = by('Φ25'), s16 = by('Φ16');
  ok('a1', sp.length === 4 && s20.sale === '3,300' && s20.guide === '3,102' && s20.dk === 'up' && s20.dText === '▲ 比指导 +198'
    && s22.guide === '3,097' && s22.dk === 'dn' && s22.dText === '▼ 比指导 −97',
    '领导：Φ20 销售 ' + s20.sale + ' / 指导 ' + s20.guide + ' / ' + s20.dText + '；Φ22 ' + s22.sale + ' / ' + s22.guide + ' / ' + s22.dText);
  ok('a2', s25.sale === '3,400' && s25.guide === '' && s25.dk === 'na' && s25.dText === '比指导 —' && s16.sale === '' && s16.guide === '2,997' && s16.dText === '比指导 —',
    '缺值不凑数：Φ25 指导「' + s25.guide + '」→ ' + s25.dText + '；Φ16 销售「' + s16.sale + '」→ ' + s16.dText);
  // 2026-10-10 Pb 路 P024（Codex 0003 §二第 11 项）：件、吨分字段给（页面排数格），不再「件 · 吨」串；口径不变
  ok('a3', s20.spec === 'Φ20×12米' && s20.pcs === '10' && s20.wt === '20.000' && s16.pcs === '' && s16.wt === '5.500' && !('pw' in s20) && sp.every(x => !('cost' in x)),
    '规格与件吨：' + s20.spec + ' ' + s20.pcs + ' 件 ' + s20.wt + ' 吨；件数 0 不写件「' + s16.pcs + '」' + s16.wt + ' 吨；没有成本字段（第二步才有）');
  const others = [];
  for (const w of ['o-k', 'o-s', 'o-g']) { const x = await doc(w); others.push(w + ':' + (x.err ? 'err' : (x.review ? '有' : '无'))); }
  ok('a4', others.every(x => /:(无|err)$/.test(x)), '库管、业务经理、客户：接口里没有 review / specs（' + others.join('、') + '）');

  console.log('\n② 纯函数：放假归并到前一工作日、不认假日残留期');
  const PL = require(path.join(ROOT, 'cloudfunctions/api/planpl.js'));
  const px = [{ diameter: 20, category: '螺纹钢', date: '2026-09-24', mill: 3300, spread: 100 }, { diameter: 20, category: '螺纹钢', date: '2026-09-25', mill: 9999, spread: 0 }];
  const w1 = PL.specPrices([{ cat: '螺纹钢', spec: 'Φ20×9000', weight: 1, quotePrice: 3250 }], px, '2026-09-27')[0];
  const w2 = PL.specPrices([{ cat: '螺纹钢', spec: 'Φ20×9000', weight: 1, quotePrice: 3250 }], [], '2026-09-29')[0];
  ok('b1', w1.guide === '3,200' && w1.dText === '▲ 比指导 +50' && w2.guide === '' && w2.dText === '比指导 —',
    '中秋放假 09-25～27：27 日取 24 日那期 ' + w1.guide + '（25 日残留 9999 不认）→ ' + w1.dText + '；价目表空 → 指导「' + w2.guide + '」' + w2.dText);

  console.log('\n③ 审批卡：前 2 个规格＋销售单价，其余「另 N 个规格 ›」');
  const W = globalThis.wx; W.pageScrollTo = () => {}; W.getStorageSync = k => (k === 'user_role' ? 'boss' : undefined);
  const pg = mkPage('pages/planapprove/logic.js', {
    me: Object.assign({}, S.users[0]),
    call: async (action, data) => { as('o-b'); const r = await api.main(Object.assign({ action: action }, data || {})); if (!r.ok) throw new Error(r.msg); return r.data; },
    alert: () => {}, askNotice: async () => true
  });
  pg.getTabBar = () => ({ setData() {}, refresh() {} });
  pg.onLoad && pg.onLoad({}); pg.onShow && pg.onShow(); await sleep(200);
  const c = ((pg.data.list || [])[0]) || {};
  ok('c1', (c.sp2 || []).length === 2 && c.sp2[0].disp === 'Φ20×12米' && c.sp2[0].quoteText === '3,300' && c.sp2[1].disp === 'Φ22×9米' && c.spMore === 2 && c.canReview === true,
    '卡：' + (c.sp2 || []).map(r => r.disp + ' ' + r.wText + ' 吨 ' + r.quoteText).join('；') + '；另 ' + c.spMore + ' 个');
  const cw = rd('miniprogram/components/pg-approve/index.wxml'), cc = rd('miniprogram/components/pg-approve/index.wxml').replace(/<!--[\s\S]*?-->/g, '');
  const spBlk = (cw.replace(/<!--[\s\S]*?-->/g, '').match(/<view class="ap-sp"[\s\S]*?另 \{\{p\.spMore\}\} 个规格 ›<\/view>\s*<\/view>/) || [''])[0];
  ok('c2', spBlk && /<text class="spt-b" wx:if="\{\{!noMoney && p\.canReview\}\}">\{\{r\.quoteText \|\| '未录入'\}\}/.test(spBlk) && cc.indexOf(spBlk) >= 0
    && cw.indexOf('<view class="card apc"') >= 0,
    '单价只在 canReview 时出、没填写「未录入」；pg-approve 同一份；卡挂 apc（暖米黄）');
  const cs = rd('miniprogram/components/pg-approve/index.wxss');
  ok('c3', /\.card\.apc\{[^}]*background:#F7F0DF[^}]*\}/.test(cs) && !/\.card\.apc\{[^}]*backdrop-filter/.test(cs), '待审卡暖米黄、不开毛玻璃');

  console.log('\n④ 详情：规格三价块');
  const dw = rd('miniprogram/pages/detail/index.wxml'), ds = rd('miniprogram/pages/detail/index.wxss');
  // 2026-10-17 审核：2263807d A14 详情页 G01 盈亏对照照预览删了 09-29 旧规格三价块 .sp3（预览没有），e1f22abc d720 删了它留下的死样式；改钉「已删、不回来」
  ok('d1', dw.indexOf('class="sp3"') < 0 && dw.indexOf('item.dText') < 0, '详情页旧规格三价块已按 A14 预览删除');
  // 降级帧组合选择器里还留一条 `.lite .sp3`（d720 deadcss 只删独立规则，无害），这里只钉独立规则
  ok('d2', !/(^|\})\s*\.sp3\b|\.s3\w+\{/m.test(ds), '详情页 .sp3 / .s3* 独立样式已清（d720）');

  console.log('\n⑤ 镜像与分包');
  const m0 = rd('miniprogram/utils/planpl.js');
  const app = JSON.parse(rd('miniprogram/app.json'));
  ok('e1', m0 === rd('cloudfunctions/api/planpl.js') && m0 === rd('cloudfunctions/ai/planpl.js')
    && app.pages.indexOf('pages/report/index') < 0 && (app.subpackages || []).some(s => s.root === 'pages/report' && s.pages[0] === 'index'),
    'planpl 三份逐字一致；经营报告进分包、路径仍是 /pages/report/index');
}

const rep = (a, b) => s => { if (s.indexOf(a) < 0) throw new Error('没找到：' + a.slice(0, 40)); return s.replace(a, b); };
const PLF = 'cloudfunctions/api/planpl.js', CW = 'miniprogram/components/pg-approve/index.wxml', CJ = 'miniprogram/pages/planapprove/logic.js';
const MUTS = {
  N1: { want: ['a1'], files: { [PLF]: rep('g = priceOf(prices, r.spec, day)', 'g = millOf(prices, r.spec, day)') } },
  N2: { want: ['a2'], files: { [PLF]: rep("guide: g > 0 ? money(g) : ''", 'guide: money(g)') } },
  N3: { want: ['a1', 'a3'], files: { 'cloudfunctions/api/index.js': rep(', specs: PLPL.specPrices(rows, prices, beijingToday()) };', ' };') } },
  N4: { want: ['c1'], files: { [CJ]: rep('return Number(r.weight) > 0; }).slice(0, 2)', 'return Number(r.weight) > 0; }).slice(0, 3)') } },
  N5: { want: ['c2'], files: { [CW]: rep('<text class="spt-b" wx:if="{{!noMoney && p.canReview}}">{{r.quoteText', '<text class="spt-b">{{r.quoteText') } }
};
function mutate(key) {
  const M = MUTS[key], tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'd480-'));
  fs.mkdirSync(path.join(tmp, 'lab'));
  fs.readdirSync(__dirname).filter(f => /\.js$/.test(f)).forEach(f => fs.copyFileSync(path.join(__dirname, f), path.join(tmp, 'lab', f)));
  ['node_modules', 'vendor', 'stubs'].forEach(d => { if (fs.existsSync(path.join(__dirname, d))) fs.symlinkSync(path.join(__dirname, d), path.join(tmp, 'lab', d)); });
  ['api', 'ai'].forEach(d => fs.cpSync(path.join(ROOT, 'cloudfunctions', d), path.join(tmp, 'cloudfunctions', d), { recursive: true, filter: s => s.indexOf('node_modules') < 0 }));
  fs.cpSync(MP, path.join(tmp, 'miniprogram'), { recursive: true });
  Object.keys(M.files).forEach(f => { const fp = path.join(tmp, f); fs.writeFileSync(fp, M.files[f](fs.readFileSync(fp, 'utf8'))); });
  const r = cp.spawnSync(process.execPath, [path.join(tmp, 'lab', path.basename(__filename))], { env: Object.assign({}, process.env, { D480_CHILD: '1' }), encoding: 'utf8', maxBuffer: 1 << 26 });
  fs.rmSync(tmp, { recursive: true, force: true });
  const out = r.stdout || '';
  return { red: M.want.filter(id => out.indexOf('RESULT ' + id + '=0') >= 0), other: Object.keys(R).filter(id => M.want.indexOf(id) < 0 && out.indexOf('RESULT ' + id + '=0') >= 0), tail: (out + (r.stderr || '')).trim().split('\n').slice(-2).join(' | ') };
}

(async () => {
  console.log('\n【d480】领导审批规格价第一步');
  try { await main(); } catch (e) { console.error(e); bad++; }
  if (CHILD) { Object.keys(R).forEach(k => console.log('RESULT ' + k + '=' + (R[k] ? 1 : 0))); process.exit(0); }
  console.log('\n══ 反证：改坏后目标项必须报红 ══');
  Object.keys(MUTS).forEach(k => {
    const x = mutate(k);
    ok('m' + k, x.red.length === MUTS[k].want.length, k + ' 报红 ' + x.red.length + '/' + MUTS[k].want.length + '（' + MUTS[k].want.join('、') + '）；其余项红 ' + (x.other.join('、') || '无') + (x.red.length ? '' : ' 子进程末行：' + x.tail));
  });
  console.log(bad ? `\n❌ d480 有 ${bad} 处不对` : '\n✅ d480 全部通过');
  process.exit(bad ? 1 : 0);
})();
