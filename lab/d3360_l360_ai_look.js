// d3360 · 问088 L360 让 AI 看看：失败条带详情进问 AI 页，自动发出一条，用户气泡只显标题句，其后摆带入数格卡（标签在上、数字在下），详情不含密钥
// 正例＋反证（撤掉改动断言变红）。末行「共 N 项，通过 M，失败 K」
'use strict';
const path = require('path'), fs = require('fs'), Module = require('module');
const R = p => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
const store = {};
global.wx = { getStorageSync: k => store[k], setStorageSync: (k, v) => { store[k] = v; }, removeStorageSync: k => { delete store[k]; }, navigateTo: o => { store.__nav = o.url; } };
const CF = 'miniprogram/pages/aiask/x088_carry.js';
function loadSrc(file, src) {
  const P = path.join(__dirname, '..', file); const m = new Module(P, module); m.filename = P; m.paths = Module._nodeModulePaths(path.dirname(P));
  m.require = function (id) { if (id[0] === '.') { const q = path.resolve(path.dirname(P), id); if (require.cache[q]) return require.cache[q].exports; } return Module.prototype.require.call(this, id); };
  m._compile(src, P); return m.exports;
}
const fakePage = () => ({ data: {}, setData(o) { Object.assign(this.data, o); } });
const KEY = 'sk' + 'a'.repeat(40);
function suite(C) {
  const out = [], put = (c, m) => out.push([!!c, m]);
  for (const kind of ['import', 'export']) {
    const o = kind === 'import' ? { msg: '读取失败：缺少「日期」列 token=' + KEY, file: '发货表 0412.xlsx', rows: 126, missing: '日期' } : { msg: '导出读取失败', plan: 'JH-1012-05', step: '读取', error: 'Bearer abc.def.ghi' };
    C.goAsk(kind, o);
    const p = fakePage(); C.intake(p, { carry: '1' });
    const pre = p._pre, card = pre && pre.card, all = JSON.stringify(pre || {});
    put(pre && pre.req && /^(导入|导出)失败，帮我看看原因/.test(pre.req.question) && pre.q === (kind === 'import' ? '导入失败，帮我看看原因' : '导出失败，帮我看看原因'), kind + ' 进页自动发一条：请求带详情，用户气泡只显标题句');
    put(card && card.who === 'ai' && card.kind === 'carry' && card.scope === '带入：错误详情' && card.title === (kind === 'import' ? '导入报错详情' : '导出报错详情') && card.cells.length === 3, kind + ' 数格卡：带入：错误详情＋三格');
    put(card && card.cells.every(c => c.k && c.v !== undefined), kind + ' 每格标签＋数字分开（标签在上、数字在下）');
    put(!all.includes(KEY) && !/abc\.def\.ghi/.test(all) && !/token=\S/.test(all), kind + ' 请求与卡片都不含密钥串、Bearer、token');
    put(store.x088_carry === undefined, kind + ' 暂存取完即清');
  }
  store.x088_carry = { kind: 'import', text: '导入失败，帮我看看原因：token=' + KEY, cells: [{ k: '文件', v: KEY }, { k: '缺少列', v: 'Bearer zzz999' }] };
  const pt = fakePage(); C.intake(pt, { carry: '1' }); const at = JSON.stringify(pt._pre || {});
  put(pt._pre && !at.includes(KEY) && !/zzz999/.test(at) && !/token=\S/.test(at), '暂存被改成带密钥的内容：进页再抹一遍，请求与卡片仍不含');
  const ic = fakePage(); C.intake(ic, { carry: '1' });
  put(ic._pre === undefined, '没有暂存（外部拼的链接）：不发、不炸');
  C.goAsk('import', { msg: '甲' }); const p0 = fakePage(); C.intake(p0, {});
  put(p0._pre === undefined && store.x088_carry !== undefined, '没带 carry=1：不取、不发');
  return out;
}
(function () {
  const T = R(CF);
  suite(loadSrc(CF, T)).forEach(([c, m]) => ok(c, m));
  [['不自动发（不挂 _pre）', 'page._pre = {', 'page._unused = {'],
   ['不带数格卡', "kind: 'carry', scope: '带入：错误详情'", "kind: 'x', scope: ''"],
   ['卡片不抹密钥', "scrub(c.v).slice(0, 40)", "String(c.v).slice(0, 40)"],
   ['请求不抹密钥', "const head = scrub(d.text)", "const head = String(d.text)"],
   ['暂存不清', 'wx.removeStorageSync(KEY);', '']].forEach(([n, a, b]) => {
    if (T.indexOf(a) < 0) { ok(false, '反证 ' + n + '：找不到要撤的原文'); return; }
    let red = 0; try { red = suite(loadSrc(CF, T.split(a).join(b))).filter(x => !x[0]).length; } catch (e) { red = 1; }
    ok(red > 0, '反证 ' + n + '：撤掉后红 ' + red + ' 条');
  });
  // 接线：boot 发完 _pre 后摆卡；模板有卡片块、数格、.lite 无需额外（走实色字色）
  const ix = R('miniprogram/pages/aiask/index.js'), wx = R('miniprogram/pages/aiask/index.wxml'), ss = R('miniprogram/pages/aiask/index.wxss');
  ok(/const pc = this\._pre && this\._pre\.card;[^\n]*\n[^\n]*this\.run\(p\.req, p\.q\);[^\n]*\n\s*if \(pc && !this\._pre\) this\.push\(pc\);/.test(ix), '接线：_pre 发出后紧接着摆数格卡');
  ok(/class="x88ck">\{\{c\.k\}\}<\/text><text class="x88cv">\{\{c\.v\}\}/.test(wx) && /wx:elif="\{\{item\.kind !== 'carry'\}\}"/.test(wx), '模板：标签在上数字在下；carry 卡不再渲染空回答块');
  ok(/\.x88cg\{ display:flex; \}/.test(ss) && /\.x88cx\{ flex:1;/.test(ss), '样式：数格列对齐');
  // 真页面：vm 里装 aiask 页，进页带 carry=1，核对发出一条、用户气泡只显标题句、其后摆数格卡
  const H = require('./j08b_ask_harness');
  const page = async (patch) => {
    store.aiaskSessKeep = undefined;   // 问1128：页面会话保留（aiaskSessKeep）写进共用存储，不清则上一轮的卡片被带进下一轮，反证被旧卡片盖住
    store.x088_carry = undefined; require(path.join('..', CF)).goAsk('import', { msg: '读取失败', file: '发货表 0412.xlsx', rows: 126, missing: '日期' });
    const h = H.make('purchase', patch); h.p.onLoad({ carry: '1' }); for (let i = 0; i < 6; i++) await H.tick();
    return { sent: h.sent(), msgs: h.p.data.msgs || [] };
  };
  (async () => {
    let r = await page([]);
    ok(r.sent.length === 1 && /^导入失败，帮我看看原因/.test(r.sent[0].question) && /文件：发货表 0412\.xlsx/.test(r.sent[0].question), '真页面：进页自动发出一条，请求带三格详情');
    const me = r.msgs.filter(m => m.who === 'me'), cd = r.msgs.filter(m => m.kind === 'carry');
    ok(me.length === 1 && me[0].text === '导入失败，帮我看看原因' && cd.length === 1 && cd[0].cells.length === 3 && r.msgs.indexOf(cd[0]) > r.msgs.indexOf(me[0]), '真页面：用户气泡只显标题句，数格卡在其后');
    r = await page([["if (pc && !this._pre) this.push(pc);", ""]]);
    ok(!(r.msgs.some(m => m.kind === 'carry')), '反证 真页面撤掉摆卡：卡片没了（断言上一条会红）');
    console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K); process.exit(K ? 1 : 0);
  })();
  return;
  console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K); process.exit(K ? 1 : 0);
})();
