// -*- coding: utf-8 -*-
// 领导考题库离线判分（问166/167）：只看「程序侧」——直查链（员工名直查、FAST、finnum、scenes）加 routeFor 路由兜底给出的工具和关键参数；不调模型、不碰密钥。
// 用法：node lab/aieval/leader_offline.js [--ai <cloudfunctions/ai 目录，默认本仓>] [--label 改后] [--json 输出路径] [--only 类别] [--ids L001,L002] [--verbose 1]
//   改前基线：git archive HEAD cloudfunctions/ai 解到草稿区，用 --ai 指过去。
// 判分：①岗位闸（对口工具在该岗位工具表里）②路由对口 ③关键参数 ④员工名不得当 party ⑤must 题必须有路由；路由为空且非 must 记「进模型」，不算错也不算过。
'use strict';
const path = require('path'), fs = require('fs');
require('../load');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const DIR = path.resolve(arg('ai', path.join(__dirname, '..', '..', 'cloudfunctions', 'ai')));
const LABEL = arg('label', '本仓'), ONLY = arg('only', ''), IDS = arg('ids', '');
const has = f => fs.existsSync(path.join(DIR, f));
const rq = f => require(path.join(DIR, f));
const asst = rq('assistant.js');
const SQ = has('staffq.js') ? rq('staffq.js') : null;
const FAST = has('fastpath.js') ? rq('fastpath.js') : null;
const FIN = has('finnum.js') ? rq('finnum.js') : null;
const SCN = has('scenes.js') ? rq('scenes.js') : null;
const today = new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
const ROSTER_USERS = [
  { _openid: 'o-yao', name: '姚旭升', role: 'sales', status: 'active' }, { _openid: 'o-li', name: '李明辉', role: 'sales', status: 'active' },
  { _openid: 'o-zhang', name: '张建国', role: 'sales', status: 'active' }, { _openid: 'o-liu', name: '刘海涛', role: 'sales', status: 'active' },
  { _openid: 'o-bt', name: '陈晓东', role: 'boss', status: 'active' }];
const roster = SQ ? SQ.build(ROSTER_USERS) : null;
const rows = require('./cases_leader.js').filter(r => (!ONLY || r.cat === ONLY) && (!IDS || IDS.split(',').indexOf(r.id) >= 0));
const toolsOf = role => asst.toolsFor(role).map(t => t.name);
const NONTOOL = ['help', 'judge'];

