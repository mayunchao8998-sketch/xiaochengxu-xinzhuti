// -*- coding: utf-8 -*-
// d3761 · 10-25 本机代码审查（问088补 问 AI 页）前端部分：第 1 条前端只带 logId／add，第 2 条按编号查多条、第 4 条重试带旧编号、
//   第 5 条刷新失败走出错态、第 6 条找回草稿不立即清、第 9 条保存计时器挂页面实例、第 10 条去掉恒真条件
// 正例：x088a_input 的方法真跑（本机存取换成记录桩）、x088b_eid.view 真跑；页面源码静态钉点；每条撤修反证（撤掉后对应断言必须变红）
require('./rep_gate'); // 问1104-28：反证替换命中闸（.rg＝.replace＋没命中就记红）
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const rd = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };

const suite = (S, quiet) => {
  const r = [];
  const t = (c, m) => { r.push([!!c, m]); };
  const ij = S.ij.replace(/\s+/g, ' ');
  t(/askFull\('markBad', \{ logId: m\.logId, add: nf\.rows\[nf\.rows\.length - 1\]\.v \}\)/.test(ij) && !/markBad', \{ logId: m\.logId, why/.test(ij), '1 补充只带 logId 和 add，不带 why');
  t(/this\._retryOf = req\.eid \|\| ''/.test(ij) && /if \(ro && req\.question\) req\.retryOf = ro/.test(ij), '4 20 秒重试带旧编号 retryOf');
  t(/delete req\.retryOf/.test(ij), '4 反证：非重试请求清掉带进来的 retryOf（重答、改问不带）');
  t((ij.match(/this\._mine = null; this\.setData\(\{ tdErr: true, tdRef: false \}\); this\._tvSync\(\)/g) || []).length === 2 && !/hit \? \{ tdRef: false \}/.test(ij), '5 刷新失败（返回不合格、请求抛错）两条路都走出错态并清旧卡');
  t(/XC\.write\(r, idk, d\.mine, Date\.now\(\)\); this\.setData\(\{ tdRef: false \}\)/.test(ij), '5 刷新成功照现在的写法');
  t(!/XQT\.isLow\('remindSet'\)/.test(ij) && /d\.remindSet && this\.data\.fx && this\.data\.fx\.remind\) this\.setData\(\{ msgs: this\.data\.msgs\.map\(x => \(x\.id === id \? Object\.assign\(\{\}, x, \{ qrec: XQT\.record/.test(ij), '10 去掉恒真的 isLow(\'remindSet\')，静默记录行为不变');
  t(!/^let saveT/m.test(S.inj) && /this\._qaSaveT/.test(S.inj) && !/\bsaveT\b/.test(S.inj.replace(/_qaSaveT/g, '')), '9 保存计时器挂页面实例（this._qaSaveT），无模块级变量');
  const fd = S.inj.slice(S.inj.indexOf('qaFind()'), S.inj.indexOf('qaDrop()'));
  t(fd.indexOf('draftClear') < 0 && /qaDraft: ''/.test(fd), '6 qaFind 不再清草稿，草稿条仍隐藏');
  t(/qaAfterSend\(\) \{.*?L\.draftClear\(\)/.test(S.inj), '6 发送后 qaAfterSend 才清草稿');
  return r;
};
const real = { ij: rd('miniprogram/pages/aiask/index.js'), inj: rd('miniprogram/pages/aiask/x088a_input.js') };
suite(real).forEach(([c, m]) => ok(c, m));

// 撤修反证
const mut = (label, key, from, to) => {
  const S = Object.assign({}, real);
  if (S[key].indexOf(from) < 0) { bad++; console.log('  ❌ 撤修反证 ' + label + '：找不到要撤的片段'); return; }
  S[key] = S[key].split(from).join(to);
  const red = suite(S).filter(x => !x[0]);
  ok(red.length > 0, '撤修反证 ' + label + ' → 变红' + (red[0] ? '：' + red[0][1] : ''));
};
mut('第1条', 'ij', "{ logId: m.logId, add: nf.rows", "{ logId: m.logId, why: (m.fb.tag ? [m.fb.tag] : []), add: nf.rows");
mut('第4条', 'ij', "this._retryOf = req.eid || '';", '');
mut('第5条', 'ij', "this._mine = null; this.setData({ tdErr: true, tdRef: false });", "this.setData(hit ? { tdRef: false } : { tdErr: true });");
mut('第10条', 'ij', "d.remindSet && this.data.fx && this.data.fx.remind) this.setData({ msgs: this.data.msgs.map(x => (x.id === id ? Object.assign({}, x, { qrec", "d.remindSet && this.data.fx && this.data.fx.remind && XQT.isLow('remindSet')) this.setData({ msgs: this.data.msgs.map(x => (x.id === id ? Object.assign({}, x, { qrec");
mut('第9条', 'inj', "const methods = {", "let saveT = null;\nconst methods = {");
mut('第6条', 'inj', "viewPark(this);   // 10-25 本机审查第 6 条", "viewPark(this); L.draftClear();   // 10-25 本机审查第 6 条");

(async () => {
  // 行为：x088a_input 真跑（本机存取换成记录桩）
  const lp = require.resolve(path.join(ROOT, 'miniprogram/utils/x088a_local.js'));
  const calls = [];
  let draft = '三级螺纹 32 还剩几吨';
  require.cache[lp] = { id: lp, filename: lp, loaded: true, exports: { parkList: () => [], parkAdd: () => {}, draftSave: t => calls.push(['save', t]), draftLoad: () => draft, draftClear: () => calls.push(['clear']) } };
  const { methods } = require(path.join(ROOT, 'miniprogram/pages/aiask/x088a_input.js'));
  const mk = () => { const pg = Object.assign({ data: { input: '', qaMenu: false }, setData(o) { Object.assign(this.data, o); } }, methods); return pg; };
  const A = mk(), B = mk();
  A.qaOnInput('页面甲的字'); B.qaOnInput('页面乙的字');
  await new Promise(r => setTimeout(r, 700));
  ok(calls.filter(c => c[0] === 'save').map(c => c[1]).sort().join() === '页面乙的字,页面甲的字', '9 行为：两个页面实例各自的保存计时器互不顶掉');
  A.qaOnInput('甲又改'); A.qaAfterSend(); B.qaOnInput('乙又改');
  await new Promise(r => setTimeout(r, 700));
  ok(!calls.some(c => c[0] === 'save' && c[1] === '甲又改') && calls.some(c => c[0] === 'save' && c[1] === '乙又改'), '9 行为：甲发送时只取消甲自己的计时器，乙的照存');
  calls.length = 0; A.data.qaDraft = '三级螺纹 32'; A.qaFind();
  ok(A.data.input === draft && A.data.qaDraft === '' && !calls.some(c => c[0] === 'clear'), '6 行为：找回草稿后输入框有字、草稿条隐藏、没有清草稿');
  calls.length = 0; A.qaAfterSend();
  ok(calls.some(c => c[0] === 'clear') && A.data.qaDraft === '', '6 行为：发送后才清草稿');

  // 第 2 条：x088b_eid.view
  const XE = require(path.join(ROOT, 'miniprogram/pages/aistats/x088b_eid.js'));
  const it = (at, role) => ({ at, role, step: '查库存', code: '超时', sec: 20.4, kind: 'timeout' });
  const v1 = XE.view(it(1760868067000, '业务经理'));
  ok(v1.alts === undefined && v1.cells.length === 4 && v1.same === undefined, '2 单条照原样：没有 alts（步骤、来源、状态码、用时四格）');
  const v2 = XE.view(Object.assign(it(1760868067000, '业务经理'), { items: [it(1760868067000, '业务经理'), it(1760000000000, '物采'), it(1759000000000, '库管')] }));
  ok(v2.alts && v2.alts.length === 2 && v2.alts[0].role === '物采' && v2.alts[1].cells.length === 4, '2 多条：第一条照原样，其余进 alts（带岗位）');
  { ok(XE.view(Object.assign(it(1, 'x'), { who: 'a1b2' })).cells.some(c => c.k === '来源' && c.v === 'a1b2'), '7 单条渲染「来源」格');
    ok(XE.view(it(1, 'x')).cells.some(c => c.k === '来源' && c.v === '—'), '7 没有 who 时来源显示 —');
    ok(XE.view(Object.assign(it(1, 'x'), { who: 'a1b2', same: true, items: [Object.assign(it(1, 'x'), { who: 'a1b2' }), Object.assign(it(2, 'x'), { who: 'a1b2' })] })).same === true, '7 多条同一人：same 为 true');
    ok(XE.view(Object.assign(it(1, 'x'), { who: 'a1b2', same: false, items: [Object.assign(it(1, 'x'), { who: 'a1b2' }), Object.assign(it(2, 'x'), { who: 'c3d4' })] })).same === false, '7 多条不同人：same 为 false');
    const src = rd('miniprogram/pages/aistats/x088b_eid.js'); ok(/k: '来源', v: String\(d\.who/.test(src) && !/k: '来源'/.test(src.rg(/\{ k: '来源'[^}]*\},?\n?/, '')), '7 来源格在源码里，且撤掉后不再出现（反证）'); }
  ok(XE.view(null) === null, '2 view(null) 仍为 null');
  const wxml = rd('miniprogram/pages/aistats/index.wxml');
  ok(/wx:for="\{\{eidRes\.alts\}\}"/.test(wxml), '2 统计页 wxml 渲染 alts');
  console.log(bad ? 'd3761 失败 ' + bad : 'd3761 全部通过');
  process.exit(bad ? 1 : 0);
})();
