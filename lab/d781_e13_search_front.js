// d781 · 2026-10-05 E13 搜索前端（设计「搜索-1入口」「搜索-2搜索页」，用户已通过）
//   入口：流水页顶（领导 / 库管 / 物采 / 业务经理 / 运维走 list 本岗原页）、客户「我的计划」页顶（含槽内模块 pg-myplan）；看板首屏、闻喜库不放。
//   搜索页在分包 pages/search；不够最短长度不发请求；命中段高亮（车号去分隔、不分大小写）；状态色走 stview；
//   点结果暂走现有详情页（openBiz 接口位，E10 route.open 合进来再换）；空结果只一句「没有找到」。
// 只读文件 + 本进程里桩 Page / wx / api，不连云。
const fs = require('fs'), path = require('path'), Module = require('module');
const ROOT = path.join(__dirname, '..'), MP = path.join(ROOT, 'miniprogram');
const rd = p => fs.readFileSync(path.join(ROOT, p), 'utf8');
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };

// ── 一、入口与分包（静态）──
const app = JSON.parse(rd('miniprogram/app.json'));
const subs = app.subpackages || app.subPackages || [];
ok(subs.some(s => s.root === 'pages/search' && (s.pages || []).join() === 'index') && (app.pages || []).indexOf('pages/search/index') < 0,
  '搜索页在分包 pages/search，不进主包');
const listW = rd('miniprogram/pages/list/index.wxml');
const own = listW.split('<pg-')[0];
ok(/class="sq"[^>]*bindtap="goSearch"/.test(own) && own.indexOf('class="sq"') < own.indexOf('class="seg"') && listW.split('class="sq"').length === 2,
  '流水页：搜索条在本岗原页最顶（分段之前），只一处');
const mpW = rd('miniprogram/pages/myplan/index.wxml'), pgW = rd('miniprogram/pages/list-tool/pg-myplan/index.wxml');
ok(/class="sq"[^>]*bindtap="goSearch"/.test(mpW) && /class="sq"[^>]*bindtap="goSearch"/.test(pgW) && mpW.indexOf('class="sq"') < mpW.indexOf('<usercard'),
  '客户「我的计划」页顶有搜索条（原页和槽内模块都有）');