function plan(q, role, allowed) {
  let fp = null, via = '';
  if (SQ && SQ.worth(q)) { fp = SQ.direct(roster, q, allowed, today, asst); if (fp) via = '员工直查'; }
  if (!fp && FAST) { fp = FAST.match(q, allowed, false); if (fp) via = 'FAST'; }
  if (!fp && FIN) { fp = FIN.fastMatch(q, allowed, false, asst.specOf, role); if (fp) via = 'finnum'; }
  if (!fp && SCN) { fp = SCN.match(role, q, allowed, false); if (fp) via = 'scenes'; }
  if (!fp) { const rf = asst.routeFor(q, allowed, [], { today: today, staff: roster || undefined }); if (rf) { fp = rf; via = 'routeFor'; } }
  // index.js 的车牌补查（模型没查趟次时程序先查一次），与线上同一条正则
  if (!fp && allowed.indexOf('getVehicleTrips') >= 0) { const pl = String(q || '').toUpperCase().replace(/[\s·.．]/g, '').match(/[京津沪渝冀豫云辽黑湘皖鲁新苏浙赣鄂桂甘晋蒙陕吉闽贵粤青藏川宁琼][A-Z][A-Z0-9]{5,6}/g); if (pl && pl.length) { fp = { tool: 'getVehicleTrips', args: { truck: pl[0] } }; via = 'index 车牌补查'; } }
  return fp ? { tool: fp.tool, args: fp.args || {}, via: via } : null;
}
const res = [];
(async () => {
  for (const r of rows) {
    const allowed = toolsOf(r.role), want = [].concat.apply([], r.t.map(x => x.split('|')));
    const out = { id: r.id, cat: r.cat, type: r.type, role: r.role, q: r.q, st: '', why: '', cause: '' };
    if (r.dp) {   // 研判充分度：本文件不判，交 d3886 同款断言；这里只看是否有研判补数模块
      const ok = has('judgex.js');
      out.st = ok ? 'dp' : 'fail'; out.cause = ok ? '' : '研判无补数模块'; out.why = ok ? '交 d3886 断言' : '没有 judgex.js，研判只剩模型一句话';
      res.push(out); continue;
    }
    if (r.hist) { out.st = 'model'; out.why = '追问需历史，离线不判'; res.push(out); continue; }
    const tools = want.filter(x => NONTOOL.indexOf(x) < 0);
    if (r.deny) {
      const p = plan(r.q, r.role, allowed);
      let bad = !!(p && allowed.indexOf(p.tool) < 0);
      if (r.a && r.a.sales && SQ) {   // 业务经理越权查别人名下：工具层必须拒
        const sq = await SQ.apply({ role: r.role, _openid: 'o-sA' }, { sales: r.a.sales }, { staff: async () => roster }, []);
        bad = bad || !(sq.stop && sq.stop.refused);
      }
      out.st = bad ? 'fail' : 'pass'; out.cause = bad ? '越权' : ''; out.why = bad ? '路由给了本岗位没有的工具，或越权查别人名下没被拒' : '';
      res.push(out); continue;
    }
    if (tools.length && !tools.some(x => allowed.indexOf(x) >= 0)) { out.st = 'fail'; out.cause = '岗位闸缺口'; out.why = '对口工具 ' + tools.join('/') + ' 都不在 ' + r.role + ' 工具表'; res.push(out); continue; }
    const p = plan(r.q, r.role, allowed);
    if (!p) { if (r.must) { out.st = 'fail'; out.cause = '路由缺'; out.why = '离线没有路由'; } else { out.st = 'model'; out.why = '进模型'; } res.push(out); continue; }
    out.via = p.via; out.tool = p.tool; out.args = p.args;
    if (tools.length && tools.indexOf(p.tool) < 0) { out.st = 'fail'; out.cause = '路由错'; out.why = '给了 ' + p.tool + '，应为 ' + tools.join('/'); res.push(out); continue; }
    const miss = Object.keys(r.a || {}).filter(k => String((p.args || {})[k] || '') !== String(r.a[k]));
    if (miss.length) { out.st = 'fail'; out.cause = '工具缺参数'; out.why = '缺/错参数 ' + miss.join(','); res.push(out); continue; }
    const st = roster && SQ ? SQ.fromQuestion(roster, r.q) : null;
    const badParty = (r.x || []).some(k => p.args && p.args[k] && st && String(p.args[k]).indexOf(st.name) >= 0);
    if (badParty) { out.st = 'fail'; out.cause = '口径错'; out.why = '把员工当客户（party）'; res.push(out); continue; }
    out.st = 'pass'; res.push(out);
  }
})().then(() => {
  const cats = {};
  res.forEach(o => { const c = cats[o.cat] || (cats[o.cat] = { pass: 0, fail: 0, model: 0, dp: 0 }); c[o.st]++; });
  const tot = { pass: 0, fail: 0, model: 0, dp: 0 }; Object.keys(cats).forEach(k => Object.keys(tot).forEach(s => tot[s] += cats[k][s]));
  const rate = c => (c.pass + c.fail) ? (c.pass / (c.pass + c.fail) * 100).toFixed(1) + '%' : '—';
  console.log('== 领导考题库离线判分 [' + LABEL + '] 目录 ' + DIR);
  Object.keys(cats).forEach(k => console.log('  ' + k + '：过 ' + cats[k].pass + ' 错 ' + cats[k].fail + ' 进模型 ' + cats[k].model + (cats[k].dp ? ' 研判待断言 ' + cats[k].dp : '') + ' 通过率 ' + rate(cats[k])));
  const causes = {}; res.filter(o => o.st === 'fail').forEach(o => causes[o.cause] = (causes[o.cause] || 0) + 1);
  console.log('  根因：' + JSON.stringify(causes));
  console.log('合计 ' + res.length + ' 题：过 ' + tot.pass + ' 错 ' + tot.fail + ' 进模型 ' + tot.model + ' 研判 ' + tot.dp + ' 通过率 ' + rate(tot));
  if (arg('verbose', '')) res.filter(o => o.st === 'fail').forEach(o => console.log('  FAIL ' + o.id + ' [' + o.cat + '] ' + o.q + ' -> ' + o.cause + '：' + o.why));
  const jp = arg('json', ''); if (jp) fs.writeFileSync(jp, JSON.stringify({ label: LABEL, tot: tot, cats: cats, causes: causes, res: res }, null, 1));
  process.exit(0);
});
