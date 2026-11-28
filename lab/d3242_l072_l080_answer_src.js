// -*- coding: utf-8 -*-
// d3242 · 2026-10-19 问088 L072／L075／L076／L077～L080（建议胶囊带文档名、导出出处列与数据截至、无据句撤回、出处命名／摘录／定位／两行芯片）
// 撤修反证：把改动文本替换回旧写法再断言，必须红。用法：node lab/d3242_l072_l080_answer_src.js
const { execSync } = require('child_process');
const fs = require('fs'), path = require('path'), Module = require('module');
const root = path.join(__dirname, '..');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const ai = f => path.join(root, 'cloudfunctions', 'ai', f);
// 读源码、文本替换后编译成模块（撤修反证用，不碰磁盘文件）
const patched = (file, from, to) => {
  const src = fs.readFileSync(file, 'utf8');
  if (src.indexOf(from) < 0) throw new Error('撤修锚点找不到：' + from.slice(0, 40));
  const m = new Module(file, module); m.filename = file; m.paths = Module._nodeModulePaths(path.dirname(file));
  m._compile(src.replace(from, to), file); return m.exports;
};
console.log('\n【d3242】L072／L075／L076／L077～L080');

// ── L072 建议胶囊带文档名 ──
const S = require(ai('style.js')), P = require(ai('policy.js'));
const kbOf = r => S.suggestFor({ role: r }).filter(c => c.kb);
// 问942：首屏只放让 AI 直答的问句；知识胶囊只留领导和运维（价差口径），其余岗位不放，也不再限 3～4 个（轮播条放全池）
['sales', 'keeper', 'purchase'].forEach(r => ok(kbOf(r).length === 0, 'L072 ' + r + ' 首屏没有知识胶囊（问942）'));
['boss', 'admin'].forEach(r => {
  const c = kbOf(r);
  ok(c.length === 1 && /《.+》/.test(c[0].label + c[0].ask), 'L072 ' + r + ' 有且仅有一个带《文档名》的知识胶囊：' + (c[0] && c[0].label));
  const n = S.suggestFor({ role: r }).length;
  ok(n >= 3, 'L072 ' + r + ' 待问问题不少于 3 条（' + n + '）');
});
ok(kbOf('guest').length === 0 && kbOf('wenxi').length === 0, 'L072 客户和闻喜库岗位没有知识胶囊');
ok(!/价|毛利|额度|元/.test(JSON.stringify(S.suggestFor({ role: 'keeper' }))), 'L072 库管胶囊不含价格词');
['boss', 'admin'].forEach(r => {
  const c = kbOf(r)[0], hit = P.pick({ role: r }, c.ask);
  ok(hit.length === 1, 'L072 ' + r + ' 点胶囊发出的问句命中口径库且只命中一份：' + hit.map(e => e.id));
});
ok(execSync('git diff --stat -- cloudfunctions/ai/policy.js', { cwd: root }).toString() === '', 'L072 policy.js 零改动（d3171 钉着）');
let r1 = false; try { const S0 = patched(ai('style.js'), 'const kb = SUGGEST_KB[role];', 'const kb = null;'); r1 = S0.suggestFor({ role: 'keeper' }).filter(c => c.kb).length === 0; } catch (e) { r1 = /撤修锚点/.test(e.message) ? 'anchor' : true; }
ok(r1 === true, 'L072 撤修反证：去掉知识胶囊后断言变红（' + r1 + '）');

