// -*- coding: utf-8 -*-
// d8116 · 问1305-41：custbook 页（客户额度）——①业务经理的权限口径核实（本部／集采业务经理名下客户能只读看，贸易分公司业务经理拒是预期，d5990 ⑤ 已钉）；
//   ②任何报错不许露接口内部名：服务端 custbook.js 所有对用户的提示句不含接口名，页面 errText 把带接口名的报错换成人话。
// 反证：去掉页面 errText 过滤变红；服务端提示句里塞一个接口名变红。
const fs = require('fs'), path = require('path');
const R = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
let bad = 0; const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const NAME = /\b(?:q|set|add|del|my|list|submit)[A-Z][A-Za-z0-9]*/;
function errTextOf(src) { const m = src.match(/const errText = [^\n]*\n/); return m ? new Function(m[0] + 'return errText;')() : null; }
function leaks(srv) {   // 服务端 FAIL(...)／{ err: '...' } 里的中文提示句不得含接口名
  const out = []; const re = /(?:FAIL\(|err:\s*)'([^']*)'/g; let m;
  while ((m = re.exec(srv))) if (NAME.test(m[1])) out.push(m[1]);
  return out;
}
const PG = R('miniprogram/pages/custbook/index.js'), SV = R('cloudfunctions/api/custbook.js');
const f = errTextOf(PG);
ok(!!f, '静态：页面 errText 在');
ok(f && f(new Error('qCustBooks 没有权限看客户额度')) === '没取到客户额度', '带接口名的报错换成人话');
ok(f && f(new Error('没有权限看客户额度')) === '没有权限看客户额度' && f(new Error('不是你的客户')) === '不是你的客户', '业务提示原样给');
ok(f && f(null) === '没取到客户额度' && f({}) === '没取到客户额度', '空报错给兜底');
ok(PG.indexOf("error: errText(err)") >= 0, '静态：页面报错走 errText');
const mut = PG.replace(/const errText = [^\n]*\n/, "const errText = err => String((err && err.message) || '没取到客户额度');\n");
const fm = errTextOf(mut); ok(fm && fm(new Error('qCustBooks 没有权限看客户额度')).indexOf('qCustBooks') >= 0, '反证：去掉过滤后接口名露出（探针会红）');
ok(leaks(SV).length === 0, '服务端 custbook.js 提示句不含接口名' + (leaks(SV).length ? '：' + leaks(SV)[0] : ''));
ok(leaks(SV.replace("FAIL('没有权限看客户额度')", "FAIL('qCustBooks 没有权限看客户额度')")).length > 0, '反证：服务端提示句塞接口名后扫描变红');
console.log(bad ? '\n✗ d8116 有失败 ' + bad : '\n✓ d8116 全部通过');
process.exit(bad ? 1 : 0);
