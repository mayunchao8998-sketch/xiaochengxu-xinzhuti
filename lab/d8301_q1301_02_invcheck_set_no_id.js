// -*- coding: utf-8 -*-
// d8301 · 问1301-02：api/invcheck.js runDaily 写 inv_selfcheck 时 doc(day).set 的 data 里不许带 _id
//   线上 ops_job_runs.invSelfCheck 失败 612 次、lastOkAt=0，原因「不能更新_id的值」；真库 set 带 _id 就抛错，桩不抛，所以这里自己守
//   反证：MUT=1 把 delete body._id 撤掉，set 的 data 带 _id，必须红（退出码 1）；锚点没命中退出 2
const fs = require('fs');
const path = require('path');
const cp = require('child_process');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const MUT = String(process.env.MUT || '');
if (MUT === '1') {
  const rd = fs.readFileSync;
  fs.readFileSync = function (f, ...rest) {
    const t = rd.call(this, f, ...rest);
    if (typeof t !== 'string' || !/cloudfunctions\/api\/invcheck\.js$/.test(String(f))) return t;
    const a = 'delete body._id;';
    if (t.indexOf(a) < 0) { console.log('反证原文没命中：' + a); process.exit(2); }
    return t.replace(a, '');
  };
}
const sdk = require('wx-server-sdk');
const sets = [];
const origDb = sdk.database;
sdk.database = function () {   // 真库 doc(id).set({data:{_id}}) 抛「不能更新_id的值」，桩不抛：包一层记下每次 set 的 data
  const db = origDb.apply(this, arguments);
  const col = db.collection.bind(db);
  db.collection = function (name) {
    const c = col(name), doc = c.doc.bind(c);
    c.doc = function (id) { const d = doc(id), set = d.set.bind(d); d.set = function (o) { sets.push({ coll: name, id: id, data: o && o.data }); return set(o); }; return d; };
    return c;
  };
  return db;
};
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const H = 3600e3, NOW = Date.parse('2026-10-16T03:10:00+08:00'), D = '2026-10-15';
(async () => {
  if (!MUT) console.log('\n【d8301】问1301-02 自检写库不带 _id');
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.__throwOn = null; S.__throwNth = null; S.__missing = [];
  S.inv_selfcheck = []; S.orders = [];
  as(''); const t = await api.main({ Type: 'Timer', now: NOW });
  const mine = sets.filter(x => x.coll === 'inv_selfcheck');
  ok(t && t.ok, '小时触发成功');
  ok(mine.length >= 1 && mine[0].id === D, '写了 ' + D + ' 的自检记录（set 记录 ' + mine.length + ' 条，防空转）');
  ok(mine.length >= 1 && mine.every(x => x.data && !Object.prototype.hasOwnProperty.call(x.data, '_id')), 'set 的 data 里没有 _id（真库带 _id 会抛「不能更新_id的值」）');
  ok(!!(S.inv_selfcheck || []).find(x => x._id === D), '桩里记录的 _id 仍是日期（文档 id 不丢）');
  if (MUT) { console.log(bad ? '\n红（符合反证预期）' : '\n全绿'); process.exit(bad ? 1 : 0); }
  const r = cp.spawnSync(process.execPath, [__filename], { env: Object.assign({}, process.env, { MUT: '1' }), encoding: 'utf8', timeout: 240000 });
  ok(r.status === 1, '反证 MUT=1（set 带 _id）→ 转红（退出码 ' + r.status + '）');
  console.log(bad ? '\n有失败 ' + bad : '\n全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
