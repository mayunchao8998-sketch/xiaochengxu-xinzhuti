// render_f087 复用 render_aipage 的帧； · 2026-10-17 P80～P90 AI 页实渲：真 wxml/wxss（e5b_expand 展开）＋ 真纯函数整形（aitoday／aimine）。
// 用法：node lab/render_aipage.js [输出目录]   输出 <帧>.html/.png；压测帧另按 320pt／430pt 宽各一张（1pt＝2rpx，实渲 1rpx＝1px）
const path = require('path'), fs = require('fs');
require('./_tmpclean.js');   // 问1090-03：临时目录退出／被信号杀都清
const { pageHtml } = require('./e5b_expand');
const AT = require('../miniprogram/pages/aiask/aitoday.js'), AM = require('../miniprogram/pages/aiask/aimine.js');

const SEG = { today: '今天先办', mine: '我的数', ask: '问 AI' };
const base = role => ({ seg: 'ask', segs: AT.segsOf(role).map(k => ({ k, t: SEG[k] })), sbH: 44, navH: 88, capR: 100, narrow: false, ready: true, on: true, msgs: [], chips: [], quicks: [], deck: [], deckN: 0,
  tv: { greet: { title: '', sub: '' }, entries: [], cards: [], empty: true }, mv: { cards: [], big: null }, mHide: false, mOpen: '', say: '', note: '', lite: false, live: false, incog: false, input: '', snaps: [], hello: '' });
