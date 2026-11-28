// -*- coding: utf-8 -*-
// d7392 问1047／问1048 渲染：导入页（发货明细预览）、ext/admin 出账半屏，375／320pt，并量页面是否横向溢出。用法：node lab/d7392_q1047_48_render.js <输出目录> <标签> [页]
'use strict';
const fs = require('fs'), path = require('path'), Module = require('module');
if (!process.argv[2]) { console.log('出图脚本（非断言演练）：须传 <输出目录> <标签>，无参数不出图，跳过（问1081-38 ③环境）'); process.exit(0); }
const out = path.resolve(process.argv[2]); const tagw = process.argv[3] || '图'; fs.mkdirSync(out, { recursive: true });
const srcPath = path.join(__dirname, 'e5b_expand.js');
const m = new Module(srcPath, module); m.filename = srcPath; m.paths = Module._nodeModulePaths(__dirname);
m._compile(fs.readFileSync(srcPath, 'utf8').replace(/\n(if \(require\.main[\s\S]*)$/, '\n') + '\nmodule.exports.pageHtml = pageHtml;', srcPath);
const { pageHtml } = m.exports;
const { scaleHtml } = require('./_scalepx.js');
const { prep, renderBatch } = require('./d2433_render_lib.js');
const rows = [
  { uid: 1, ticketNo: 'JL20261112001', truck: '晋A12345', w: '5.000', spec: 'Φ20×12米', pieces: 40, coil: false, priceDate: '2026-11-12' },
  { uid: 2, ticketNo: 'JL20261112002', truck: '晋A67890', w: '4.538', spec: 'Φ25×9米', pieces: 20, coil: false, priceDate: '' }
];
const cases = {
  '导入-发货表': ['pages/import/index', { step: 'preview', kind: 'shipment', fileName: '建龙发货表.xlsx', stat: { fresh: 2, pieces: 60, weight: '9.538', pcsOn: true, total: 2, allWeight: '9.538', dup: 0 }, warehouses: ['闻喜库'], whIndex: 0, owners: [{ name: '贸易分公司', label: '贸易分公司' }, { name: '集采分公司', label: '集采分公司' }], ownerIdx: 0, rows, att: { total: 0 }, missPriceDates: [], rxList: [] }],
  '导入-满状态': ['pages/import/index', { step: 'preview', kind: 'shipment', fileName: '建龙钢铁集团山西有限公司2026年11月第二批发货明细表（含补录）最终版.xlsx', stat: { fresh: 128, pieces: 6000, weight: '1,234.538', pcsOn: true, total: 130, allWeight: '1,250.538', dup: 2, ovrApproved: 1 }, warehouses: ['闻喜库'], whIndex: 0, owners: [{ name: '贸易分公司', label: '贸易分公司' }, { name: '山西建龙实业有限公司寄存', label: '山西建龙实业有限公司', ext: true }], ownerIdx: 1, rows: rows.map(r => Object.assign({}, r, { truck: '晋A12345挂晋B6789', w: '12,345.678', spec: 'HRB400E Φ20×12米 山西建龙实业有限公司特供规格' })), att: { total: 3, miss: 1, weight: 2, price: 3, groups: [{ key: 'a', label: '缺车号', text: '第 3、5、8、13、21、34、55、89、144、233 行' }] }, ck: { total: 130, pass: false, bad: 3, cells: [{ k: '缺车号（行）', v: 1 }, { k: '吨位对不上（行）', v: 2 }, { k: '单价异常（行）', v: 3 }] }, missPriceDates: ['2026-11-01', '2026-11-02'], missPriceText: '2026-11-01、2026-11-02', error: '文件里有 3 行无法识别，请检查「车号」「重量」列后重新上传，或联系库管处理', rxList: [] }],
  '出账半屏': ['pages/ext/admin/index', { gen: { name: '山西某某某某物资贸易有限责任公司第二分公司', month: '2026-11' }, stop: null, lite: false }]
};
const only = process.argv[4];
const jobs = [];
Object.keys(cases).filter(k => !only || k.indexOf(only) >= 0).forEach(k => [750, 640].forEach(w => {
  let h; try { h = pageHtml(cases[k][0], cases[k][1], true); } catch (e) { console.log(k, '展开失败', String(e).slice(0, 300)); return; }
  h = scaleHtml(h, 750);   // 问1048：先把 rpx 按 1:1 写成 px；窄屏缩放只交给 prep 里的 _rpxfit（问1049），这里不再缩，否则二次缩会被 fit 拒
  jobs.push({ tag: k, w, html: prep(h, w), png: path.join(out, '问1047-48-' + k + '-' + (w === 750 ? '375' : '320') + 'pt-' + tagw + '.png') });
}));
renderBatch(jobs, path.join(out, '_tmp')).then(got => { fs.rmSync(path.join(out, '_tmp'), { recursive: true, force: true }); got.forEach(g => console.log(g.tag, g.w, JSON.stringify(g.res).slice(0, 300))); console.log('出图 ' + got.length + ' 张'); });
