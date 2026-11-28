// d882 · 2026-10-04 用户定（待用户统一定 10-04 第 3 条「电话号码不用卡那么死」）：电话不按手机 / 座机格式拦，只去看不见字符（零宽、控制字符）和首尾空格再存
//   p 提计划（业务经理、客户）：座机、短号、带横杠 / 中间空格的号照收；零宽、控制字符、首尾空格去掉再存；联系电话同一条归一
//   q 打码值（带 *）照旧拒（打码闸不松）
//   u 单位寄存（submitUnitIn）的司机电话走同一个归一函数，存的是归一后的串（原来存成空）
//   s 源码：写电话的入口都走 normPhoneStr；前端提计划页不再写死 11 位
//   变异（子进程改一刀）：M1 入口恢复 11 位闸 → p 红；M2 归一不去看不见字符 → p3 红；M3 单位寄存不走归一 → u1 红
'use strict';
const fs = require('fs'), cp = require('child_process'), path = require('path');
const MUT = process.env.D882_MUT ? JSON.parse(process.env.D882_MUT) : null;
if (MUT) {
  const orig = fs.readFileSync;
  fs.readFileSync = function (f, enc) {
    const s = orig.apply(fs, arguments);
    if (typeof f !== 'string' || !f.replace(/\\/g, '/').endsWith(MUT.file)) return s;
    const t = String(s);
    if (t.indexOf(MUT.from) < 0) { console.log('反证锚点没找到'); process.exit(3); }
    const u = t.split(MUT.from).join(MUT.to);
    return enc ? u : Buffer.from(u);
  };
}
const { S, call, seed, say, RID, U } = require('./h83_common');
const { ROOT } = require('./load');
let bad = 0, n = 0, N = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const SP = 'Φ14×9000';
function seedPlan() {
  seed('open');
  S.orders = [{ _id: 'IN1', mode: 'in', voided: false, code: 'RK-1', date: '2026-09-01', items: [{ spec: SP, weight: 200, pieces: 80, costPrice: 3000, settled: true }] }];
  S.prices = [{ _id: 'p1', date: '2026-09-01', spread: 0, items: [{ diameter: 14, category: '螺纹钢', mill: 3500, price: 3500 }] }];
  S.users.push(U('se', 'sales', { orgUnit: '贸易分公司' }));
  S.users.filter(u => u.role === 'guest').forEach(u => { u.orgUnit = '贸易分公司'; });   // 问1081-45：没写所属单位的客户现按本部账算（问1004-74），本演练核的是自营账提计划，客户归贸易分公司
}
const plan = (drv, ctc) => ({ action: 'submitPlan', reqId: RID('d882-' + (++N)), customerName: 'FAKE_客户甲', projectName: 'FAKE_项目', address: 'FAKE_地址', salesManager: 'FAKE_经理',
  contactor: 'FAKE_联系人', contactorPhone: ctc, planDate: '2026-10-05', payMode: 'pre', channel: 'external',
  trucks: [{ truckNo: 'FAKE_T' + N, driver: 'FAKE_司机', driverPhone: drv, driverIdNo: '000000199001010011', rows: [{ cat: '螺纹钢', spec: SP, pieces: 4, weight: 10.412, quotePrice: 3600 }] }] });
const lastPlan = () => (S.plans || []).slice(-1)[0] || {};
const drvOf = p => ((p.trucks || [])[0] || {}).driverPhone;