const mine = [{ go: 'planapprove', label: '待批计划', n: 3, weight: 9, hint: '最早的一单等了 2 天', items: [{ party: '太原钢铁贸易有限公司' }] }, { go: 'saleinvoice', label: '待开票', n: 5, weight: 5, items: [] }, { go: 'fixcannot', label: '资料补不了', n: 1, weight: 3, items: [] }];
const qm = { cards: [{ key: 'stock', title: '库存', main: { v: '1,286.500', u: '吨' }, cells: [{ k: '螺纹钢', v: '812.300', u: '吨' }, { k: '盘螺', v: '474.200', u: '吨' }] }, { key: 'unbilled', title: '待开票', main: { v: '356,000.00', u: '元' }, cells: [{ k: '单数', v: '5', u: '' }] }, { key: 'credit', title: '额度', main: { v: '2,400,000.00', u: '元' }, cells: [{ k: '已用', v: '900,000.00', u: '元' }] }] };
const LONG = { name: '山西晋中某某建筑工程集团有限责任公司第三分公司北区项目部', ton: '12,345.678', yuan: '12,345,678.90', spec: 'HRB400E Φ25 12m 盘螺' };
function frames() {
  const f = {};
  const t = (role, lite, extra, mineArr) => Object.assign(base(role), { seg: 'today', lite, tv: AT.view(role, mineArr || mine, '王经理', 9, 0) }, extra || {});
  f['today'] = t('sales', false); f['today-lite'] = t('sales', true);
  const m = (role, lite, extra) => Object.assign(base(role), { seg: 'mine', lite, mOpen: 'stock', mv: AM.build(role, qm, mine, null), say: '先处理哪个规格', note: '螺纹钢低于你设的 800 吨' }, extra || {});
  f['mine'] = m('boss', false); f['mine-lite'] = m('boss', true); f['mine-hide'] = m('boss', false, { mHide: true });
  const a = (role, lite, extra) => Object.assign(base(role), { seg: 'ask', lite, hello: '王经理，今天想先看什么', chips: [{ key: 'a', label: '先处理哪个规格' }, { key: 'b', label: '这周谁的单最急' }, { key: 'c', label: '库存够不够下周' }, { key: 'd', label: '帮我提个计划' }], snaps: [{ k: 'settle', t: '结算单' }, { k: 'saleInvoice', t: '销项发票' }] }, extra || {});
  f['ask'] = a('sales', false); f['ask-lite'] = a('sales', true);
  // P83 真实渲染：问 AI 下半屏（回答卡、动作行、点踩抽屉）用页面真 wxml＋占位数据展开（e5b_expand 的 template 真展开，不是旧的假模板）；ai-orb 是画布组件，无头渲染里是空白
  const aiText = require('../miniprogram/pages/aiask/aiText.js');
  const zOf = bs => { let k = bs.findIndex(b => b && b.t === 'h'); if (k < 0) k = bs.length; return { c: bs.slice(0, Math.min(1, k)), p: bs.slice(1, k), s: bs.slice(k) }; };
  const ans = (q, text, g, extra) => { const pr = aiText.parse(text); return [{ id: 'm1', who: 'me', text: q }, Object.assign({ id: 'm2', who: 'ai', kind: 'answer', nl: true, text, blocks: pr.blocks, z: zOf(pr.blocks), options: [], cands: [], lim: '', long: false, tbl: [], files: [], pick: null, cfm: null, links: [], fups: [], rmd: [], used: '库存、待出库', usedL: ['库存', '待出库'], usedR: [], readAt: '09:41', origin: { text: '库存页', url: '/pages/inventory/index' }, grid: g.map(x => Object.assign({ src: [{ code: 'FAKE_0911', t: 12.5 }] }, x)), done: true, foot: false, usedOpen: false }, extra || {})]; };
  const G25 = [{ k: '在库', v: '86.400', u: '吨' }, { k: '待出', v: '28.000', u: '吨' }, { k: '可用', v: '58.400', u: '吨' }];
  const ask2 = (lite, msgs, extra) => Object.assign(base('sales'), { seg: 'ask', lite, msgs, actsId: 'm2', typeId: '', snaps: [{ k: 'settle', t: '结算单' }, { k: 'saleInvoice', t: '销项发票' }], badReasons: ['数不对', '不是我问的', '漏了东西', '太慢'] }, extra || {});
  const ANS1 = ans('三级螺纹 25 还剩几吨', '三级螺纹 25 现在这样：', G25);
  f['ask-answer'] = ask2(false, ANS1); f['ask-answer-lite'] = ask2(true, ANS1);
  f['ask-drawer'] = ask2(false, ANS1, { drawer: 'm2', drawerOn: { 0: true }, drawerPicked: true }); f['ask-drawer-lite'] = ask2(true, ANS1, { drawer: 'm2', drawerOn: { 0: true }, drawerPicked: true });
  const EMP = ans('FAKE_批次 0911 还剩几吨', '缺：FAKE_批次 0911 入库单据未导入', [{ k: '在库', v: '—', u: '吨' }, { k: '待出', v: '28.000', u: '吨' }, { k: '可用', v: '—', u: '吨' }], { imp: aiText.importOf([{ tool: 'getStock' }], 'purchase') });
  f['ask-empty'] = ask2(false, EMP, { actsId: 'm2' });
  f['wnote'] = ask2(false, ANS1, { wnote: { id: 'n1', name: '三级螺纹 25 · 12 米', tons: '58.400', belowTon: 100, at: '10-10 09:00' } });
  f['wnote-lite'] = ask2(true, ANS1, { wnote: { id: 'n1', name: '三级螺纹 25 · 12 米', tons: '12,345.678', belowTon: 100, at: '10-10 09:00' } });
  // P83-12／P83-13：点赞后、点踩后（已记下）、输入框三行
  const mark = (msgs, o) => msgs.map(m => (m.id === 'm2' ? Object.assign({}, m, o) : m));
  f['ask-longnum'] = ask2(false, ans('三级螺纹 25 还剩几吨', '三级螺纹 25 现在这样：', [{ k: '在库', v: '12,345.678', u: '吨', s: true }, { k: '待出', v: '12,345.678', u: '吨', s: true }, { k: '可用', v: '12,345.678', u: '吨', s: true }]));
  f['ask-liked'] = ask2(false, mark(ANS1, { good: true }));
  f['ask-noted'] = ask2(false, mark(ANS1, { bad: true, noted: true }));
  f['ask-3lines'] = ask2(false, ANS1, { input: '三级螺纹 25 这个月出了多少\n再按客户拆一下\n只看已开票的' });
  const FIX = ans('不对，是 32 的', aiText.fixText('三级螺纹 32 现在这样：', true), [{ k: '在库', v: '52.000', u: '吨' }, { k: '待出', v: '10.000', u: '吨' }, { k: '可用', v: '42.000', u: '吨' }]);
  f['ask-fix'] = ask2(false, FIX);
  // 压测：客户名 30 字、12,345,678.90 元、12,345.678 吨、规格串、待办数 999+
  const stressMine = [{ go: 'planapprove', label: '待批计划', n: 1200, weight: 9, hint: LONG.name + ' ' + LONG.spec, items: [{ party: LONG.name }] }, { go: 'saleinvoice', label: '待开票', n: 999, weight: 5, items: [] }];
  const sqm = { cards: [{ key: 'stock', title: '库存', main: { v: LONG.ton, u: '吨' }, cells: [{ k: LONG.spec, v: LONG.ton, u: '吨' }, { k: '客户', v: LONG.yuan, u: '元' }] }, { key: 'unbilled', title: '待开票', main: { v: LONG.yuan, u: '元' }, cells: [{ k: '单数', v: '999+', u: '' }] }] };
  f['stress-today'] = t('sales', false, null, stressMine);
  f['stress-mine'] = Object.assign(base('boss'), { seg: 'mine', mOpen: 'stock', mv: AM.build('boss', sqm, stressMine, null), say: LONG.name + ' ' + LONG.spec, note: LONG.name });
  f['stress-ask'] = a('sales', false, { hello: LONG.name + ' 的 ' + LONG.spec + ' 还剩 ' + LONG.ton + ' 吨' });
  return f;
}

