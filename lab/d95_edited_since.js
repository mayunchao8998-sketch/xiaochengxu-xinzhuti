// 演练九五 · 2026-09-18：改过的单要让下游知道（qEditedSince / 流水表「改过」列 / 邮件一句）
// 由来：小程序里把那张错单改对了，**大表和导出过的报表还是错的**——而大表才是他们对账真正用的东西。
// 口径：只报事实、不动别人的表（改别人电脑上的 Excel 太危险，可能已经人工加过批注、调过格式）。
const fs = require('fs'), path = require('path');
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
const exp = load('cloudfunctions/export/index.js');
const call = async (who, ev) => { as(who); return await api.main(ev); };
let bad = 0; const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };

(async () => {
  console.log('\n【d95】改过的单：查得到、导得出、说得清');
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  const t2 = new Date(Date.now() - 2 * 86400000);
  S.users = [
    { _id: 'b', _openid: 'o-b', name: '杨晓锋', role: 'boss', status: 'active' },
    { _id: 's', _openid: 'o-s', name: '李杰', role: 'sales', status: 'active' },
    { _id: 's2', _openid: 'o-s2', name: '姚旭升', role: 'sales', status: 'active' },
    { _id: 'g', _openid: 'o-g', name: '高超', role: 'guest', status: 'active', company: '某公司' }
  ];
  S.plans = []; S.requests = []; S.counters = [];
  S.orders = [
    { _id: 'A', mode: 'out', voided: false, date: '2026-09-10', code: 'SJTH-202609-010',
      party: '山西立昂钢铁有限公司', salesOpenid: 'o-s', salesManager: '李杰', totalWeight: 28,
      editCount: 2, reexportNeeded: true,
      lastEdit: { by: '李杰', at: t2, approvedBy: '杨晓锋' },
      items: [{ spec: 'Φ16×9000', weight: 28, pieces: 12, salePrice: 3300 }] },
    { _id: 'B', mode: 'out', voided: false, date: '2026-08-20', code: 'SJTH-202608-020',
      party: '别家公司', salesOpenid: 'o-s2', salesManager: '姚旭升', totalWeight: 30,
      editCount: 1, lastEdit: { by: '姚旭升', at: new Date(Date.now() - 40 * 86400000), approvedBy: '杨晓锋' },
      items: [{ spec: 'Φ12×9000', weight: 30, pieces: 15, salePrice: 3200 }] },
    { _id: 'C', mode: 'out', voided: false, date: '2026-09-12', code: 'SJTH-202609-012',
      party: '没改过的', salesOpenid: 'o-s', salesManager: '李杰', totalWeight: 10,
      items: [{ spec: 'Φ16×9000', weight: 10, pieces: 4, salePrice: 3300 }] }
  ];

  console.log('\n══ ① 查：某天之后改过哪些单 ══');
  let r = await call('o-b', { action: 'qEditedSince' });
  ok(r.ok && r.data.n === 2, '改过的两张都查得到，得 ' + (r.data && r.data.n));
  ok(r.data.list.every(x => !/没改过的/.test(x.party)), '没改过的不在里面');
  const a = r.data.list.filter(x => x.code === 'SJTH-202609-010')[0];
  ok(a && a.editCount === 2 && a.by === '李杰' && a.approvedBy === '杨晓锋', '带出改了几次、谁改谁批');
  ok(a && a.reexport === true, '标出这张的文书要重导');

  console.log('\n══ ② 按月归拢：重导时是按月导的 ══');
  ok(r.data.months.length === 2 && r.data.months[0].month === '2026-09', '按月给出哪几个月要重导：'
    + r.data.months.map(m => m.month + '×' + m.n).join('，'));

  console.log('\n══ ③ 只查一段区间 ══');
  const from = new Date(Date.now() - 7 * 86400000).toISOString().slice(0, 10);
  r = await call('o-b', { action: 'qEditedSince', from: from });
  ok(r.ok && r.data.n === 1, '近 7 天只有一张，得 ' + r.data.n);

  console.log('\n══ ④ 岗位隔离：业务经理看不到别人改过的单 ══');
  r = await call('o-s', { action: 'qEditedSince' });
  const other = (r.data.list || []).filter(x => x.code === 'SJTH-202608-020')[0];
  ok(r.ok, '业务经理查得动');
  ok(!other && r.data.n === 1, '别人名下那张完全不下发');
  r = await call('o-g', { action: 'qEditedSince' });
  ok(!r.ok, '客户查不了：' + r.msg);

  console.log('\n══ ⑤ 流水表多一列「改过」 ══');
  const { _t } = exp;
  const src = fs.readFileSync(path.join(__dirname, '..', 'cloudfunctions', 'export', 'index.js'), 'utf8');
  ok(/'备注', '改过', '资料待补'\)/.test(src), '表头在「备注」后加了「改过」列（2026-09-25 51b 起「改过」后面再接一列「资料待补」）');
  ok(/function editedNote\(o\)/.test(src), '这一列的文字有专门的算法，不在行里现拼');
  // editedNote 现在用共享 stamp()（北京日）——隔离 eval 时把 stamp 注入作用域，跟 export 里逐字一致
  const stamp = function (d) { const b = d ? new Date(d) : new Date(); const x = new Date(b.getTime() + 8 * 3600 * 1000); const pad = function (n) { return String(n).padStart(2, '0'); }; return x.getUTCFullYear() + '-' + pad(x.getUTCMonth() + 1) + '-' + pad(x.getUTCDate()); };
  const pn = function (v) { return String(v || ''); };   // 2026-09-23 待办 1.10（D13）：editedNote 里的称呼换算 pn，隔离 eval 时按原样（称呼另由 d158 验）
  const note = (function () {
    const m = /function editedNote\(o\) \{[\s\S]*?\n\}/.exec(src);
    return eval('(' + m[0].replace('function editedNote', 'function') + ')');
  })();
  const txt = note(S.orders[0]);
  ok(/改过 2 次/.test(txt) && /李杰/.test(txt) && /重导/.test(txt), '文字写清改过几次、谁改谁批、要不要重导：' + txt);
  ok(note(S.orders[2]) === '', '没改过的那一行是空的，不占版面');

  console.log('\n══ ⑥ 邮件里点一句 ══');
  const mail = fs.readFileSync(path.join(__dirname, '..', 'cloudfunctions', 'dailyExportMail', 'index.js'), 'utf8');
  ok(/近 7 天有单据被改过/.test(mail), '邮件正文有这一段');
  ok(/需要重新导一份/.test(mail), '说清后果：旧的那份数已经不对了');
  ok(/strip\(editedNote\)/.test(mail), '这一段和别的段一样走 strip（正文不留本机路径，走查 M5）');

  console.log(bad === 0 ? '\n✅ d95 全部通过' : ('\n❌ d95 有 ' + bad + ' 处不对'));
  process.exit(bad === 0 ? 0 : 1);
})().catch(e => { console.error(e); process.exit(2); });