const goRe = /goSearch\(\)\s*\{\s*go\('navigateTo', '\/pages\/search\/index'/;
ok(goRe.test(rd('miniprogram/pages/list/index.js')) && goRe.test(rd('miniprogram/pages/myplan/index.js')) && goRe.test(rd('miniprogram/pages/list-tool/logic-myplan.js')),
  '两处入口都走 go() 进 /pages/search/index');
const noEntry = ['pages/stock', 'pages/wxtask', 'pages/millstock', 'components/pg-board'].filter(d => fs.existsSync(path.join(MP, d)))
  .some(d => fs.readdirSync(path.join(MP, d)).some(f => /pages\/search|goSearch/.test(fs.readFileSync(path.join(MP, d, f), 'utf8'))));
ok(!noEntry, '看板首屏、闻喜库不放搜索入口');
const sW = rd('miniprogram/pages/search/index.wxml');
const texts = (sW.replace(/<!--[\s\S]*?-->/g, '').match(/>([^<>{}]*[一-龥][^<>{}]*)</g) || []).map(s => s.slice(1, -1).trim()).filter(Boolean);
ok(texts.join('|') === '取消|没有找到' && /placeholder="单号 \/ 车号 \/ 客户 \/ 规格"/.test(sW), '页面上的字只有取消、没有找到和字段名占位，不写说明');

// ── 二、搜索页行为（桩）──
const calls = [], navs = [];
let reply = () => Promise.resolve({ rows: [], cursor: '' });
// 点结果现走 utils/route.js 的 open()（真本，其中 go.js 也是真本）：桩 wx.getStorageSync（取本岗）和 wx.navigateTo（记下 url 并立刻 success 放锁）
global.wx = { getStorageSync: () => '', navigateTo: o => { navs.push('navigateTo ' + o.url); o.success && o.success(); }, getDeviceInfo: () => ({ benchmarkLevel: 10 }), showToast: o => navs.push('toast:' + o.title), navigateBack: o => o.fail && o.fail() };
// 10-24 F2-06：humanErr 从真本 utils/api.js 原文抠出来用（不整份 require，那份要连云）
const HUMAN_ERR = new Function(rd('miniprogram/utils/api.js').match(/const NET_RE[\s\S]*?\nfunction humanErr[\s\S]*?\n}\n/)[0] + 'return humanErr;')();
const realLoad = Module._load;
Module._load = function (req, parent, isMain) {
  if (/utils\/api\.js$/.test(req)) return { call: (a, d) => { calls.push([a, d]); return reply(a, d); }, humanErr: HUMAN_ERR };   // 10-24 F2-06：搜索页报错过 humanErr，桩用真本
  if (/utils\/go\.js$/.test(req)) return { go: (how, url, o) => navs.push(how + ' ' + url + ' ' + (o && o.what)), goHome: () => navs.push('home') };
  return realLoad.apply(this, arguments);
};
let def = null; global.Page = o => { def = o; };
require(path.join(MP, 'pages/search/index.js'));
Module._load = realLoad;
function mk() {
  const p = Object.assign({}, def, { data: JSON.parse(JSON.stringify(def.data)) });
  Object.keys(def).forEach(k => { if (typeof def[k] === 'function') p[k] = def[k].bind(p); });
  p.setData = o => { Object.assign(p.data, o); };
  return p;
}
const tick = () => new Promise(r => setTimeout(r, 5));
const flat = segs => segs.map(s => s.h ? '[' + s.t + ']' : s.t).join('');

(async function () {
  const P = mk(); P.onLoad({});
  ok(P.data.lite === true && P.data.kind === 'no', '低端机 .lite、默认单号');
  // 最短长度同服务端 SEARCH_MIN
  const srv = rd('cloudfunctions/api/index.js').match(/const SEARCH_MIN = (\{[^}]*\})/)[1];
  const fr = rd('miniprogram/pages/search/index.js').match(/const MIN = (\{[^}]*\})/)[1];
  ok(srv.replace(/\s/g, '') === fr.replace(/\s/g, ''), '最短长度与服务端 SEARCH_MIN 一致');
  P.onInput({ detail: { value: 'P20' } }); P.onConfirm(); await tick();
  P.data.kind = 'truck'; P.onInput({ detail: { value: 'ab-1 2' } }); P.onConfirm(); await tick();
  ok(calls.length === 0 && P.data.state === 'idle', '不够长不发请求（车号去分隔后算长度）、不出提示');

  reply = () => Promise.resolve({ rows: [
    { bizType: 'order', bizId: 'FAKE_O1', title: 'FAKE-OUT-1', status: '已出库', stCode: 'completed', tag: '出库单', cells: [{ k: '车号', v: 'FAKE·TA 01' }, { k: '吨数', v: '1.000' }] },
    { bizType: 'plan', bizId: 'FAKE_P1', title: 'FAKE-P-1', status: '出单中', stCode: 'keeper_export', tag: '计划', cells: [{ k: '规格', v: 'X' }] },
    { bizType: 'settle', bizId: 'FAKE/ST 1', title: 'FAKEST1', status: '已完成', stCode: 'completed', tag: '结算', cells: [] },
    { bizType: 'cs', bizId: 'FAKE_C1', title: 'FAKE-C-1', status: '已驳回', stCode: 'rejected', tag: '寄存', cells: [] }
  ], cursor: '4' });
  P.data.kind = 'truck'; P.onInput({ detail: { value: 'fake ta0' } }); P.onConfirm();
  ok(P.data.state === 'loading', '搜索中出骨架');
  await tick();
  const r0 = P.data.rows[0];
  ok(calls.length === 1 && calls[0][0] === 'qSearch' && calls[0][1].kind === 'truck' && calls[0][1].q === 'fake ta0' && calls[0][1].cursor === '',
    '够长才调 qSearch（原文给服务端，服务端自己规范化）');
  ok(flat(r0.cells[0].v) === '[FAKE·TA 0]1' && flat(r0.title) === 'FAKE-OUT-1', '车号高亮：去分隔、不分大小写，原样显示分隔符');
  ok(P.data.rows.map(r => r.tone).join(',') === 'g,,g,r', '状态色走 stview（完成绿、进行中默认、驳回红）');
  ok(r0.tag === '出库单' && P.data.rows[2].tag === '结算' && P.data.state === 'ok', '类型标照服务端下发');
  P.data.kind = 'no'; P.onInput({ detail: { value: 'fake-p' } }); P.onConfirm(); await tick();
  ok(flat(P.data.rows[1].title) === '[FAKE-P]-1', '单号高亮不分大小写');
  // 翻页
  P.onReachBottom(); await tick();
  ok(calls[calls.length - 1][1].cursor === '4' && P.data.rows.length === 8, '触底按游标接着取');
  // 点结果：现有详情跳转（openBiz 接口位）
  navs.length = 0;
  // route.open 自带 800ms 连点锁（LOCK_MS）：四次点之间把 Date.now 拨快 1 秒，才是四次独立的点
  const realNow = Date.now; let skew = 0; Date.now = () => realNow() + skew;
  [0, 1, 2, 3].forEach(i => { skew += 1000; P._opening = false; P.open({ currentTarget: { dataset: { i } } }); });
  ok(navs.join('\n') === ['navigateTo /pages/detail/index?id=FAKE_O1&from=search', 'navigateTo /pages/detail/index?plan=FAKE_P1&from=search',
    'navigateTo /pages/detail/index?settle=' + encodeURIComponent('FAKE/ST 1') + '&from=search', 'navigateTo /pages/detail/index?cs=FAKE_C1&from=search'].join('\n') &&
    typeof def.openBiz === 'function', '点结果走 openBiz → 现有详情页（四类各自的参数，单号编码）');
  skew += 1000; navs.length = 0; P._opening = false; P.open({ currentTarget: { dataset: { i: 0 } } }); P.open({ currentTarget: { dataset: { i: 0 } } });
  ok(navs.length === 1, '连点只跳一次');
  Date.now = realNow;
  // 空结果、迟到的旧回包
  reply = () => Promise.resolve({ rows: [], cursor: '' });
  P.onInput({ detail: { value: 'ZZZZ9' } }); P.onConfirm(); await tick();
  ok(P.data.state === 'empty' && P.data.rows.length === 0, '空结果（无权与不存在同一画面）');
  let late; reply = () => new Promise(r => { late = r; });
  P.onInput({ detail: { value: 'FAKE-OLD' } }); P.onConfirm();
  P.clear();
  late({ rows: [{ bizType: 'order', bizId: 'X', title: 'X', cells: [] }], cursor: '' }); await tick();
  ok(P.data.rows.length === 0 && P.data.state === 'idle', '清空后迟到的旧回包不落屏');
  reply = () => Promise.reject(new Error('网络不通'));
  navs.length = 0; P.onInput({ detail: { value: 'FAKE-ERR' } }); P.onConfirm(); await tick();
  ok(navs[0] === 'toast:网络不通' && P.data.state === 'idle', '出错弹一下，不留骨架');
  reply = () => Promise.reject(new Error('cloud.callFunction:fail -404011 errCode'));
  navs.length = 0; P.onInput({ detail: { value: 'FAKE-ERR2' } }); P.onConfirm(); await tick();
  ok(navs[0] === 'toast:服务暂不可用，请稍后再试或联系管理员' && P.data.state === 'idle', '云端原始报错不原样上屏，换人话（F2-06）');
  navs.length = 0; P.cancel();
  ok(navs[0] === 'home', '取消：回不去就回首页');
  console.log(bad ? '❌ d781 有 ' + bad + ' 项不过' : 'd781 passed ' + n);
  process.exit(bad ? 1 : 0);
})().catch(e => { console.log('❌ d781 出错 ' + (e && e.stack)); process.exit(1); });
