// -*- coding: utf-8 -*-
// d5770 · 问499 付款方式与应收前端渲染：提计划页付款方式区、审批详情「付款与应收」、审批卡付款字样、应收四页（记账／记一笔／对账／催收）
// 用法：node lab/d5770_q499_payterm_render.js [输出目录]   只读 miniprogram。末行「共 N 张」。断言含撤修反证：去掉字段后同一断言必须翻红。
'use strict';
const fs = require('fs'), path = require('path'), Module = require('module');
const out = path.resolve(process.argv[2] || '/Volumes/尿袋/渲染/问499-落地'); fs.mkdirSync(out, { recursive: true });
const srcPath = path.join(__dirname, 'e5b_expand.js');
const m = new Module(srcPath, module); m.filename = srcPath; m.paths = Module._nodeModulePaths(__dirname);
m._compile(fs.readFileSync(srcPath, 'utf8').replace(/\n(if \(require\.main[\s\S]*)$/, '\n') + '\nmodule.exports.pageHtml = pageHtml;', srcPath);
const { pageHtml } = m.exports;
// 应收页 wxml 用 <import src="../head.wxml"/>：渲染器只认同文件模板，这里读取时把 import 换成 head.wxml 原文
const rf = fs.readFileSync;
fs.readFileSync = function (p, ...a) {
  let s = rf.call(fs, p, ...a);
  if (typeof p === 'string' && /pages\/arbook\/[a-z]+\/index\.wxml$/.test(p) && typeof s === 'string') s = s.replace('<import src="../head.wxml" />', rf.call(fs, path.join(path.dirname(p), '..', 'head.wxml'), 'utf8'));
  return s;
};
const { prep, renderBatch } = require('./d2433_render_lib.js');
const AP = require('../miniprogram/pages/arbook/arlib.js');
let bad = 0; let LAST = ''; const chk = (ok, msg) => { if (!ok) { bad++; console.log('红：' + msg); if (process.env.DBG) console.log('   ' + LAST.slice(0, 700)); } };
const has = (h, t) => h.indexOf(t) >= 0;
const txt = h => h.replace(/<style[\s\S]*?<\/style>/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
const W = 860, jobs = [];
const add = (tag, html) => jobs.push({ tag: tag, w: W, html: prep(html, W), png: path.join(out, tag + '.png') });

// ---- 1 提计划页：付款方式区 ----
const planBase = { mode: 'single', carCount: 1, isStaff: true, ptShow: true, ptRO: false, payTerm: 'credit', ptText: AP.termsText({ days: 30, startBy: 'ship', rateUnit: 'day', rate: 0, overdueRate: 0.5 }) };   // 问529：免息例子，摘要必带逾期日息
const pEdit = LAST = txt(pageHtml('pages/plan/index', Object.assign({}, planBase, { channel: 'internal', payMode: 'credit' }), true));
// 问1297-04（11-23 用户「通过」）重钉：「结算」行并入「回款方式」一处；先款后货＝原预付、先货后款＝原赊销；不得再出「结算」「现金」，且回款方式只出现一处
chk(has(pEdit, '回款方式') && has(pEdit, '先款后货') && has(pEdit, '先货后款') && !has(pEdit, '结算') && !has(pEdit, '现金') && has(pEdit, '付款条件') && has(pEdit, '免息，逾期日息 0.5‰') && pEdit.split('回款方式').length === 2, '集采先货后款：回款方式一处两选（先款后货／先货后款），不再有「结算」「现金」，付款条件应出现');
const pOther = txt(pageHtml('pages/plan/index', Object.assign({}, planBase, { ptShow: false }), true));
chk(!has(pOther, '付款条件') && !has(pOther, '赊销') && !has(pOther, '结算') && !has(pOther, '回款方式'), '非集采且对外：不应出现回款方式／付款条件（撤修反证：ptShow 关则消失）');
const pCash = LAST = txt(pageHtml('pages/plan/index', Object.assign({}, planBase, { channel: 'internal', payMode: 'prepay', payTerm: 'cash' }), true));
chk(has(pCash, '回款方式') && has(pCash, '先款后货') && !has(pCash, '结算') && !has(pCash, '现金') && !has(pCash, '付款条件'), '先款后货：不出付款条件，不出「结算」「现金」');
const pRO = LAST = txt(pageHtml('pages/plan/index', Object.assign({}, planBase, { ptRO: true }), true));
chk(has(pRO, '回款方式') && has(pRO, '先货后款') && !has(pRO, '先款后货') && has(pRO, '付款条件') && has(pRO, '日息 0.5‰') && !has(pRO, '日息 0.5‰ ›') && !has(pRO, '现金'), '档案已有条件：回款方式与付款条件只读展示（只出档案那一项，无选项），不让改');
const pSJ = LAST = txt(pageHtml('pages/plan/index', { mode: 'single', carCount: 1, isStaff: true, ptShow: false, ptRO: false, channel: 'internal', sjOnly: true, payMode: 'prepay', payTerm: '' }, true));
chk(has(pSJ, '回款方式') && has(pSJ, '先款后货') && !has(pSJ, '先货后款') && !has(pSJ, '付款条件') && !has(pSJ, '结算'), '山晋国贸对内保供：只写「先款后货」不出选项（问1297-04；撤修反证见下 sjOnly 关）');
const pSJoff = LAST = txt(pageHtml('pages/plan/index', { mode: 'single', carCount: 1, isStaff: true, ptShow: false, ptRO: false, channel: 'internal', sjOnly: false, payMode: 'prepay', payTerm: '' }, true));
chk(has(pSJoff, '先货后款'), '撤修反证：sjOnly 关则出两选（证明上一条断言有牙）');
add('提计划页-集采赊销', pageHtml('pages/plan/index', Object.assign({}, planBase, { channel: 'internal', payMode: 'credit' }), true));
add('提计划页-现金', pageHtml('pages/plan/index', Object.assign({}, planBase, { channel: 'internal', payMode: 'prepay', payTerm: 'cash' }), true));
// 付款方式开放单位读 orgunits 配置（问499 E1）：集采、本部出，山晋国贸自营不出；撤修反证：关掉配置即不出
const OU = require('../miniprogram/utils/orgunits.js'), rdf = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
chk(AP.isPayTermUnit('集采分公司') && AP.isPayTermUnit('物资贸易总部') && !AP.isPayTermUnit('山晋国贸') && !AP.isPayTermUnit('贸易分公司') && !AP.isPayTermUnit(''), '付款方式单位：集采、本部开，自营不开');
chk(!/集采分公司|物资贸易总部/.test(rdf('miniprogram/utils/arpay.js').replace(/\/\/[^\n]*/g, '')), 'arpay.js 代码里不再手写单位名（读 orgunits）');
{ const keep = OU.UNIT_RULES['物资贸易总部'].payTerm; OU.UNIT_RULES['物资贸易总部'].payTerm = false; const off = AP.isPayTermUnit('物资贸易总部'); OU.UNIT_RULES['物资贸易总部'].payTerm = keep;
  chk(off === false && AP.isPayTermUnit('物资贸易总部') === true, '撤修反证：本部关掉 payTerm 配置，付款方式立刻不出'); }
// 文案（问1297-04 重钉）：付款条件／付款方式（payTerm 摘要）位置不得叫「先款后货」；「先款后货／先货后款」只许出现在回款方式杠杆（plan 与 pg-plan 各一处）；arpay.js 只许 planPayText 回落那一行带这两个词
['miniprogram/pages/planapprove/logic.js', 'miniprogram/pages/detail/index.js'].forEach(f => {
  const t = rdf(f).replace(/\/\/[^\n]*|<!--[\s\S]*?-->/g, '');
  chk(!/(payTerm|setPT|arPay)[^\n]*先款后货/.test(t), f + '：付款方式选项/字样不得叫「先款后货」');
});
['miniprogram/pages/plan/index.wxml', 'miniprogram/pages/add-tool/pg-plan/index.wxml'].forEach(f => {
  const t = rdf(f).replace(/<!--[\s\S]*?-->/g, '');
  chk(!/结算/.test(t) && (t.match(/回款方式/g) || []).length === 1 && !/(openPT|setPT)[^\n]*先款后货/.test(t), f + '：「结算」行已并入，回款方式只一处且付款条件行不叫先款后货');
});
{ const lines = rdf('miniprogram/utils/arpay.js').replace(/\/\/[^\n]*/g, '').split('\n').filter(l => /先款后货/.test(l));
  chk(lines.length === 1 && /function planPayText/.test(lines[0]), 'arpay.js：「先款后货」只许在 planPayText 回落一行（无 payTerm 的老计划按 payMode 显示）'); }
chk(AP.payTermText('cash') === '预付' && AP.payTermText('credit') === '赊销' && AP.payTermText('') === '', '付款方式文案：预付／赊销（问597 由现金改）');
chk(has(txt(pageHtml('components/pg-approve/index', { seg: 'todo', list: [{ _id: '1', credit: false, arTxt: '预付' }] }, true)), '预付'), '审批卡：预付字样（问597 由现金改）');
chk(OU.unitRule('集采分公司', 'pending') === '', '集采 pending 为空（看板不出待集采定标签）');

// ---- 2 审批详情：付款与应收 ----
const arPay = { text: '赊销', credit: true, src: '档案', terms: '30 天，出库日起算，日息 0.5‰', locked: false, bal: AP.wan(71508000), over: AP.wan(12000000), interest: AP.yuan(486297) };
const dBase = { ready: true, noMoney: false, plan: { arPay: arPay } };
const dHtml = pageHtml('pages/detail/index', dBase, true), dT = LAST = txt(dHtml);
chk(has(dT, '付款与应收') && has(dT, '71.508') && has(dT, '12.000') && has(dT, '日息 0.5‰') && has(dT, '赊销'), '详情：付款与应收应带出万元三位与条件');
chk(!has(txt(pageHtml('pages/detail/index', { ready: true, noMoney: false, plan: {} }, true)), '付款与应收'), '详情：无 arPay 不出块（撤修反证）');
chk(has(txt(pageHtml('pages/detail/index', { ready: true, noMoney: true, plan: { arPay: arPay } }, true)), '付款与应收'), '详情：钱块不再看 noMoney（问1184-03：按单位去钱已删），带钱照出');
add('审批详情-付款与应收', dHtml);

// ---- 3 应收四页 ----
const L = pageHtml('pages/arbook/ledger/index', { unit: '集采分公司', tab: 'ledger', canExport: true, canPay: true, ready: true, err: '',
  s: { bal: '71.508', over: '12.000', ship: '38.200', pay: '24.600', owing: 3, tot: '240.000', totPay: '168.492' },
  rows: [{ key: 'a', name: '太原宏远钢构', tag: 'red', days: 42, n: 3, ship: AP.yuan(18200000), pay: AP.yuan(9000000), bal: AP.yuan(36508000), tot: AP.wan(120000000), totPay: AP.wan(83492000) },
         { key: 'b', name: '晋中恒信建材', tag: 'amber', days: 12, n: 1, ship: AP.yuan(12000000), pay: AP.yuan(12000000), bal: AP.yuan(20000000) }] }, true, { tpl: true, tplSh: true });
const lT = LAST = txt(L);
chk(has(lT, '累计应收（万元）') && has(lT, '累计回款（万元）') && has(lT, '120.000') && has(lT, '83.492'), '记账页：单客户累计应收、累计回款（万元 3 位）');
chk(has(lT, '应收账款') && has(lT, '71.508') && has(lT, '记一笔回款') && has(lT, '导出') && has(lT, '太原宏远钢构') && has(lT, '余额（元）'), '记账页：总数、客户行、底栏、导出');
chk(!has(txt(pageHtml('pages/arbook/ledger/index', { unit: '集采分公司', tab: 'ledger', canExport: false, canPay: false, ready: true, err: '', s: {}, rows: [] }, true, { tpl: true, tplSh: true })), '记一笔回款'), '记账页：无权限不出记一笔回款（撤修反证）');
add('应收-记账', L);

const P = pageHtml('pages/arbook/pay/index', { unit: '集采分公司', rows: [], names: ['太原宏远钢构'], ci: 0, amt: '120,000.00', date: '2026-11-03', ways: AP.WAYS, way: '转账', voucher: '', busy: false, err: '', ready: true, anyOn: true,
  items: [{ id: 'a1', t: 'CK-1031　12,000.00', late: true, on: true }, { id: 'a2', t: 'CK-1102　8,500.00', late: false, on: false }] }, true);
const pT = txt(P);
chk(has(pT, '记一笔回款') && has(pT, '金额（元）') && has(pT, '先到期的先冲') && has(pT, 'CK-1031') && has(pT, 'CK-1102') && has(pT, '回单') && has(pT, '转账') && has(pT, '承兑'), '记一笔页：字段齐');
add('应收-记一笔回款', P);

// ---- 付款条件半屏（问528）：真浏览器量版式；每条断言配撤修反证（改坏版式后同一判据必须翻红）----
const TERMS_BASE = { dayList: [15, 30, 60], startList: AP.STARTS, unitList: AP.RATE_UNITS, rateList: AP.RATES.day, days: '30', dayCustom: false, startBy: 'ship', unit: 'day', rate: '0.5', rateCustom: false, free: false, over: '', err: '' };
const TERMS_ST = { '默认': {}, '自填展开': { days: '45', dayCustom: true, rate: '0.8', rateCustom: true, over: '1.2' }, '免息打开': { free: true } };
const termsHtml = st => prep(pageHtml('pages/arbook/terms/index', Object.assign({}, TERMS_BASE, TERMS_ST[st]), true), 750);
const T = pageHtml('pages/arbook/terms/index', TERMS_BASE, true), tT = LAST = txt(T);
chk(has(tT, '付款条件') && has(tT, '账期（天）') && has(tT, '免息') && has(tT, '出库日') && has(tT, '逾期日息（‰）') && has(tT, '确定'), '付款条件页：字段齐');
{ const w = rdf('miniprogram/pages/arbook/terms/index.wxml'), c = rdf('miniprogram/pages/arbook/terms/index.wxss');
  chk(!/class="fr"/.test(w) && !/border-(bottom|top)|<hr/.test(w + c), '付款条件半屏：不画分组横线');
  chk(/\.tchip\{[^}]*height:64rpx/.test(c) && /\.tchip::before\{[^}]*top:-12rpx[^}]*bottom:-12rpx/.test(c) && /\.tchip\{[^}]*margin-right:16rpx/.test(c), '付款条件半屏：胶囊高 64、热区外扩补足 88、横向间距 16');
  chk(/\.tsh \.ti\{[^}]*margin-top:48rpx/.test(c) && /\.tsh \.tk\{[^}]*margin-bottom:16rpx/.test(c), '付款条件半屏：项间 48、标签到选项 16');
  chk(/\.tbd\{[^}]*overflow-y:auto/.test(c) && /\.tft\{[^}]*env\(safe-area-inset-bottom\)/.test(c), '付款条件半屏：内部滚动、确定固定底部让出安全区'); }
const MEAS = '(' + function () {
  const px = v => parseFloat(v) || 0, R = e => e.getBoundingClientRect(), $a = s => Array.prototype.slice.call(document.querySelectorAll(s));
  const items = $a('.ti').map(ti => {
    const lab = ti.querySelector('.tk,.tk2'), chips = $a('.tchip').filter(c => ti.contains(c)), tr = ti.querySelector('.trow'), sw = ti.querySelector('.tsw');
    let lines = 0; if (lab) { const rg = document.createRange(); rg.selectNodeContents(lab); lines = Array.prototype.slice.call(rg.getClientRects()).map(r => Math.round(r.top)).filter((v, i, a) => a.indexOf(v) === i).length; }
    return { label: lab ? lab.textContent.trim() : '', lines: lines, top: R(ti).top, bottom: R(ti).bottom, labBottom: lab ? R(lab).bottom : 0, w: R(ti).width, hasSwitch: !!sw,
      chips: chips.map(c => { const r = R(c), b = getComputedStyle(c, '::before'); return { t: c.textContent.trim(), top: Math.round(r.top), left: r.left, right: r.right, h: r.height, w: r.width, hit: r.height - px(b.top) - px(b.bottom), on: /\bon\b/.test(c.className) }; }),
      row: tr ? { top: R(tr).top, w: R(tr).width, h: R(tr).height, unit: (tr.querySelector('.tu') || {}).textContent || '', inRect: R(tr.querySelector('input,[data-wx=input]') || tr).width > 0 } : null };
  });
  const body = document.querySelector('.tbd'), ft = document.querySelector('.tft'), btn = document.querySelector('.sbtn');
  return JSON.stringify({ items: items, scroll: getComputedStyle(body).overflowY, canScroll: body.scrollHeight > body.clientHeight + 1, ftBottom: R(ft).bottom, btnH: R(btn).height, btnTop: R(btn).top, vh: innerHeight, ftPad: getComputedStyle(ft).paddingBottom,
    lines: $a('*').filter(e => (px(getComputedStyle(e).borderBottomWidth) > 0 || px(getComputedStyle(e).borderTopWidth) > 0)).length });
}.toString() + ')()';
// 判据：返回红字清单（空＝全过）。expect: {free, custom}
const termsVerdict = (m, ex) => {
  const bad = [], it = m.items, near = (a, b) => Math.abs(a - b) < 1.01, by = k => it.filter(x => x.label.indexOf(k) === 0)[0];
  it.forEach((x, i) => {
    if (x.chips.length > 4) bad.push('每行选项≤4：' + x.label + ' 有 ' + x.chips.length);
    if (x.chips.length && x.chips.some(c => c.top !== x.chips[0].top)) bad.push('选项换行：' + x.label);
    if (x.chips.length && x.chips.some(c => !near(c.h, 64))) bad.push('胶囊高≠64：' + x.label);
    if (x.chips.length && x.chips.some(c => c.hit < 88 || c.w < 88)) bad.push('热区<88：' + x.label);
    if (x.chips.length && x.chips.some((c, j) => j && !near(c.left - x.chips[j - 1].right, 16))) bad.push('胶囊横向间距≠16：' + x.label);
    if (x.chips.length && !near(x.chips[x.chips.length - 1].right - x.chips[0].left, x.w)) bad.push('选项未占满整行：' + x.label);
    if (x.label && x.lines !== 1) bad.push('标签折行：' + x.label);
    if (x.chips.length && !near(x.chips[0].top - x.labBottom, 16)) bad.push('标签到选项≠16：' + x.label);
    if (x.row && !x.chips.length && !near(x.row.top - x.labBottom, 16)) bad.push('标签到输入框≠16：' + x.label);
    if (x.row && !(near(x.row.w, x.w))) bad.push('自填框未独占整行：' + x.label);
    if (x.row && /^$/.test(x.row.unit.trim())) bad.push('自填框无单位：' + x.label);
    if (i && !near(x.top - it[i - 1].bottom, 48)) bad.push('项间距≠48：' + x.label);
  });
  const fr = by('免息');
  if (!fr || !fr.hasSwitch) bad.push('免息不是开关');
  if (it.some(x => x.chips.some(c => c.t === '免息'))) bad.push('免息混进了选项');
  const rateRow = it.filter(x => /^(日息|年化)/.test(x.label))[0], overRow = it.filter(x => /^逾期/.test(x.label))[0];
  const unitRow = it.filter(x => x.label === '利率单位')[0];
  if (!unitRow) bad.push('缺利率单位（免息开或关都应显示）');
  if (!overRow) bad.push('缺逾期日息（免息开或关都应显示）');
  if (ex.free && rateRow) bad.push('免息打开后仍显示日息或年化行');
  if (!ex.free && !rateRow) bad.push('免息关闭时缺日息或年化行');
  if (overRow && overRow.label !== '逾期日息（‰）') bad.push('逾期日息标签文字不对：' + overRow.label);
  if (ex.custom && !(it.filter(x => x.row).length >= 3)) bad.push('自填展开后缺独占一行的输入框（账期、利率、逾期共 3 个）');
  if (!ex.custom && it.filter(x => x.row).length !== 1) bad.push('未点自填却出现输入框数量不对');
  if (m.scroll !== 'auto' && m.scroll !== 'scroll') bad.push('内容区不可滚动');
  if (m.lines) bad.push('出现横线');
  if (m.btnH < 88) bad.push('确定热区<88');
  return bad;
};
const realRender = async () => {
  const { launch } = require('./cdp_lib'); const b = await launch(); const shots = [];
  try {
    const run = async (html, h, png) => { const f = path.join(out, '_terms.html'); fs.writeFileSync(f, html); const pg = await b.page(750, h); await pg.load(f); await pg.resize(750, h); const m = JSON.parse(await pg.eval(MEAS)); if (png) await pg.shot(png); await pg.close(); fs.rmSync(f, { force: true }); return m; };
    for (const st of Object.keys(TERMS_ST)) {
      const ex = { free: !!TERMS_ST[st].free, custom: !!TERMS_ST[st].dayCustom }, html = termsHtml(st);
      let png = path.join(out, '收尾', '付款条件半屏-' + st + '.png'); fs.mkdirSync(path.dirname(png), { recursive: true });
      const keepOld = st !== '免息打开' && fs.existsSync(png), pngOut = keepOld ? null : png;   // 问528 追改：只覆盖免息打开一张，其余原图不动
      const m = await run(html, 1800, pngOut), v = termsVerdict(m, ex); chk(v.length === 0, '付款条件半屏【' + st + '】：' + v.join('；'));
      shots.push(png);
      if (st === '自填展开') {
        // 放不下：矮屏 → 内容区内部滚动，确定仍在屏内且让出底部
        const ms = await run(html, 640); chk(ms.canScroll && ms.ftBottom <= ms.vh + 0.5 && ms.btnTop >= 0, '付款条件半屏：矮屏内部滚动且确定留在屏内');
        // 撤修反证：每条判据对应一种改坏，同一判据必须翻红
        const ex2 = html.indexOf('</style>');
        const css = c => html.slice(0, ex2) + c + html.slice(ex2);
        const mut = [
          ['每行选项≤4', html.replace('>自填</div>', '>自填</div><div class="tchip">五</div>'), /每行选项≤4/],
          ['选项不换行', css('.tch{flex-wrap:wrap!important}.tchip{flex:none!important;width:260px!important}'), /选项换行/],
          ['胶囊高64', css('.tchip{height:88px!important;line-height:88px!important}'), /胶囊高≠64/],
          ['热区88', css('.tchip::before{top:0!important;bottom:0!important}'), /热区<88/],
          ['横向间距16', css('.tchip{margin-right:8px!important}'), /横向间距≠16/],
          ['占满整行', css('.tch{width:60%!important}'), /未占满整行/],
          ['标签不折行', css('.tsh .tk{width:60px!important;white-space:normal!important}'), /标签折行/],
          ['标签到选项16', css('.tsh .tk{margin-bottom:8px!important}'), /标签到选项≠16/],
          ['项间48', css('.tsh .ti{margin-top:24px!important}'), /项间距≠48/],
          ['自填框独占一行', css('.trow{width:40%!important}'), /自填框未独占整行/],
          ['自填框带单位', html.replace(/<span[^>]*class="tu"[^>]*>[^<]*<\/span>/g, '').replace(/<div[^>]*class="tu"[^>]*>[^<]*<\/div>/g, ''), /无单位/],
          ['免息是开关', html.replace('>自填</div>', '>自填</div><div class="tchip">免息</div>'), /免息混进了选项/],
          ['不画横线', css('.ti{border-bottom:1px solid #ccc!important}'), /出现横线/],
        ];
        for (const [name, h2, re] of mut) { const mm = await run(h2, 1800); const vv = termsVerdict(mm, ex); chk(vv.some(x => re.test(x)), '撤修反证失败：改坏「' + name + '」后判据没翻红（' + vv.join('；') + '）'); }
        // 状态反证：默认态按「免息打开」或「自填」判，必须红
        const md = await run(termsHtml('默认'), 1800);
        const mf = await run(termsHtml('免息打开'), 1800), drop = k => Object.assign({}, mf, { items: mf.items.filter(x => x.label.indexOf(k) !== 0) });
        chk(termsVerdict(md, { free: true, custom: false }).some(x => /免息打开后仍显示日息或年化行/.test(x)), '撤修反证失败：默认态按免息判，日息行没翻红');
        chk(termsVerdict(mf, { free: false, custom: false }).some(x => /免息关闭时缺日息/.test(x)), '撤修反证失败：免息态按关闭判，缺日息行没翻红');
        chk(termsVerdict(drop('利率单位'), { free: true, custom: false }).some(x => /缺利率单位/.test(x)), '撤修反证失败：免息态去掉利率单位行没翻红');
        chk(termsVerdict(drop('逾期'), { free: true, custom: false }).some(x => /缺逾期日息/.test(x)), '撤修反证失败：免息态去掉逾期日息行没翻红');
        chk(termsVerdict(md, { free: false, custom: true }).some(x => /缺独占一行的输入框/.test(x)), '撤修反证失败：默认态按自填展开判没翻红');
      }
    }
  } finally { await b.close(); }
  return shots;
};
const st = { openingFen: 0, shipFen: 3000000, payFen: 1000000, closingFen: 2000000, lines: [{ date: '2026-10-05', kind: 'ship', outCode: 'CK-1', spec: 'HRB400 Φ25', weight: 6.2, amountFen: 3000000 }, { date: '2026-10-20', kind: 'pay', way: '转账', amountFen: 1000000 }] };
const tb = AP.stmtRows(st);
chk(tb.length === 4 && tb[tb.length - 1].bal === '20,000.00', '对账明细：期初、两行、合计，余额滚动正确');
const cfOK = AP.confirmView({ at: '2026-11-02', contact: '王会计', way: '微信', closingFen: 2000000, byName: '李经理', changedSince: false });
const cfChg = AP.confirmView({ at: '2026-11-02', contact: '王会计', way: '微信', closingFen: 1900000, byName: '李经理', changedSince: true });
const cfNo = AP.confirmView(null);
chk(cfNo.state === '未确认' && cfOK.state === '已确认' && cfChg.state === '确认后有变动' && cfOK.who === '王会计' && cfOK.way === '微信' && cfOK.at === '11-02', '客户确认状态：未确认／已确认／确认后有变动（撤修反证：changedSince 翻转即换状态）');
const stBase = { tab: 'statement', unit: '集采分公司', ready: true, err: '', month: '2026-10', names: ['太原宏远钢构'], ci: 0, canConfirm: true, ways: ['电话', '微信', '盖章回执', '当面'], way: '电话', contact: '', note: '',
  st: { open: '0.00', ship: AP.yuan(3000000), pay: AP.yuan(1000000), close: AP.yuan(2000000) }, tb: tb };
const S = pageHtml('pages/arbook/statement/index', Object.assign({}, stBase, { cf: cfOK }), true, { tpl: true, tplSh: true });
const sT = txt(S);
chk(has(sT, '客户确认') && has(sT, '已确认') && has(sT, '王会计') && has(sT, '11-02') && !has(sT, '确认后有变动'), '对账页：已确认显示状态、确认人、日期');
const S2 = LAST = txt(pageHtml('pages/arbook/statement/index', Object.assign({}, stBase, { cf: cfChg }), true, { tpl: true, tplSh: true }));
chk(has(S2, '确认后有变动'), '对账页：确认后金额又变了，标「确认后有变动」');
const S3 = txt(pageHtml('pages/arbook/statement/index', Object.assign({}, stBase, { cf: cfNo, canConfirm: false }), true, { tpl: true, tplSh: true }));
chk(has(S3, '未确认') && !has(S3, '客户确认对账单') && S3.split('客户确认').length === 2, '对账页：没有记账权限不出「客户确认」按钮（撤修反证）');
const SS = pageHtml('pages/arbook/statement/index', Object.assign({}, stBase, { cf: cfNo, sheet: true, contact: '王会计' }), true, { tpl: true, tplSh: true });
chk(has(txt(SS), '客户方确认人') && has(txt(SS), '盖章回执') && has(txt(SS), '备注'), '客户确认半屏：确认人、方式、备注');
add('应收-对账-客户确认半屏', SS);
add('应收-对账-确认后有变动', pageHtml('pages/arbook/statement/index', Object.assign({}, stBase, { cf: cfChg }), true, { tpl: true, tplSh: true }));
chk(has(sT, '期初（元）') && has(sT, '本期回款（元）') && has(sT, '导出对账单') && has(sT, '30,000.00') && has(sT, 'CK-1'), '对账页：四格、明细、导出');
add('应收-对账', S);

const C = pageHtml('pages/arbook/collect/index', { tab: 'collect', unit: '集采分公司', ready: true, err: '', canExport: true,
  bk: [{ k: '未到期（万元）', v: '40.000', c: '' }, { k: '1～30 天（万元）', v: '8.000', c: 'amb' }, { k: '31～60 天（万元）', v: '3.000', c: 'red' }, { k: '60 天以上（万元）', v: '1.000', c: 'red' }],
  rows: [{ key: 'a', name: '太原宏远钢构', tag: 'red', days: 42, over: AP.yuan(1200000), last: '10-28', next: '11-05', due: '09-16', lastTxt: '上次跟进 10-28　电话　客户说月底前付' }], sheet: false, names: ['太原宏远钢构'], keys: ['a'], ci: 0, ways: AP.FOLLOW_WAYS, way: '电话' }, true, { tpl: true, tplSh: true });
const cT = txt(C);
chk(has(cT, '记一次催收') && has(cT, '逾期金额（元）') && has(cT, '60 天以上（万元）') && has(cT, '导出催收表') && has(cT, '上次跟进 10-28') && has(cT, '客户说月底前付') && has(cT, '最早到期') && has(cT, '09-16'), '催收页：账龄四格、逾期客户（最早到期、上次跟进备注）、底栏');
add('应收-催收', C);

// ---- 4 审批卡 ----
const aHtml = LAST = txt(pageHtml('components/pg-approve/index', { seg: 'todo', list: [{ _id: '1', credit: true, arTxt: '赊销' }] }, true));
chk(has(aHtml, '赊销'), '审批卡：赊销字样');
chk(!has(txt(pageHtml('components/pg-approve/index', { seg: 'todo', list: [{ _id: '1', credit: true }] }, true)), '赊销'), '审批卡：无 arPay 回到先货后款（撤修反证）');

// ---- 逻辑单测 ----
chk(AP.checkTerms({ days: 30, startBy: 'ship', rateUnit: 'day', rate: 11 }) !== '' && AP.checkTerms({ days: 30, startBy: 'ship', rateUnit: 'day', rate: 0.5 }) === '', '利率上限校验（撤修反证：超限必须红）');
chk(AP.wan(71508000) === '71.508' && AP.yuan(48629700) === '486,297.00' && AP.fenOf('1,000.5') === 100050 && AP.fenOf('1.234') === 0, '金额转换');
chk(AP.termsText({ days: 30, startBy: 'ship', rateUnit: 'day', rate: 0.5 }) === '30 天，出库日起算，日息 0.5‰' && AP.termsText({ days: 7, startBy: 'month', rateUnit: 'year', rate: 0 }) === '7 天，月结起算，免息' && AP.termsText({ days: 30, startBy: 'ship', rateUnit: 'day', rate: 0, overdueRate: 0.5 }) === '30 天，出库日起算，免息，逾期日息 0.5‰' && AP.termsText({ days: 30, startBy: 'ship', rateUnit: 'year', rate: 0, overdueRate: 7.3 }) === '30 天，出库日起算，免息，逾期年化 7.3%', '付款条件文案（免息带逾期利率）');

renderBatch(jobs, path.join(out, '_tmp')).then(async got => {
  const termShots = await realRender();
  fs.rmSync(path.join(out, '_tmp'), { recursive: true, force: true });
  got.forEach(g => { console.log(g.tag, 'scrollW=' + g.res.scrollW, '横溢出' + g.res.overN, '数字断行' + g.res.num.wrapN, '重叠' + g.res.num.overlapN, '出框' + g.res.num.clipN, '挤字' + g.res.num.squeezeN, '非8倍数' + g.res.spN); });
  console.log(bad ? '红 ' + bad + ' 项' : '断言全绿');
  console.log('共 ' + (got.length + termShots.length) + ' 张');
  process.exit(bad ? 1 : 0);
}).catch(e => { console.error(e); process.exit(1); });