(async () => {
  let r;
  // p：各种写法照收，存归一后的串
  const CASES = [
    ['0351-1234567', '0351-1234567', '座机带横杠'],
    ['123', '123', '三位短号'],
    ['138 0000 0000', '138 0000 0000', '中间空格'],
    ['​1380000‍0001﻿', '13800000001', '夹零宽'],
    ['\u0007 13800000001\t　', '13800000001', '控制字符 + 首尾空格（含全角空格）'],
    ['１３８０００００００１', '13800000001', '全角数字（照 09-27 原规范转半角）'],
    ['０３５１－１２３', '0351－123', '全角座机短号（数字转半角、不拦）'],
    ['138000000001', '138000000001', '十二位']
  ];
  let i = 0;
  for (const [ph, want, tag] of CASES) {
    i++;
    seedPlan();
    r = await call(i % 2 ? 'o-s' : 'o-g', plan(ph, ' ​0351 7654321\u0000 '));
    const p = lastPlan();
    ok(r.ok && drvOf(p) === want, 'p' + i + ' ' + (i % 2 ? '业务经理' : '客户') + '提计划司机电话「' + tag + '」照收、存 ' + JSON.stringify(drvOf(p)) + '（' + say(r) + '）');
  }
  seedPlan();
  r = await call('o-s', plan('13800000001', ' ​0351 7654321\u0000 '));
  ok(r.ok && lastPlan().contactorPhone === '0351 7654321', 'p8 联系电话：去零宽 / 控制字符 / 首尾空格，存 ' + JSON.stringify(lastPlan().contactorPhone));
  // q：打码值照旧拒
  seedPlan();
  const n0 = (S.plans || []).length;
  r = await call('o-s', plan('138****0001', '0351'));
  ok(!r.ok && /填完整/.test(String(r.msg)) && (S.plans || []).length === n0, 'q1 带 * 的打码号照旧拒、不建单（' + say(r) + '）');
  // u：单位寄存
  seedPlan();
  r = await call('o-se', { action: 'submitUnitIn', reqId: RID('d882-u1'), unit: '贸易分公司', truck: 'FAKE_T', driver: 'FAKE_D', driverPhone: '​0351-123\u0007 ', rows: [{ spec: 'Φ50×6', pieces: 1, weight: 1 }] });
  const uj = (S.unit_stock_jobs || [])[0] || {};
  ok(r.ok && uj.driverPhone === '0351-123', 'u1 单位寄存司机电话短号照收、归一后存 ' + JSON.stringify(uj.driverPhone) + '（' + say(r) + '）');
  // s：源码
  const api = fs.readFileSync(path.join(ROOT, 'cloudfunctions/api/index.js'), 'utf8');
  ok(!/司机电话要 11 位数字/.test(api) && !/contactorPhone: String\(/.test(api) && (api.match(/normPhoneStr\(/g) || []).length >= 9, 's1 服务端：11 位闸已撤、联系电话 / 司机电话写入都走 normPhoneStr');
  const pj = fs.readFileSync(path.join(ROOT, 'miniprogram/pages/plan/index.js'), 'utf8'), pw = fs.readFileSync(path.join(ROOT, 'miniprogram/pages/plan/index.wxml'), 'utf8');
  ok(!/电话要 11 位/.test(pj) && !/maxlength="11"[^>]*driverPhone|driverPhone[^>]*maxlength="11"/.test(pw), 's2 提计划页：不再提示「电话要 11 位」、司机电话框不限 11 位');

  if (!MUT) {
    const F = 'cloudfunctions/api/index.js';
    const muts = [
      ['M1 入口恢复 11 位闸', { file: F, from: "    if (!isReadAction(action)) normDrvPhone(event, 0, action === 'reqVerifyOpen' ? 'body' : '');",
        to: "    if (!isReadAction(action) && /\"driverPhone\":\"(?!1\\d{10}\")[^\"*]+\"/.test(JSON.stringify(event))) return fail('司机电话要 11 位数字');\n    if (!isReadAction(action)) normDrvPhone(event, 0, action === 'reqVerifyOpen' ? 'body' : '');" }],
      ['M2 归一不去看不见字符', { file: F, from: "String(x).replace(PHONE_INVIS, '').trim()", to: "String(x).trim()" }],
      ['M3 单位寄存不走归一', { file: F, from: "  if (typeof v === 'string' || typeof v === 'number') return normPhoneStr(v);\n", to: '' }]
    ];
    for (const [name, m] of muts) {
      const c = cp.spawnSync(process.execPath, [__filename], { env: Object.assign({}, process.env, { D882_MUT: JSON.stringify(m) }), encoding: 'utf8' });
      const red = c.status !== 0 && c.status !== 3;
      ok(red, '变异 ' + name + ' → ' + (red ? '变红（' + ((c.stdout.match(/❌ [pqus]\d+(?= )/g) || []).join(' ')) + '）' : '没变红 status=' + c.status + ' ' + c.stdout.slice(-200)));
    }
  }
  console.log(bad ? '❌ d882 有 ' + bad + ' 处不对（' + (n - bad) + ' 过）' : '✅ d882 全部通过（' + n + ' 条）');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.log('💥', e && e.stack); process.exit(1); });