// 问087 · 320pt 窄屏数字溢出：真 wxml/wxss（e5b_expand 展开）按 320pt（640 渲染像素，1pt＝2rpx，同仓内压测口径）与 430pt（860）各渲一次，
// 页内跑 numFit：数字／日期叶子元素 ① 不折行 ② 不出自己的父级（含祖父）盒 ③ 不出页宽。
// 用法：node lab/render_f087.js <输出目录> [帧过滤,逗号分隔]  → <输出目录>/<帧>-<320pt|430pt>.png ＋ check.json；也可 require('./render_f087.js').run({...}) 取结果
const { launch } = require('./cdp_lib');
const { prep } = require('./d2433_render_lib');
const NUMFIT = `(function(){
  var W=document.documentElement.clientWidth, bad=[];
  function nm(e){return String(e.className&&e.className.baseVal===undefined?e.className:e.tagName).slice(0,24);}
  function box(e){var r=e.getBoundingClientRect();return r;}
  [].slice.call(document.querySelectorAll('body *')).forEach(function(e){
    var cs=getComputedStyle(e); if(cs.display==='none'||cs.visibility==='hidden') return;
    if(e.children.length) return; var t=(e.textContent||'').trim(); if(!t) return;
    if(!/[0-9]/.test(t)) return;
    if(e.closest('[data-wx=scroll-view]')) return;
    var rg=document.createRange(); rg.selectNodeContents(e);
    var qs=[].slice.call(rg.getClientRects()).filter(function(q){return q.width>0&&q.height>0;}); if(!qs.length) return;
    var L=Math.min.apply(null,qs.map(function(q){return q.left;})), R=Math.max.apply(null,qs.map(function(q){return q.right;}));
    var tops={}; qs.forEach(function(q){tops[Math.round(q.top/4)]=1;});
    var wrap=Object.keys(tops).length>1 && !/[\\u4e00-\\u9fff]{6,}/.test(t) && t.length<=40;
    var out=[]; var a=e.parentElement;
    for(var k=0;k<3&&a&&a!==document.body;k++,a=a.parentElement){var ar=a.getBoundingClientRect(); if(ar.width===0) continue; if(R>ar.right+1||L<ar.left-1) out.push(nm(a)+':'+Math.round(ar.left)+'~'+Math.round(ar.right));}
    if(R>W+1||L<-1) out.push('页宽:'+Math.round(L)+'~'+Math.round(R));
    if(wrap||out.length) bad.push({t:t.slice(0,20),cls:nm(e),wrap:wrap,L:Math.round(L),R:Math.round(R),out:out});
  });
  return JSON.stringify(bad);})()`;
const fix = (html, w) => html.replace(/style="([^"]*)"/g, (m, t) => 'style="' + t.replace(/(-?[\d.]+)rpx/g, '$1px') + '"').replace(/max-width:340px/g, 'max-width:' + (w < 680 ? 680 : 340) + 'px');
// 帧名→带 lite 的变体
function allFrames() {
  const F = frames(); const o = {};
  for (const k of Object.keys(F)) { o[k] = F[k]; }
  return o;
}
async function run(opt) {
  opt = opt || {}; const F = allFrames(); const out = opt.out; const only = opt.only; const tmp = path.join(require('os').tmpdir(), 'f087_' + process.pid); fs.mkdirSync(tmp, { recursive: true });
  let b = await launch(); const res = {}; let used = 0;
  try {
    for (const k of Object.keys(F)) {
      if (only && !only.includes(k)) continue;
      for (const w of (opt.widths || [640, 860])) {
        const d = Object.assign({}, F[k], w < 680 ? { narrow: true } : {}, opt.extra || {});
        const strict = !/^(stress-)?ask($|-lite$|-(answer|drawer|empty|fix|liked|noted|3lines|longnum))/.test(k);
        const html = prep(fix(pageHtml('pages/aiask/index', d, strict, { tpl: true }), w), w);
        const f = path.join(tmp, k + '-' + w + '.html'); fs.writeFileSync(f, html);
        if (used >= 5) { await b.close(); b = await launch(); used = 0; } used++;
        const pg = await b.page(w, 1700); await pg.load(f, 700);
        const H = Math.max(900, Number(await pg.eval('document.documentElement.scrollHeight')));
        await pg.resize(w, H);
        res[k + '@' + w] = JSON.parse(await pg.eval(NUMFIT));
        if (out) { fs.mkdirSync(out, { recursive: true }); await pg.shot(path.join(out, k + '-' + (w === 640 ? '320pt' : '430pt') + '.png')); }
        await pg.close();
      }
    }
  } finally { await b.close(); fs.rmSync(tmp, { recursive: true, force: true }); }
  return res;
}
module.exports = { run, frames: allFrames };
if (require.main === module) {
  const out = path.resolve(process.argv[2] || '/tmp/f087_r'); const only = process.argv[3] ? process.argv[3].split(',') : null;
  run({ out, only }).then(r => { fs.mkdirSync(out, { recursive: true }); fs.writeFileSync(path.join(out, 'check.json'), JSON.stringify(r, null, 1)); let n = 0;
    for (const k of Object.keys(r)) { if (r[k].length) { n += r[k].length; console.log(k, JSON.stringify(r[k])); } }
    console.log('帧数', Object.keys(r).length, '违例', n); process.exit(0); }).catch(e => { console.error(e); process.exit(1); });
}
