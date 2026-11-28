// -*- coding: utf-8 -*-
// d5701 · 问499 看板丙甲渲染：七张 430pt（公司领导三卡、运维、杨晓锋、集采领导单卡、本部领导单卡、集采员工甲、贸易员工甲）
// 用法：node lab/d5701_q499_render.js [输出目录]   只读 miniprogram，不改业务文件。末行「共 N 张」
'use strict';
const fs = require('fs'), path = require('path'), Module = require('module');
const out = path.resolve(process.argv[2] || '/Volumes/尿袋/渲染/问499-落地'); fs.mkdirSync(out, { recursive: true });
const srcPath = path.join(__dirname, 'e5b_expand.js');
const m = new Module(srcPath, module); m.filename = srcPath; m.paths = Module._nodeModulePaths(__dirname);
m._compile(fs.readFileSync(srcPath, 'utf8').replace(/\n(if \(require\.main[\s\S]*)$/, '\n') + '\nmodule.exports.pageHtml = pageHtml;', srcPath);
const { pageHtml } = m.exports;
const { prep, renderBatch } = require('./d2433_render_lib.js');
const kpiOf = (g, r, s, o, a, t, d) => ({ gross: g, rateC: r, sale: s, outW: o, avgStock: a, turns: t, turnDays: d, noAvg: '' });
const K = { self: kpiOf('18.640', '4.37', '426.380', '1,386.500', '2,310.250', '0.600', '50.0'), jc: kpiOf('9.206', '3.92', '234.870', '752.000', '1,180.000', '0.637', '47.0'), bb: kpiOf('3.108', '5.10', '60.940', '194.000', '420.500', '0.461', '65.0') };
const tops = { self: { k: 'self', n: '自营', tons: '2,310.250' }, jc: { k: '集采分公司', n: '集采', tons: '1,180.000' }, bb: { k: '物资贸易总部', n: '本部', tons: '420.500' } };
const base = { kpiReady: true, error: '', noMoney: false, b4: { lite: false }, total: '2,310.250', isStaffV: false };
const tri = (on, nm, tag, kp, others) => Object.assign({}, base, { canReport: true, cardMode: 'tri', cardOn: { n: nm, tag: tag }, cardName: nm, cardTag: tag, bookTops: others, kpi: kp });
const S = [
  ['1-公司领导-丙三卡', tri('self', '自营', '', K.self, [tops.bb, tops.jc])],
  ['2-运维-丙三卡', tri('self', '自营', '', K.self, [tops.bb, tops.jc])],
  ['3-杨晓锋-丙三卡', tri('self', '自营', '', K.self, [tops.bb, tops.jc])],
  ['4-集采领导-丙单卡', Object.assign({}, base, { canReport: true, cardMode: 'one', cardOn: null, cardName: '集采', cardTag: '', bookTops: [], kpi: K.jc })],
  ['5-本部领导-丙单卡', Object.assign({}, base, { canReport: true, cardMode: 'one', cardOn: null, cardName: '本部', cardTag: '', bookTops: [], kpi: K.bb })],
  ['6-集采员工-甲', Object.assign({}, base, { canReport: false, isStaffV: true, cardMode: 'flat', cardName: '集采', cardTag: '', bookTops: [], kpi: K.jc })],
  ['7-贸易员工-甲', Object.assign({}, base, { canReport: false, isStaffV: true, cardMode: 'flat', cardName: '贸易', cardTag: '', bookTops: [], kpi: K.self })]];
const jobs = S.map(([t, d]) => { const w = 860; return { tag: t, w: w, html: prep(pageHtml('pages/stock/index', d, false), w), png: path.join(out, t + '-430pt.png') }; });
if (jobs.some(j => j.html.indexOf('待集采定') >= 0)) { console.log('红：看板渲染里不应再有「待集采定」标签（问499）'); process.exit(1); }
renderBatch(jobs, path.join(out, '_tmp')).then(got => {
  fs.rmSync(path.join(out, '_tmp'), { recursive: true, force: true });
  got.forEach(g => console.log(g.tag, 'scrollW=' + g.res.scrollW, '横溢出' + g.res.overN, '数字断行' + g.res.num.wrapN, '重叠' + g.res.num.overlapN, '出框' + g.res.num.clipN, '挤字' + g.res.num.squeezeN, '非8倍数' + g.res.spN));
  got.forEach(g => { if (g.res.overN || g.res.spN) console.log('  明细', g.tag, JSON.stringify({ over: g.res.over, sp: g.res.sp })); });   // 问499 复查2：把越界元素与非 8 倍数项列出来，便于逐张定位
  console.log('共 ' + got.length + ' 张');
  process.exit(0);
}).catch(e => { console.error(e); process.exit(1); });