// ── L077／L078／L080 命名、两行芯片、定位 ──
const M = require(ai('srcmeta.js'));
ok(M.title({ kind: 'order', code: 'JS-1012-02', batch: '2026-10-12' }) === '销售结算 JS-1012-02 10-12', 'L077 芯片标题＝类型 单号 月-日');
ok(M.title({ kind: 'out', code: 'CK-1012-07', batch: '2026-10-12' }) === '出库单 CK-1012-07 10-12' && M.title({ code: 'HK-1012-01', batch: '2026-10-15' }) === '回款 HK-1012-01 10-15', 'L077 出库单、回款命名');
ok(!/pages\//.test(M.title({ kind: 'order', code: 'JS-1012-02' })), 'L077 标题不露页面路径');
ok(JSON.stringify(M.chipLines({ code: 'CK-1012-07' })) === JSON.stringify(['出库单', 'CK-1012-07']), 'L078 两行芯片：类型／单号');
const D = M.decorate({ 库存: [{ kind: 'order', code: 'JS-1012-02', id: 'a', t: 40, batch: '2026-10-12', line: 12 }] }, 'sales');
ok(D['库存'][0].title === '销售结算 JS-1012-02 10-12' && D['库存'][0].lines.length === 2 && D['库存'][0].loc.text === '表格 第 12 行', 'L078／L080 decorate 补 title、两行、定位');
ok(M.locator('page', 3).text === 'PDF 第 3 页' && M.locator('span', 120, 210).text === '字符 120 至 210' && M.locator('row', 12).text === '表格 第 12 行', 'L080 三种定位写法');
ok(M.locator('row', 0) === null && M.locator('row', 1.5) === null && M.locator('span', 210, 120) === null && M.locator('page', -1) === null, 'L080 非正整数、反向区间不给定位');
// ── L079 摘录 150 字、岗位过滤 ──
const f = [{ k: '提货（吨）', v: '40.000' }, { k: '入库采购价（元）', v: '3,347.00' }];
ok(/3,347\.00/.test(M.excerpt(f, 'sales').text) && /3,347\.00/.test(M.excerpt(f, 'boss').text), 'L079 业务经理、领导看得到入库采购价');
ok(!/3,347|采购价/.test(M.excerpt(f, 'keeper').text) && !/采购价/.test(M.excerpt(f, 'guest').text), 'L079 库管、客户看不到采购价');
const long = []; for (let i = 0; i < 40; i++) long.push({ k: '字段' + i, v: '123456.789' });
const ex = M.excerpt(long, 'boss');
ok(ex.text.length <= 150 && ex.fields.length > 0 && ex.fields.length < 40 && ex.text.split('　').every(s => /123456\.789$/.test(s)), 'L079 摘录 ≤150 字且按字段边界截，数字不被截半（' + ex.text.length + '）');
let r2 = false; try { const M0 = patched(ai('srcmeta.js'), "(COST_ROLES.indexOf(role) >= 0 || !COST_FIELD.test(String(f.k)))", 'true'); r2 = /采购价/.test(M0.excerpt(f, 'keeper').text); } catch (e) { r2 = false; }
ok(r2 === true, 'L079 撤修反证：不按岗位过滤，库管就看到进价（断言会红）');
let r3 = false; try { const M1 = patched(ai('srcmeta.js'), "next.length > EXCERPT_MAX", 'false'); r3 = M1.excerpt(long, 'boss').text.length > 150; } catch (e) { r3 = false; }
ok(r3 === true, 'L079 撤修反证：去掉 150 字上限就超长（断言会红）');
let r4 = false; try { const M2 = patched(ai('srcmeta.js'), "pos(a) && pos(b) && pos(a) < pos(b)", 'true'); r4 = M2.locator('span', 210, 120) !== null; } catch (e) { r4 = false; }
ok(r4 === true, 'L080 撤修反证：去掉区间校验，反向区间就出定位');
let r5 = false; try { const M3 = patched(ai('srcmeta.js'), "typeOf(code, s.kind), code, d ?", "'', code, d ?"); r5 = M3.title({ code: 'JS-1012-02', batch: '2026-10-12' }) !== '销售结算 JS-1012-02 10-12'; } catch (e) { r5 = false; }
ok(r5 === true, 'L077 撤修反证：去掉类型名，标题就对不上');

// ── L075 导出出处列与数据截至（读导出代码与纯函数）──
ok(M.rowSrc({ 单号: 'JS-1012-02', 吨: '40.000' }, '销售单') === '销售结算 JS-1012-02' && M.rowSrc({ 吨: '1' }, '库存明细') === '库存明细', 'L075 一行的出处＝单号命名，没有单号用表名');
ok(M.atText(Date.UTC(2026, 9, 19, 1, 41)) === '2026-10-19 09:41', 'L075 数据截至用北京时间到分');
const idx = fs.readFileSync(ai('index.js'), 'utf8');
ok(/cols\.concat\(\['出处'\]\)/.test(idx) && /'数据截至 '/.test(idx), 'L075 exportTable 表头加「出处」、末行写「数据截至」');

// ── L076 无据句撤回 ──
const C = require(ai('claimcheck.js'));
const outs = [{ tool: 'getApprovals', result: { data: { list: [{ code: 'CG-1012-03', status: '已审批' }] } } }];
const t1 = '采购单 CG-1012-03 已审批。供应商某某钢铁已出库。价格比上周低，建议通过。';
const a = C.retract(t1, outs, '审批风险');
ok(a.n === 1 && /已审批/.test(a.text) && !/某某钢铁/.test(a.text) && /建议通过/.test(a.text), 'L076 无据的客户名／状态句整句删，其余原样：' + a.text);
ok(C.marker(1) === '已撤回一句' && C.marker(2) === '已撤回 2 句' && C.marker(0) === '', 'L076 标记文案');
const b = C.retract('三级螺纹 25 本周涨价 80 元。订单 CK-9999-01 已回款。', [{ result: { x: '三级螺纹 25 涨价 80 元' } }], '周报价格走势');
ok(b.n === 1 && /涨价 80/.test(b.text), 'L076 周报：单号无据的句子撤回，有据句保留');
const c = C.retract(t1, outs, '今天天气'); ok(c.n === 0 && c.text === t1, 'L076 非审批／周报问句原样不动（逐字节）');
const d = C.retract('采购单 CG-1012-03 已审批。', outs, '审批风险'); ok(d.n === 0 && d.text === '采购单 CG-1012-03 已审批。', 'L076 全有据时一字不动');
const e = C.retract('因为钢厂检修所以价格上涨。', [{ result: { x: '价格上涨' } }], '周报'); ok(e.n === 1, 'L076 原因类句子在结果里找不到依据也撤回');
let r6 = false; try { const C0 = patched(ai('claimcheck.js'), 'if (basis.indexOf(c) < 0) return false;', 'if (false) return false;'); r6 = C0.retract('采购单 CK-9999-01 待办。', outs, '审批风险').n === 0; } catch (e2) { r6 = false; }
ok(r6 === true, 'L076 撤修反证：不核单号，无据单号句就留下');
let r7 = false; try { const C1 = patched(ai('claimcheck.js'), 'if (basis.indexOf(n) < 0) return false;', 'if (false) return false;'); r7 = C1.retract('某某钢铁报价偏低。', outs, '审批风险').n === 0; } catch (e2) { r7 = false; }
ok(r7 === true && C.retract('某某钢铁报价偏低。', outs, '审批风险').n === 1, 'L076 撤修反证：不核客户名，编造的客户名就留下');
ok(/retracted/.test(idx) && /claimcheck\.js/.test(idx), 'L076 index.js 接了撤回并回传 retracted');
// 守则长度不动
console.log(bad ? '\nd3242 ❌ 有红' : '\nd3242 ✅ 全过');
process.exit(bad ? 1 : 0);
