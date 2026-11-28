// d3740 · 问088补 云端部分（L317 错误编号查询、L344 压缩标记、L332 语音留痕）源码静态守卫＋撤修反证
const fs = require('fs'), path = require('path');
const src = fs.readFileSync(path.join(__dirname, '..', 'cloudfunctions', 'ai', 'index.js'), 'utf8');
let n = 0, bad = 0;
function ck(name, ok) { n++; if (!ok) { bad++; console.log('✗ ' + name); } }
function suite(s) {
  return {
    allow: /aiErrByEid:\s*\['boss', 'admin'\]/.test(s),                       // 只两类领导和运维
    noq: /'aiStats', 'aiErrByEid', 'aiRunStatus'/.test(s),                     // 只读不占额度
    handler: /aiErrByEid: actAiErrByEid,/.test(s),
    fmt: /EID_RE = \/\^E-\[0-9A-HJ-NP-Z\]\{4\}\$\//.test(s),                   // 固定格式，别的当没有
    logOk: /eidOf\(e\) \? \{ eid: eidOf\(e\) \} : \{\}, e && e\.voice === true/.test(s),   // 成功留痕带 eid／语音
    logFail: /err: clip\(down[^\n]*\}, eidOf\(e\) \? \{ eid: eidOf\(e\) \} : \{\}\)/.test(s),  // 失败留痕也带 eid
    cmp: /if \(ctx\.compacted\) r\.data\.compacted = true;/.test(s),
    scoped: ((f) => /where\(\{ eid, at: db\(\)\.command\.gte\(since\) \}\)/.test(f) && !/where\(\{ eid[^}]*openid/.test(f))(s.slice(s.indexOf('async function actAiErrByEid'), s.indexOf('async function actAiStats')))  // 只运维／领导可查，不按人隔（10-25 本机审查第 2 条：钉点挪到新写法，加近 7 天窗口，只更严）
  };
}
const ok = suite(src);
Object.keys(ok).forEach(k => ck('正向 ' + k, ok[k]));
// 撤修反证：把每处修复换回旧写法，对应断言必须变红
const undo = {
  allow: s => s.replace("  aiErrByEid:   ['boss', 'admin'],", ''),
  noq: s => s.replace("'aiStats', 'aiErrByEid', 'aiRunStatus'", "'aiStats', 'aiRunStatus'"),
  handler: s => s.replace('aiErrByEid: actAiErrByEid,', ''),
  fmt: s => s.replace('E-[0-9A-HJ-NP-Z]{4}', 'E-.*'),
  logOk: s => s.replace('eidOf(e) ? { eid: eidOf(e) } : {}, e && e.voice === true', '{}, e && e.voice === true'),
  logFail: s => { const k = ', eidOf(e) ? { eid: eidOf(e) } : {})'; const i = s.lastIndexOf(k); return i < 0 ? s : s.slice(0, i) + ')' + s.slice(i + k.length); },
  cmp: s => s.replace('if (ctx.compacted) r.data.compacted = true;', ''),
  scoped: s => s.replace('where({ eid, at: db().command.gte(since) })', 'where({ eid, openid: me._openid })')   // 10-25 本机审查第 2 条
};
Object.keys(undo).forEach(k => {
  const t = undo[k](src);
  const red = !suite(t)[k] ;
  ck('撤修必红 ' + k, t !== src && red);
  if (t !== src && red) console.log('  撤修后变红：' + k);
});
console.log('d3740 问088补云端 共 ' + n + ' 项，失败 ' + bad + (bad ? '' : '，全部通过'));
process.exit(bad ? 1 : 0);
