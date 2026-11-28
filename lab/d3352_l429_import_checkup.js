// d3352 · 问088 L429 导入前体检：缺规格或缺吨位的行带原表行号列出来；同一磅单重复的行列出来；没有的项写「—」
// 阈值（审核裁定）：缺规格或吨位 1 行就标；磅单号重复 1 行就标。发货表没有单位列，单位混用写「—」。
// 反证：MUT=<k>
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const L = require('./lib_d313x');
const CKF = 'cloudfunctions/settle/checkup.js', VF = 'miniprogram/pages/import/shipck.js';
const MUTS = {
  no_miss: [CKF, "if (why.length) { miss.push(", "if (false) { miss.push("],
  row_off: [CKF, "const row = i + 1,", "const row = i,"],
  no_dup: [CKF, "if (seen[key]) dup.push(", "if (false) dup.push("],
  dup_loose: [CKF, "const key = ticket + '|' + spec + '|' + weight.toFixed(3) + '|' + String(r[SH.truck] || '').trim();", "const key = ticket;"],
  min2: [CKF, "const MISS_MIN = 1, DUP_MIN = 1;", "const MISS_MIN = 2, DUP_MIN = 2;"],
  fake_odd: [VF, "{ k: '异常值（行）', v: '—' }", "{ k: '异常值（行）', v: '1' }"],
  no_wire: ['cloudfunctions/settle/index.js', "        checkup: checkup,\n", ""],
  no_drop: ['miniprogram/pages/import/index.js', " && !(this._ckDrop && this._ckDrop[r.srcRow])", ""],
  no_src: ['cloudfunctions/settle/index.js', "srcRow: ri + 1,", ""]
};
L.mutate(MUTS);
const { ok, src } = L;
const CK = require('../cloudfunctions/settle/checkup.js'), V = require('../miniprogram/pages/import/shipck.js');
require('./d2050_common');
const S = require('../cloudfunctions/settle/index.js');
const SH = { contract: 1, category: 2, grade: 3, date: 4, time: 5, spec: 8, truck: 9, handler: 10, pieces: 12, ticket: 13, weight: 14, recvAddr: 15 };
const mk = (t, spec, w, truck) => { const r = new Array(16).fill(''); r[SH.ticket] = t; r[SH.spec] = spec; r[SH.weight] = w; r[SH.truck] = truck || '晋A1'; r[SH.category] = '螺纹钢'; r[SH.date] = '2026-10-12'; r[SH.pieces] = 10; return r; };
const raw = [['表头'], mk('JH01', 'Φ25×9米', 20.1), mk('JH02', 'Φ25×9米', 20.2), mk('JH03', '', 20.3), mk('JH04', 'Φ25×9米', ''), mk('JH02', 'Φ25×9米', 20.2), mk('JH01', 'Φ20×9米', 5), ['合计', ...new Array(15).fill('')]];
const ctx = { SH: S.SH || SH, shipSpec: S.shipSpec, num: S.num };
(async () => {
  console.log('\n【d3352】问088 L429 导入体检' + (process.env.MUT ? '（撤修：' + process.env.MUT + '）' : ''));
  const r = CK.scan(raw, { SH: SH, shipSpec: S.shipSpec, num: S.num });
  ok(r.total === 6 && r.miss.length === 2 && r.miss[0].row === 4 && r.miss[1].row === 5, '缺规格、缺吨位的行带原表行号（表头占第 1 行，所以是第 4、5 行）');
  ok(/规格/.test(r.miss[0].why) && /吨位/.test(r.miss[1].why), '原因写缺哪项');
  ok(r.dup.length === 1 && r.dup[0].row === 6 && r.dup[0].of === 3, '同一磅单号、规格、吨位、车都相同的行判重复，写与第几行相同');
  ok(!r.dup.some(x => x.row === 7), '同一张单不同规格是合法的多行明细，不判重复');
  const v = V.view(r);
  ok(v.cells[0].v === '1' && v.cells[1].v === '2' && v.cells[2].v === '—' && v.cells[3].v === '—' && v.bad === 3, '数格：重复 1、缺字段 2、异常值与单位混用写「—」，剔除 3 行');
  ok(v.rows.length === 3 && v.rows[0].row === 4 && v.dropRows.join() === '6', '明细按行号排；剔除只动重复行（缺字段行本来就不进导入）');
  const clean = V.view(CK.scan([['表头'], mk('A1', 'Φ25×9米', 20)], { SH: SH, shipSpec: S.shipSpec, num: S.num }));
  ok(clean.pass && clean.bad === 0 && clean.cells[0].v === '0', '体检通过：全 0');
  const pr = S.parseShipment(raw);
  ok(pr.length === 4 && pr[0].srcRow === 2 && pr[pr.length - 1].srcRow === 7, '解析出的行带原表行号');
  ok(/checkup: checkup,/.test(src('cloudfunctions/settle/index.js')) && /_ckDrop\[r\.srcRow\]/.test(src('miniprogram/pages/import/index.js')), '接线：shipParse 回 checkup；导入时剔掉体检点出的重复行');
  ok(/导入前体检/.test(src('miniprogram/pages/import/index.wxml')) && /体检通过/.test(src('miniprogram/pages/import/index.wxml')) && /剔除 \{\{ck\.bad\}\} 行后导入/.test(src('miniprogram/pages/import/index.wxml')), '页面：体检卡、体检通过、剔除 N 行后导入');
  L.done(__filename, MUTS);
})();
