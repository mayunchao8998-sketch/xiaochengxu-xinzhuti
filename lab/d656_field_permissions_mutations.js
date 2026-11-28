'use strict';
const Module = require('module'), fs = require('fs'), path = require('path');
const file = path.resolve(__dirname, '../cloudfunctions/api/fieldreg.js');
const testFile = require.resolve('./d654_field_exit_permissions');
const cases = [
  ['base恢复下发', "base: { c: 'S' }", "base: { c: 'D' }"],
  ['单位领导免除成本闸', "role === 'boss' && (!context", "role === 'never' && (!context"],
  ['嵌套剔除恢复错误字面路径', 'out = scrubCosts(out, 0, new WeakSet());', '/* nested cost kept */'],
  ['未知kind恢复放行', "alarm(kind + '|' + role + '|unknown|kind_unregistered', context);\n    return {};", "alarm(kind + '|' + role + '|unknown|kind_unregistered', context);\n    return doc;"],
  ['漏掉采购别名', 'buy_?price|in_?price|pur(chase)?_?price|jinjia|profit|gross|margin|funding|成本|进价|进货价|采购价|买入价|底价|保本价', 'buyPrice|in_?price|pur(chase)?_?price|jinjia|profit|gross|margin|funding|成本|进价'],
  ['无报警分支放行', 'return scrubCosts(doc, 0, new WeakSet());', 'return doc;'],
  ['游标校验丢失', "if (typeof cursor !== 'string' || !/^[a-f0-9]{64}$/.test(cursor))", 'if (false)'],
  ['报警泄露_id', 'scopeClass: x.scopeClass };', 'scopeClass: x.scopeClass, _id: x._id };'],
  ['元数据校验丢失', "return typeof s === 'string' && /^[A-Za-z_][A-Za-z0-9_.]{0,95}$/.test(s) ? s : 'invalid_key';", 'return s;'],
  ['形状深度保护丢失', 'depth > 32 || seen.has(v)', 'false || seen.has(v)'],
  ['shape_invalid恢复放行', "catch (e) { alarm(kind + '|' + role + '|unknown|shape_invalid', context); return {}; }", "catch (e) { alarm(kind + '|' + role + '|unknown|shape_invalid', context); return doc; }"]
];
(async () => {
let passed = 0;
for (const [index, [name, from, to]] of cases.entries()) {
  const original = Module._extensions['.js']; let hit = false, red = false;
  Module._extensions['.js'] = function(m, f) {
    if (f !== file) return original(m, f);
    const raw = fs.readFileSync(f, 'utf8'); if (!raw.includes(from)) throw Error('ANCHOR_MISSING');
    hit = true; m._compile(raw.replace(from, to), f);
  };
  const reviewFile = require.resolve('./d658_field_review_edges');
  delete require.cache[file]; delete require.cache[testFile]; delete require.cache[reviewFile];
  try { if (index < 4) require(testFile)(); else await require(reviewFile)(); } catch (e) { red = true; console.log('RED', name, e.message); }
  finally { Module._extensions['.js'] = original; delete require.cache[file]; delete require.cache[testFile]; delete require.cache[reviewFile]; }
  if (hit && red) passed++;
  console.log(name + ' 命中=' + hit + ' 红=' + red);
}
console.log('d656：反证通过 ' + passed + '、失败 ' + (cases.length - passed));
process.exitCode = passed === cases.length ? 0 : 1;
})().catch(e => { console.error(e); process.exitCode = 1; });
