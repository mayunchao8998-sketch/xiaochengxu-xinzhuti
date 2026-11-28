// -*- coding: utf-8 -*-
// d3781 问137：审批页「待我办 0」时 AI 建议区必定有卡；取数失败不静默（留日志、不弹错、不挡页）。
//   端到端：服务端 qApproveSug（本地桩）→ cards.build；页面 loadSug 用假 call 跑。反证：把修复回退，对应断言必须变红
const path = require('path'), fs = require('fs'), Module = require('module');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
Module._initPaths();
const { load, S, as } = require('./load');
const ROOT = path.join(__dirname, '..');
const CF = path.join(ROOT, 'miniprogram/pages/approve/aisug/cards.js'), PF = path.join(ROOT, 'miniprogram/pages/approve/aisug/index.js');   // 问854：取数搬进分包组件 attached
const CSRC = fs.readFileSync(CF, 'utf8'), PSRC = fs.readFileSync(PF, 'utf8');
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const NOW = Date.UTC(2026, 9, 25, 4, 0, 0);   // 周日中午（北京），本周一＝10-19
Date.now = () => NOW;
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: '人' + id, role, status: 'active', phoneVerified: true }, x || {});
const loadCards = s => { const m = new Module(CF); m.filename = CF; m.paths = []; m._compile(s, CF); return m.exports; };
// 取出页面 loadSug，配假 call / 假 this 跑一遍；返回 { sug, errs, alerts }
function runLoadSug(src, callImpl, data) {
  const m = src.match(/    attached\(\) \{[^\n]*/);
  if (!m) return null;
  const errs = []; let alerts = 0;
  const fake = { data: Object.assign({ boss: true, total: 0, loadErr: false, cards: [], peT: '' }, data || {}), setData(o) { Object.assign(this.data, o); } };
  const fn = new Function('call', 'build', 'alert', 'console', 'return {' + m[0] + '}.attached;')(callImpl, loadCards(CSRC).build, () => { alerts++; }, { error: (...a) => errs.push(a.join(' ')) });
  fn.call(fake);
  return new Promise(r => setTimeout(() => r({ sug: fake.data.cards.length ? 1 : null, errs, alerts }), 20));
}
async function serverData(plans) {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [U('top', 'boss', { orgUnit: '公司领导' })];
  S.plans = plans; S.requests = []; S.orders = []; ['counters', 'oplogs'].forEach(c => { S[c] = []; });
  as('o-top');
  const api = load('cloudfunctions/api/index.js');
  return api.main({ action: 'qApproveSug' });
}
async function suite(CS, PS) {
  const C = loadCards(CS), out = {};
  // A 本周有已批：服务端有数、出卡
  let r = await serverData([{ _id: 'a', status: 'approved', reviewTime: new Date(NOW - 86400000), totalWeight: 36.479, orgUnit: '公司领导' }, { _id: 'b', status: 'rejected', reviewTime: new Date(NOW - 2 * 86400000), totalWeight: 5, orgUnit: '公司领导' }]);
  let cs = C.build(r.data);
  out.a = r.ok && cs.length >= 1 && cs[0].k === 'k1' && cs[0].cells[0].text === '1';
  ok(out.a, 'A 本周有已批：qApproveSug 回数、卡 1 本周已批 1 单（' + (cs[0] && cs[0].title) + '）');
  // B 本周一单没批（只有上月的老计划）：服务端回零数，AI 建议区仍必出卡 1
  r = await serverData([{ _id: 'o', status: 'approved', reviewTime: new Date(NOW - 20 * 86400000), totalWeight: 9, orgUnit: '公司领导', orderIds: ['x'] }]);
  cs = C.build(r.data);
  out.b = r.ok && r.data.approved === 0 && cs.length >= 1 && cs[0].k === 'k1' && /本周已批 0 单/.test(cs[0].title);
  ok(out.b, 'B 本周没批：仍出卡 1「本周已批 0 单」，不是一张都不出（实得 ' + cs.map(c => c.title).join(' / ') + '）');
  // C 页面：成功→写入 sug；total>0 时不取
  let p = await runLoadSug(PS, () => Promise.resolve({ approved: 1 }));
  out.c = !!p && p.sug === 1;
  ok(out.c, 'C 待办 0 时页面取到数据并写入 sug');
  p = await runLoadSug(PS, () => Promise.resolve({ approved: 1 }), { total: 2 });
  ok(p && p.sug === 1, 'D 问838／问854：审批首页有待办也取并出卡（原「待办>0 不出」随卡搬到领导审批首页作废）');
  // F 失败：留日志、不弹错、不抛、不挡页
  p = await runLoadSug(PS, () => Promise.reject(new Error('未知操作 qApproveSug')));
  out.f = !!p && p.errs.length === 1 && /问137/.test(p.errs[0]) && /未知操作/.test(p.errs[0]) && p.alerts === 0 && p.sug === null;
  ok(out.f, 'F 取数失败（如云函数未部署回「未知操作」）：console.error 留日志含原因、不弹错、sug 为空不挡页（实得 ' + (p && p.errs[0]) + '）');
  return out;
}
(async () => {
  const real = await suite(CSRC, PSRC);
  console.log('--- 反证 ---');
  const mut = async (name, cs, ps, key) => {
    const ob = bad, on = n, orig = console.log; console.log = () => {};
    let r; try { r = await suite(cs, ps); } catch (e) { r = {}; }
    console.log = orig; bad = ob; n = on;
    ok(r[key] === false || r[key] === undefined, '反证：' + name + ' → 对应断言变红');
  };
  const A = '  cs.push(card1(d));', B = "  if (n0(d.approved) + n0(d.rejected) > 0) cs.push(card1(d));";
  if (CSRC.indexOf(A) < 0) ok(false, '反证前提丢了：卡 1 必出'); else await mut('回退：本周没批就不出卡 1', CSRC.replace(A, B), PSRC, 'b');
  const catchRe = /\.catch\(err => \{ console\.error\('\[问137\][^\n]*\}\);/;
  if (!catchRe.test(PSRC)) ok(false, '反证前提丢了：失败留日志'); else await mut('回退：catch 全吞', CSRC, PSRC.replace(catchRe, '.catch(() => {});'), 'f');
  console.log(bad ? '失败 ' + bad : '全部通过 ' + n);
  process.exit(bad ? 1 : 0);
})();
