// d3350 · 问088 L427／L430：内部行情详情（站名、标题、页龄）＋抓不到拍截图
// 钉住（每条正例＋反证）：
//   L427 抓回的正文可带一行「标题：…」，存 title；写新价时把旧价存 prevPrice（页面「较上期」）；页龄＝现在－抓取时刻，没有抓取时刻写「页龄未知」，不写「最新」；岗位同参考行情
//   L430 抓不到（格式不符）明说并标「页面动态加载」，且不写库；截图 OCR 行由程序解析，日期行、越界价不算行情；采用时重新校验，旧拍摄不覆盖库里更新的行情，不碰 prices
//   接线：三个动作的岗位表、上传目录、分包、指导价页入口；客户的 pages/market、闻喜库、ROLE_TABS 零改动
// 反证：MUT=<k>
const L = require('./lib_d313x');
const MQF = 'cloudfunctions/ai/marketquote.js', MRF = 'cloudfunctions/ai/marketref.js', IDX = 'cloudfunctions/ai/index.js';
const MUTS = {
  no_title: [MQF, "if (tm && !title) {", "if (false) {"],
  no_prev: [MQF, "prevPrice: prev[r.spec] > 0 ? prev[r.spec] : null,", "prevPrice: null,"],
  latest: [MRF, "if (!(t > 0) || t > now + 60000) return { ms: null, text: '' };", "if (!(t > 0) || t > now + 60000) return { ms: 0, text: '0 分钟' };"],
  no_dyn: [MRF, "dynamic: r.why === '格式不符'", "dynamic: false"],
  date_ok: [MRF, "if (!ln || DATE_RE.test(ln) ||", "if (!ln ||"],
  range_ok: [MRF, "if (!(price >= PRICE_MIN && price <= PRICE_MAX) || spec.length < 2", "if (spec.length < 2"],
  adopt_range: [MRF, "|| !(price >= PRICE_MIN && price <= PRICE_MAX) || seen[spec] || rows.length >= ROWS_MAX) return;", "|| seen[spec] || rows.length >= ROWS_MAX) return;"],
  no_newer: [MRF, "if (old && Number(old.fetchedAt) >= shotAt) { skipped++; continue; }", ""],
  guest_list: [MRF, "if (!me || MQ.ROLES.indexOf(me.role) < 0) return { refused: true };\n  const cfg = MQ.config(d.env);\n  let fetch", "const cfg = MQ.config(d.env);\n  let fetch"],
  allow_keeper: [IDX, "marketShot:     ['boss', 'admin', 'purchase', 'sales'],", "marketShot:     ['boss', 'admin', 'purchase', 'sales', 'keeper'],"],
  no_dir: [IDX, "marketShot: ['marketshot/'], planBatch: ['planbatch/'] };", "planBatch: ['planbatch/'] };"],   // 2026-10-23 合并后修红：UPLOAD_DIRS 里 marketShot 后已并入 planBatch，撤修锚点改指新位置（撤掉 marketShot 目录仍须变红）
  no_entry: ['miniprogram/pages/prices/index.wxml', '<view class="mr-go" wx:if="{{mrOk}}" bindtap="goMr">外部行情 <text class="zf"></text></view>', ''],
  say_latest: ['miniprogram/pages/marketref/index.wxml', '页龄未知</text>', '最新</text>']
};
L.mutate(MUTS);
const { ok, src } = L;
const { S, seed } = require('./d2050_common');
const cloud = require('wx-server-sdk');
const db = () => cloud.database();
const MQ = require('../cloudfunctions/ai/marketquote.js'), MR = require('../cloudfunctions/ai/marketref.js');
const T0 = Date.UTC(2026, 9, 19, 2, 0, 0), DAY = 86400000;
const ENV = { MARKET_QUOTE_URL: 'https://quotes.example.com/ref.txt', MARKET_QUOTE_HOSTS: 'example.com' };
const BOSS = { role: 'boss', name: '总经理', _openid: 'o-b' }, GUEST = { role: 'guest', name: '客户', _openid: 'o-g' }, KEEP = { role: 'keeper', name: '库管', _openid: 'o-k' };
const get = body => async () => ({ status: 200, body, cut: false });
(async () => {
  console.log('\n【d3350】问088 L427／L430 行情详情' + (process.env.MUT ? '（撤修：' + process.env.MUT + '）' : ''));
  // ---- L427 标题与较上期 ----
  const p = MQ.parseQuotes('标题：三级螺纹 25 华北报价上调\nΦ16,3410\nΦ20,3450.5', false);
  ok(p && p.title === '三级螺纹 25 华北报价上调' && p.rows.length === 2, 'L427 正例：正文里的「标题：」行存成 title，行情行照旧解析');
  ok(MQ.parseQuotes('Φ16,3410', false).title === '' && MQ.parseQuotes('标题：x\n乱写一行', false) === null, 'L427 反证：没有标题行存空；其余行对不上仍整次作废');
  seed(); S.market_quotes = [];
  MQ._reset();
  await MQ.refresh({ db: db(), now: T0, env: ENV, get: get('标题：周评\nΦ16,3410') });
  let q = S.market_quotes.filter(x => x.spec === 'Φ16')[0];
  ok(q && q.title === '周评' && q.prevPrice === null, 'L427 正例：首次写入存标题，没有上期价存 null');
  MQ._reset();
  await MQ.refresh({ db: db(), now: T0 + 3600000, env: ENV, get: get('标题：周评\nΦ16,3440') });
  q = S.market_quotes.filter(x => x.spec === 'Φ16')[0];
  ok(q && q.price === 3440 && q.prevPrice === 3410, 'L427 正例：第二次写入把上一版的价存成 prevPrice（较上期 +30）');
  // ---- L427 页龄 ----
  ok(MR.ageOf(T0 - 3 * DAY, T0).text === '3 天' && MR.ageOf(T0 - 90 * 60000, T0).text === '1 小时' && MR.ageOf(T0 - 5 * 60000, T0).text === '5 分钟', 'L427 正例：页龄按 现在－抓取时刻 算，分钟、小时、天');
  const unk = MR.viewRow({ spec: 'x', price: 3000, source: 'a.example.com' }, T0), unk2 = MR.viewRow({ spec: 'x', price: 3000, fetchedAt: T0 + 9 * DAY }, T0);
  ok(unk.ageUnknown === true && unk.ageText === '' && unk2.ageUnknown === true, 'L427 反证：没有抓取时刻或时刻在未来，页龄未知（ageUnknown），不给「最新」或 0 分钟');
  const lv = MR.viewRow({ spec: 'x', price: 3880, prevPrice: 3850, source: 's', title: 't', fetchedAt: T0 }, T0), lv0 = MR.viewRow({ spec: 'x', price: 3880 }, T0);
  ok(lv.delta === 30 && lv0.delta === null && lv0.prev === null, 'L427 正例：较上期＝现价－上期价；没有上期价为 null（页面写「—」）');
  // ---- list：岗位、失败 ----
  seed(); S.market_quotes = []; MQ._reset();
  S.market_quotes.push({ _id: 'q_aaa', spec: 'Φ16', price: 3410, source: 'quotes.example.com', title: '周评', fetchedAt: T0 - 3 * DAY, fetchedAtText: 'x' });
  let r = await MR.list(BOSS, {}, { db: db(), now: T0, env: ENV });
  ok(!r.refused && r.rows.length === 1 && r.rows[0].ageText === '3 天' && r.rows[0].title === '周评' && r.rows[0].site === 'quotes.example.com', 'L427 正例：领导读到站名、标题、页龄三要素');
  r = await MR.list(GUEST, {}, { db: db(), now: T0, env: ENV });
  const r2 = await MR.list(KEEP, {}, { db: db(), now: T0, env: ENV });
  ok(r.refused === true && r2.refused === true, 'L427 反证：客户、库管读不到');
  const before = JSON.stringify(S.market_quotes);
  MQ._reset();
  r = await MR.list(BOSS, { fresh: true }, { db: db(), now: T0, env: ENV, get: get('<html><body>loading...</body></html>') });
  ok(r.fetch.state === 'fail' && r.fetch.dynamic === true && r.fetch.site === 'quotes.example.com', 'L430 正例：抓回来不是行情文本，状态 fail 并标 dynamic（页面动态加载），带站名');
  ok(JSON.stringify(S.market_quotes) === before && r.rows.length === 1, 'L430 反证：失败不写库，旧缓存原样');
  // ---- L430 截图解析 ----
  const rows = MR.parseShot(['2026-10-19 09:41', '三级螺纹 25 3,850.00', '盘螺 8　3920 元/吨 +30', '某某建材价格网', '电话 13800138000', '盘螺 8 99', '规格 价格']);
  ok(rows.length === 2 && rows[0].spec === '三级螺纹 25' && rows[0].price === 3850 && rows[1].spec === '盘螺 8' && rows[1].price === 3920, 'L430 正例：OCR 行里的「规格 价格」读成候选行情（千分位、元/吨、涨跌尾巴都认）');
  ok(!MR.parseShot(['更新 2026-10-19 3880', '更新 2026.10.19 3880', '2026年10月 螺纹 3880']).length, 'L430 反证：带日期的行不当行情（2026 不是价）');
  ok(!MR.parseShot(['螺纹 100', '螺纹 30000']).length && MR.parseShot(['螺纹 100']).length === 0, 'L430 反证：价格越界（<500 或 >20000）不当行情');
  ok(MR.shotAtOf('cloud://e/marketshot/ab/' + (T0 - 1000) + '.jpg', T0) === T0 - 1000 && MR.shotAtOf('cloud://e/marketshot/ab/123.jpg', T0) === T0, 'L430 正例：拍摄时刻取上传路径里的毫秒，取不到用现在');
  // ---- L430 采用 ----
  seed(); S.market_quotes = []; S.prices = [{ _id: 'p1', mill: 3000 }];
  const pb = JSON.stringify(S.prices);
  let a = await MR.adopt(BOSS, { rows: [{ spec: '盘螺 8', price: 3920 }, { spec: '三级螺纹 25', price: 99 }, { spec: '盘螺 8', price: 3000 }], shotAt: T0 - 1000 }, { db: db(), now: T0, env: ENV });
  q = S.market_quotes.filter(x => x.spec === '盘螺 8')[0];
  ok(a.adopted === 1 && S.market_quotes.length === 1 && q.price === 3920 && q.fetchedAt === T0 - 1000 && q.via === 'shot' && q.source === 'quotes.example.com', 'L430 正例：采用只收合格行（越界价、重复规格丢掉），存拍摄时刻、站名、via=shot');
  ok(JSON.stringify(S.prices) === pb, 'L430 正例：采用不碰 prices 指导价');
  a = await MR.adopt(BOSS, { rows: [{ spec: '盘螺 8', price: 3500 }], shotAt: T0 - 5000 }, { db: db(), now: T0, env: ENV });
  q = S.market_quotes.filter(x => x.spec === '盘螺 8')[0];
  ok(a.adopted === 0 && a.skipped === 1 && q.price === 3920, 'L430 反证：比库里更旧的拍摄不覆盖较新的行情');
  a = await MR.adopt(BOSS, { rows: [{ spec: '盘螺 10', price: 99999 }], shotAt: T0 }, { db: db(), now: T0, env: ENV });
  ok(a.bad === true && a.adopted === 0 && !S.market_quotes.filter(x => x.spec === '盘螺 10').length, 'L430 反证：客户端硬塞越界价，服务端重新校验后拒');
  a = await MR.adopt(GUEST, { rows: [{ spec: '盘螺 8', price: 3900 }] }, { db: db(), now: T0, env: ENV });
  ok(a.refused === true, 'L430 反证：客户不能采用');
  // ---- 接线（静态） ----
  const ix = src(IDX);
  const roles = n => (new RegExp('\\b' + n + ':\\s*(\\[[^\\]]*\\])').exec(ix) || [0, '[]'])[1].replace(/[\[\]' ]/g, '');
  ok(['marketRefList', 'marketShot', 'marketRefAdopt'].every(n => roles(n) === 'boss,admin,purchase,sales'), '接线 正例：三个动作的岗位表＝领导、运维、物采、业务经理');
  ok(/marketShot: \['marketshot\/'\]/.test(ix) && /fileOk\(fileID, UPLOAD_DIRS\.marketShot, me\)/.test(ix), '接线 正例：截图只认本人 marketshot/ 目录下刚传的图');
  const app = JSON.parse(src('miniprogram/app.json'));
  ok(app.subpackages.some(s => s.root === 'pages/marketref' && s.pages.indexOf('index') >= 0) && app.pages.indexOf('pages/marketref/index') < 0, '接线 正例：新页面在分包，不进主包');
  ok(/class="mr-go" wx:if="\{\{mrOk\}\}" bindtap="goMr"/.test(src('miniprogram/pages/prices/index.wxml')), '接线 正例：指导价页有外部行情入口（按岗位出现）');
  const wx = src('miniprogram/pages/marketref/index.wxml');
  ok(/站名/.test(wx) && /标题/.test(wx) && /页龄/.test(wx) && /页龄未知/.test(wx) && !/最新/.test(wx), 'L427 页面：行情来源三要素齐，没有页龄写「页龄未知」，页面里没有「最新」字样');
  ok(/拍行情截图/.test(wx) && /采用这 \{\{shot\.rows\.length\}\} 条/.test(wx) && /不用了/.test(wx), 'L430 页面：抓不到有「不用了」「拍行情截图」，识别后「采用这 N 条」');
  const cp = require('child_process');
  // 2026-11-21 问1169-4（审核裁，只前移钉点、判据不放宽）：起点由 98d8121b 前移到 9361c6ecf。其间例外：market 为问810／问810c（11-08 涨跌色，用户令）、问1061-03（11-14 青底字收尾）；
  //   wxtask 为问1017 已批例外两提交（b1a54d8ea、9361c6ecf，d869 已认）；role.js 零差异
  const PIN = '9361c6ecf', FZ = ['miniprogram/pages/market', 'miniprogram/pages/wxtask', 'miniprogram/utils/role.js'];
  const FZ2 = FZ.filter(x => !/role\.js$/.test(x)), r1184 = () => require('./_role1184b.js').zeroOrCuststock(PIN);   // 问1184-02：role.js 只放被删的 custstock 一行
  const dif = cp.spawnSync('git', ['diff', '--stat', PIN, '--'].concat(FZ2), { cwd: L.ROOT, encoding: 'utf8' });
  ok(dif.status === 0 && dif.stdout.trim() === '' && r1184(), '冻结区 客户 pages/market、闻喜库 pages/wxtask、ROLE_TABS（utils/role.js）相对起点零改动');
  // 反证：真改 wxtask 或 role.js 一个字节必红（try/finally 还原）
  const fsx = require('fs'), pathx = require('path');
  ['miniprogram/pages/wxtask/index.js', 'miniprogram/utils/role.js'].forEach(rel => {
    const f = pathx.join(L.ROOT, rel), orig = fsx.readFileSync(f); let red = false;
    try { fsx.writeFileSync(f, Buffer.concat([orig, Buffer.from(' ')])); red = cp.spawnSync('git', ['diff', '--stat', PIN, '--'].concat(FZ2), { cwd: L.ROOT, encoding: 'utf8' }).stdout.trim() !== '' || !r1184(); } finally { fsx.writeFileSync(f, orig); }
    ok(red, '冻结区反证：改 ' + rel + ' 一个字节，零差异钉变红'); });
  L.done(__filename, MUTS);
})();
