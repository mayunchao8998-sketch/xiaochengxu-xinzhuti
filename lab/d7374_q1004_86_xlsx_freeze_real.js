// -*- coding: utf-8 -*-
// d7374 · 问1004-86 xlsx 冻结窗格真读：lab 里 jszip 是空桩，withFreeze 加载失败就「原样交付」，窗格从没被真验过。
//   做法：载真 jszip（d7373_zip_real），走真导出（batchpnl 批次涨跌 Excel，冻结 4 行），把交付的 xlsx 用真 jszip 解开读 xl/worksheets/sheet1.xml。
//   断言：Z0 真 jszip 载到（载不到即红，不许跳过）；A1 sheet1.xml 有 <pane …state="frozen">；A2 ySplit 为正整数且 topLeftCell＝A(ySplit+1)；A3 <pane> 落在 <sheetView> 内、<selection pane="bottomLeft"> 紧随；
//        A4 窗格以上的行里有表头文字（冻的是表头不是数据）；A5 注入后 xlsx 仍可被 xlsx-js-style 读回且含自营哨兵（没把文件写坏）；A6 其余 zip 项（workbook.xml、styles.xml）仍在。
//   反证（D7374_MUT，只在 lab 内改读入的源码文本，不落盘）：M1＝injectFreeze 不写窗格；M2＝withFreeze 把冻结行数读成 0（不进改写）；M3＝state="frozen" 改 "split"；M4＝topLeftCell 少一行（A(rows)）。
//   没验到：只验 batchpnl 这一条出口的 sheet1.xml；其余走 decorate 的出口（:159／:185／:348／:2892／:2927 ）同一 withFreeze，未逐条读；Excel／WPS 真机显示冻结与否没验。
'use strict';
const MUT = Number(process.env.D7374_MUT || 0);
const EXI = 'cloudfunctions/export/index.js';
const C0 = require('./d7373_zip_real');
const JSZip = C0.realJSZip();
const C = require('./d7351_q1004_39_common');
C.installMut({
  1: [[EXI, 'function injectFreeze(xml, rows) {', 'function injectFreeze(xml, rows) { return xml;']],
  2: [[EXI, "return Number((wb.Sheets[n] || {})['!freezeRows'] || 0);", 'return 0;']],
  3: [[EXI, 'activePane="bottomLeft" state="frozen"', 'activePane="bottomLeft" state="split"']],
  4: [[EXI, "topLeftCell=\"A' + (rows + 1) + '\"", "topLeftCell=\"A' + rows + '\""]]
}, MUT);
const { L, as, seed, seen, ok, finish, files, XLSX, bjToday } = C;
const api = L.load('cloudfunctions/api/index.js'), ex = L.load('cloudfunctions/export/index.js', { drop: [L.FORMAL_OFF].filter(Boolean) });
(async () => {
  console.log('\n【d7374】问1004-86 xlsx 冻结窗格真读' + (MUT ? '（反证 M' + MUT + '）' : ''));
  ok(!!JSZip, 'Z0 真 jszip 载到（lab/node_modules、cloudfunctions/export/node_modules、JSZIP_DIR 都没有则红）');
  if (!JSZip) return finish('d7374');
  seed();
  as('o-yx'); const vr = await api.main({ action: 'qBatchPnl', _fv: 2, start: '2026-01-01', end: bjToday(), all: true });
  ok(!!(vr && vr.ok && vr.data && vr.data.voucher), 'A0 取到批次凭证（否则等于没验）');
  as('o-yx'); const r = await ex.main({ type: 'batchpnl', voucher: vr && vr.data && vr.data.voucher });
  ok(!!(r && r.ok), 'A0b 导出成功（' + String((r && r.msg) || '').slice(0, 24) + '）');
  const k = r && r.fileID ? String(r.fileID).replace('cloud://lab/', '') : '';
  const buf = k && files[k];
  ok(!!buf, 'A0c 取到交付的 xlsx 字节');
  if (!buf) return finish('d7374');
  const zip = await JSZip.loadAsync(buf);
  const f = zip.file('xl/worksheets/sheet1.xml');
  ok(!!f, 'A0d zip 里有 sheet1.xml');
  const xml = f ? await f.async('string') : '';
  const pane = (xml.match(/<pane\b[^>]*\/>/) || [''])[0];
  ok(/state="frozen"/.test(pane), 'A1 sheet1.xml 有冻结窗格 <pane … state="frozen">（读到：' + (pane || '无') + '）');
  const ys = Number((pane.match(/ySplit="(\d+)"/) || [])[1] || 0), tl = (pane.match(/topLeftCell="([A-Z]+\d+)"/) || [])[1] || '';
  ok(ys >= 1 && Number.isInteger(ys), 'A2a ySplit 为正整数（' + ys + '）');
  ok(tl === 'A' + (ys + 1), 'A2b topLeftCell＝A(ySplit+1)（读到 ' + tl + '，应为 A' + (ys + 1) + '）');
  ok(/<sheetView\b[^>]*>\s*<pane\b[^>]*\/>\s*<selection pane="bottomLeft"\/>\s*<\/sheetView>/.test(xml) || /<sheetView\b[^>]*>\s*<pane\b[^>]*\/>\s*<selection pane="bottomLeft"\/>/.test(xml), 'A3 <pane> 在 <sheetView> 内且 <selection pane="bottomLeft"> 紧随');
  const wb = XLSX.read(buf, { type: 'buffer' }), ws = wb.Sheets[wb.SheetNames[0]];
  const rows = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' });
  const top = rows.slice(0, ys).map(x => x.join('|')).join('\n');
  ok(ys >= 1 && /规格|批次|入库|日期|吨/.test(top), 'A4 窗格以上（前 ' + ys + ' 行）含表头文字（读到：' + top.slice(0, 40).replace(/\n/g, '／') + '）');
  ok(seen(JSON.stringify(rows)).indexOf('自营') >= 0, 'A5 注入后 xlsx 仍可读回且含自营哨兵（没写坏）');
  ok(!!zip.file('xl/workbook.xml') && !!zip.file('xl/styles.xml'), 'A6 workbook.xml、styles.xml 仍在');
  finish('d7374');
})();
