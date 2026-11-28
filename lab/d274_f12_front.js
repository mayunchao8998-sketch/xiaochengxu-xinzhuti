// d274 · F12 前端回传所见版本（2026-09-24 第 1-2 批，代码）：抢先类六个动作的每个提交点都带 seenRev；列表 / 详情的视图对象带 rev
// 过渡期满（上线 7 天）以后不带 seenRev 服务端一律拒「请更新小程序后再试」——漏一处就是那一页的按钮全部点不动
const path = require('path'), fs = require('fs');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const MP = path.join(__dirname, '..', 'miniprogram');
const PRE = ['markPlanExported', 'exportCustStock', 'reviewPlan', 'cancelMyPlan', 'fixCustZone'];
(async () => {
  console.log('\n【d274】F12 前端回传 seenRev');
  const hits = [];
  const walk = d => fs.readdirSync(d).forEach(n => { const f = path.join(d, n); if (fs.statSync(f).isDirectory()) { if (!/^pg-/.test(n)) walk(f); } else if (/\.js$/.test(n) && n !== 'logic.js') fs.readFileSync(f, 'utf8').split('\n').forEach(l => { if (/submitFlow\('(\w+)'/.test(l)) hits.push([path.relative(MP, f), l]); }); });
  ['pages', 'utils', 'components'].forEach(d => walk(path.join(MP, d)));
  const pre = hits.filter(([, l]) => { const a = l.match(/submitFlow\('(\w+)'/)[1]; return PRE.indexOf(a) >= 0 || (a === 'reviewRequest' && /pass: true/.test(l)); });
  // 提交参数是同一函数里先拼好的 args（const args = { …, seenRev: … }）也算
  const miss = pre.filter(([f, l]) => !/seenRev: /.test(l) && !(/submitFlow\('\w+', args\)/.test(l) && /const args = \{[^}]*seenRev: /.test(fs.readFileSync(path.join(MP, f), 'utf8'))));
  // 1a06e94 撤 custstock 页，少一处提交点：下限 10 → 9
  ok(pre.length >= 9 && miss.length === 0, '抢先类提交点一律带 seenRev（' + pre.length + ' 处，没带的 ' + miss.length + ' 处' + (miss[0] ? '，如 ' + miss[0][0] + '：' + miss[0][1].trim().slice(0, 60) : '') + '）');
  // 动态：planActs.approve / cancelMine 把视图对象上的 rev 原样带上去
  global.wx = global.wx || {}; global.getApp = global.getApp || (() => ({ globalData: {} }));
  const sent = [];
  const fakeApi = { call: async () => ({}), dropCache() {}, askNotice: async () => true, alert() {}, modal: o => { if (o && o.success) o.success({ confirm: true, content: '原因' }); },
    newReqId: async () => 'r' + '3'.repeat(32), submit: async (a, d) => { sent.push([a, d]); return { ok: true, data: {} }; } };
  const Mod = require('module'), orig = Mod._load;
  Mod._load = function (req, parent) { const pf = (parent && parent.filename) || ''; if (/miniprogram\/utils\/(planActs|submitFlow)\.js$/.test(pf) && /^\.\/api(\.js)?$/.test(req)) return fakeApi; return orig.apply(this, arguments); };
  ['../miniprogram/utils/planActs.js', '../miniprogram/utils/submitFlow.js'].forEach(m => { try { delete require.cache[require.resolve(m)]; } catch (e) {} });
  const PA = require('../miniprogram/utils/planActs.js'); Mod._load = orig;
  const host = { isBusy: () => false, busy() {}, ok() {}, reload() {} };
  PA.approve({ _id: 'P1', rev: 7, schemeCode: 'JH-1', w: 1 }, host);
  await new Promise(r => setTimeout(r, 20));
  const ap = sent.find(x => x[0] === 'reviewPlan');
  ok(ap && ap[1].seenRev === 7, 'planActs 批准计划：seenRev = 视图上的 rev（' + (ap && ap[1].seenRev) + '）');
  // 视图对象带 rev（列表页映射）
  const src = f => fs.readFileSync(path.join(MP, f), 'utf8');
  ok(/_id: p\._id, rev: p\.rev,/.test(src('pages/planexport/index.js')) && /_id: p\._id, rev: p\.rev,/.test(src('pages/planapprove/logic.js')) && /_id: r\._id, rev: r\.rev,/.test(src('pages/approve/index.js')) && /_id: p\._id, rev: p\.rev,/.test(src('pages/myplan/index.js')),
    '提货、审批、改单审批、我的计划：视图对象带 rev');
  ok(/cs: \{ id: j\._id, rev: j\.rev,/.test(src('pages/detail/index.js')) && /wdReq\._id, rev: p\.wdReq\.rev,/.test(src('pages/detail/index.js')) && /_id: p\._id, rev: p\.rev, schemeCode/.test(src('pages/detail/index.js')),
    '详情页：客户存货、计划、撤回申请带 rev');
  console.log(bad ? '\n❌ d274 有 ' + bad + ' 处不对' : '\n✅ d274 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
