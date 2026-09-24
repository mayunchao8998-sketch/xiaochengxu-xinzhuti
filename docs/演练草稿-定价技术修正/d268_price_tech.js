// d268 · 定价技术修正（定价技术修正-施工单-20260924，审核 09-24 定稿；设计草稿，给代码抄进 lab/）
// 12 条技术修正（Y03 Y04 Y09 Y11 Y17 Y20 Y23 Y25 Y27 Y29 Y32 Y33；Y24 挪 E7 迁移批，不在这里）。
// 能直接调函数的实跑（r2、salebill.calc、fifoRemain / stockRemain、ai core、fundbatch、export 台账）；只能看写法的读代码。
// 先红后绿。TODO（代码定名后改）：export 镜像文件名 price.js / holiday.js、settle 回填的补金额标记 amountFilled、超计划取计划吨的变量名
const path = require('path'), fs = require('fs');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const XLSX = require('xlsx');
const { load, S, as } = require('./load');
const SDK = require('wx-server-sdk');
const ROOT = path.join(__dirname, '..');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const rd = f => { try { return fs.readFileSync(path.join(ROOT, f), 'utf8'); } catch (e) { return ''; } };
const has = f => fs.existsSync(path.join(ROOT, f));
const noComment = t => t.split('\n').filter(l => !/^\s*(\/\/|\*|<!--)/.test(l)).map(l => l.replace(/\s\/\/.*$/, '')).join('\n');

(async () => {
  console.log('\n【d268】定价技术修正');
  // 小程序端 utils 里有的会 require user.js（顶层就用 wx.cloud.database），借 mpload 那套完整的 wx 桩
  require('./mpload');
  const PR = require('../miniprogram/utils/price.js');

  console.log('\n① Y03 舍入同源（正本 price.r2）');
  ok(PR.r2 && PR.r2(30.005 * 2855) === 85664.28, '正本：30.005 × 2855 = 85,664.28（不是 85,664.27）');
  for (const f of ['cloudfunctions/api/price.js', 'cloudfunctions/dailyExportMail/price.js', 'cloudfunctions/export/price.js', 'cloudfunctions/ai/price.js']) {
    let r2 = null; try { r2 = require(path.join(ROOT, f)).r2; } catch (e) {}
    ok(typeof r2 === 'function' && r2(30.005 * 2855) === 85664.28, f + '：有同一个 r2（镜像）');
  }
  const moneyToFixed = f => (noComment(rd(f)).match(/(saleAmount|costAmount|amount|Amt|profit|gross)[^\n;]{0,60}toFixed\(2\)/g) || []);
  for (const [f, name] of [['cloudfunctions/api/index.js', 'api 落库'], ['cloudfunctions/export/index.js', '导出表'], ['cloudfunctions/dailyExportMail/brief.js', '日报'], ['miniprogram/utils/kpi.js', '看板利润']]) {
    const hit = moneyToFixed(f);
    const useR2 = /\br2\(/.test(noComment(rd(f)));   // 防空过：不光不用 toFixed，还得真用正本 r2（Math.round 那种简单写法照样少 1 分）
    ok(hit.length === 0 && useR2, name + '：金额舍入用正本 r2、不再用 toFixed(2)（toFixed 剩 ' + hit.length + ' 处' + (hit[0] ? '，如「' + hit[0].slice(0, 50) + '」' : '') + (useR2 ? '' : '；没用 r2') + '）');
  }

  console.log('\n② Y04 合计：逐行到分再相加（正本 = 服务端）');
  {
    const SB = require('../miniprogram/utils/salebill.js');
    // 三行各「正好半分」：逐行 r2 再加 = 85,664.28 × 3 = 256,992.84；先加后舍得 256,992.83
    const rows = [0, 1, 2].map(() => ({ wText: '30.005', pText: '2855' }));
    const r = SB.calc(rows);
    const amt = Number(String(r.saleAmt).replace(/,/g, ''));
    ok(amt === 256992.84, '确认框合计 = 每行 r2 再相加 = 256,992.84（现在 ' + r.saleAmt + '）');
    ok(/r2\(/.test(rd('miniprogram/pages/add/index.js').split('\n').slice(715, 830).join('\n')), '入库页录出库合计同一算法（add:724～736、800、819 用 r2 逐行）');
  }

  console.log('\n③ Y09 已结算成本金额不为 0');
  {
    const seg = rd('cloudfunctions/settle/index.js').split('\n').slice(620, 670).join('\n');
    ok(/amountFilled/.test(seg) && /r2\(|\* *(price|unit|cp)/i.test(seg), '回填：缺含税金额按 r2(吨 × 单价) 补，并记 amountFilled（settle:632～656）');
  }

  console.log('\n④ Y17 导出表取价认节假日（同一个 priceOf）');
  {
    ok(has('cloudfunctions/export/price.js') && has('cloudfunctions/export/holiday.js'), 'export 有镜像 price.js、holiday.js');
    const ex = rd('cloudfunctions/export/index.js');
    ok(!/^function priceOf\(/m.test(ex) && /require\('\.\/price\.js'\)/.test(ex), 'export 不再自带 priceOf（:97），改引镜像');
    ok(has('cloudfunctions/export/price.js') && rd('cloudfunctions/export/price.js') === rd('miniprogram/utils/price.js'), 'export/price.js 和小程序正本逐字一致');
  }

  console.log('\n⑤ Y23 附件「录入人」读实际字段');
  {
    const p = noComment(rd('cloudfunctions/dailyExportMail/prices.js'));
    ok(/byName/.test(p), '日报附件指导价表「录入人」读 byName（api:4143 实际存的字段；现在读 operator / by，永远为空）');
  }

  console.log('\n⑥ Y20 负吨订正笔各处一致（正本 fifoRemain / stockRemain）');
  {
    const S12 = 'Φ12×9000';
    const P0 = [{ diameter: 12, category: '螺纹钢', date: '2026-09-10', mill: 3600, spread: 103 }];
    const O = [{ _id: 'i', code: 'RK', mode: 'in', date: '2026-09-10', items: [{ spec: S12, weight: 30, settled: true, costPrice: 3400 }] },
      { _id: 'o', code: 'XS', mode: 'out', date: '2026-09-15', items: [{ spec: S12, weight: 10, saleAmount: 36000 }] },
      { _id: 'c', code: 'XS', mode: 'out', date: '2026-09-16', correctsCode: 'XS', items: [{ spec: S12, weight: -2 }] }];   // 出库订正笔：少出 2 吨
    const f = (PR.fifoRemain(O, P0)[S12] || {}).weight;
    ok(Math.abs(f - 22) < 0.001, '正本：入 30、出 10、出库订正 −2 → 在库 22（现在 ' + f + '）');
    let core = null; try { core = require(path.join(ROOT, 'cloudfunctions/ai/core.js')); } catch (e) {}
    const aiW = core && core.stockBySpec ? ((core.stockBySpec(O, P0, '2026-09-24')[S12] || {}).bal) : undefined;
    ok(Math.abs(Number(aiW) - 22) < 0.001, 'AI 保本价那套（core.stockBySpec）：在库也是 22（现在 ' + aiW + '）');
    for (const [f2, from, to, name] of [['miniprogram/pages/profit/index.js', 120, 132, '出库定价页 :126'], ['miniprogram/pages/inventory/index.js', 204, 214, '库存页 :209'],
      ['miniprogram/pages/add/index.js', 300, 310, '入库页 :305'], ['cloudfunctions/dailyExportMail/brief.js', 22, 32, '日报 :27']]) {
      const seg = noComment(rd(f2).split('\n').slice(from, to).join('\n'));
      ok(!/(weight|w)\s*(>|<=)\s*0\b/.test(seg), name + '：不再把负数行滤掉（剩：' + ((seg.match(/[^\n]*(weight|w)\s*(>|<=)\s*0\b[^\n]*/) || [''])[0].trim().slice(0, 60) || '无') + '）');
    }
    // 收发存：出库扣批次的循环遇到负数出库（订正笔）直接 break（need <= 0），等于没扣回去——要有负数那一支（把量加回原批次）
    const sfc = noComment(rd('cloudfunctions/export/index.js').split('\n').slice(320, 400).join('\n'));
    ok(/(x\.w|need)\s*<\s*0/.test(sfc), '收发存 :343～345：出库订正笔（负数）有专门那一支、把量加回，不在「need <= 0 就 break」里被跳过（现在按 20 吨算，应 22）');
  }

  console.log('\n⑦ Y25 超计划跟计划吨比');
  {
    // 09-24 晚改：按注释锚点「② 超计划」找，不按行号（行号一挪就对不上，时红时绿）
    const _api = rd('cloudfunctions/api/index.js'); const _i = _api.indexOf('② 超计划');
    const seg = _i >= 0 ? _api.slice(_i, _i + 400) : '';
    const m = seg.match(/const planW = ([^;]+);/);
    ok(!!m && !/order\.totalWeight/.test(m[1]), '超计划的 planW 取计划上的吨，不取单据当前总吨（现在：' + (m ? m[1].trim().slice(0, 60) : '没找到') + '）');
  }

  console.log('\n⑧ Y27 库存台账按统一规格分组、均价到分');
  {
    const ex = load('cloudfunctions/export/index.js');
    const up = []; const _up = SDK.uploadFile; SDK.uploadFile = async o => { up.push(o); return _up(o); };
    Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
    S.users = [{ _id: 'bt', _openid: 'o-bt', name: '公司领导', role: 'boss', orgUnit: '公司领导', status: 'active', phoneVerified: true }];
    S.orders = [{ _id: 'a', code: 'RK-A', mode: 'in', voided: false, date: '2026-09-10', items: [{ spec: 'Φ12×9000', weight: 10, settled: true, costPrice: 3401.23 }] },
      { _id: 'b', code: 'RK-B', mode: 'in', voided: false, date: '2026-09-11', items: [{ spec: 'φ12x9000', weight: 10, settled: true, costPrice: 3401.23 }] }];
    S.prices = []; S.oplogs = [];
    as('o-bt'); const r = await ex.main({ type: 'ledger', start: '2026-09-01', end: '2026-09-24' });
    let aoa = [];
    try { const o = up[up.length - 1]; const wb = XLSX.read(o.fileContent, { type: 'buffer' }); aoa = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1 }); } catch (e) {}
    const rows = aoa.filter(x => (x || []).some(c => /12/.test(String(c)) && /9/.test(String(c)) && /[ΦφФ]/.test(String(c))));
    ok(r && r.ok && rows.length === 1, '同一规格两种写法（Φ12×9000、φ12x9000）台账合成一行（现在 ' + rows.length + ' 行）');
    ok(rows.length >= 1 && rows.some(x => x.some(c => String(c) === '3401.23' || c === 3401.23)), '均价到分：3401.23（不取整成 3401）');
    SDK.uploadFile = _up;
  }

  console.log('\n⑨ Y32 均价同源（正本 kpi.avgAsOf）');
  for (const [f, name] of [['miniprogram/pages/report/index.js', '经营报告'], ['cloudfunctions/dailyExportMail/brief.js', '日报'], ['cloudfunctions/ai/core.js', 'AI 经营问答']]) {
    const t = noComment(rd(f));
    ok(/require\([^)]*kpi(\.js)?['"]\)/.test(t) && /avgAsOf/.test(t) && !/const avgAsOf = \(|function avgAsOf\(/.test(t), name + '：引 kpi.avgAsOf，不再自己写一份');
  }

  console.log('\n⑩ Y33 审批页取价失败报错，不当成空');
  {
    const seg = noComment(rd('miniprogram/pages/planapprove/index.js').split('\n').slice(165, 185).join('\n'));
    ok(!/fetchPricesFor\(\)\.catch\(\(\) => null\)/.test(seg) && !/qOrders[^\n]*\.catch\(\(\) => \[\]\)/.test(seg), '审批页：取价、取单据失败不再吞成空（planapprove:171～175）');
  }

  console.log('\n⑪ Y11 0.45 只在正本里');
  {
    const walk = (d, o) => { fs.readdirSync(d).forEach(n => { const p = path.join(d, n); if (fs.statSync(p).isDirectory()) { if (n !== 'node_modules' && n !== 'miniprogram_npm') walk(p, o); } else if (/\.js$/.test(n)) o.push(p); }); return o; };
    const hits = walk(path.join(ROOT, 'miniprogram'), []).filter(f => !/utils\/price\.js$/.test(f)).filter(f => /(^|[^\d.])0\.45(?!\d)/.test(noComment(fs.readFileSync(f, 'utf8')))).map(f => path.relative(ROOT, f));
    ok(hits.length === 0, '除 utils/price.js 外不再写 0.45（剩：' + (hits.join('、') || '无') + '）');
  }

  console.log('\n⑫ Y29 预付分批冲抵、额度流水和「已用」同口径（正本 fundUsed）');
  {
    const FB = require('../miniprogram/utils/fundbatch.js');
    const P0 = [{ diameter: 12, category: '螺纹钢', date: '2026-09-01', mill: 3600, spread: 103 }];
    const O = [{ _id: 'a', mode: 'in', date: '2026-09-02', items: [{ spec: 'Φ12×9000', weight: 10, settled: true, costAmount: 100000 }] },
      { _id: 'b', mode: 'in', date: '2026-09-05', items: [{ spec: 'Φ12×9000', weight: 6, settled: true, costAmount: 60000 }] },
      { _id: 'c', mode: 'in', date: '2026-09-08', items: [{ spec: 'Φ12×9000', weight: -1 }] }];   // 负数订正单（未结算，按当日指导价 3497 暂估 → −3497）
    // 审核 09-24 定：已结算的负数订正行按「负吨 × 结算单价」记负金额，fundUsed、在库货值、分批冲抵一律计入——下面第二组造已结算的
    const B = [{ id: 'f1', date: '2026-09-01', amount: 1000000 }];
    const used = PR.fundUsed(O, P0);
    const alloc = FB.allocFundBatches(B, O, P0);
    const allocUsed = (Array.isArray(alloc) ? alloc : (alloc.list || alloc.batches || [])).reduce((s, x) => s + Number(x.used || 0), 0);
    const led = FB.fundLedger(B, O, P0);
    const ledUse = ((led && led.events) || []).filter(e => e.type === 'use' || e.type === 'fix').reduce((s, e) => s - Number(e.amount || 0), 0);
    const want = 100000 + 60000 - 3497;
    ok(Math.abs(used - want) < 0.01, '正本 fundUsed = 156,503（10 万 + 6 万 − 3,497）（现在 ' + used + '）');
    ok(Math.abs(allocUsed - want) < 0.01, '分批冲抵合计 = 156,503（现在 ' + allocUsed + '，跳过负数就是 160,000）');
    ok(Math.abs(ledUse - want) < 0.01, '额度流水合计 = 156,503（现在 ' + ledUse + '）');
    // ② 已结算的负数订正单：负吨 × 结算单价
    const lc = PR.lineCost({ spec: 'Φ12×9000', weight: -1, settled: true, costPrice: 10000 }, '2026-09-08', P0);
    ok(lc && Number(lc.amount) === -10000 && lc.priced === true, '已结算负数行 lineCost：金额 −10,000（负吨 × 结算单价），不夹成 0（现在 ' + (lc && lc.amount) + '）');
    // Codex 第八轮：三种录法（单价恒正、保留负金额、符号冲突进待核）
    const L = x => { try { return PR.lineCost(Object.assign({ spec: 'Φ12×9000', weight: -1, settled: true }, x), '2026-09-08', P0); } catch (e) { return null; } };
    const a1 = L({ costAmount: 10000 });                 // 正金额录法、没单价：|金额| / |吨| = 10000 → 金额 −10000
    const a2 = L({ costAmount: -10000 });                // 负金额录法、没单价：保留负金额 −10000（原公式算出负单价 → +10000，方向反）
    const a3 = L({ costPrice: 10000, costAmount: 10000 });   // 两列齐备但符号冲突（负吨配正金额）→ 进待核，不静默取一列
    ok(a1 && Number(a1.amount) === -10000, '1b 正金额录法：单价取 |金额| / |吨|，负吨 × 正单价 = −10,000（现在 ' + (a1 && a1.amount) + '）');
    ok(a2 && Number(a2.amount) === -10000, '1b 负金额录法：保留已核实的负金额 −10,000，不算成 +10,000（现在 ' + (a2 && a2.amount) + '）');
    ok(a3 && a3.priced === false && a3.priceConflict === true, '1b 符号冲突（负吨、正金额、正单价）：priceConflict 进待核、priced 为假，不进 fundUsed（现在 priced=' + (a3 && a3.priced) + '）');
    const O2 = O.slice(0, 2).concat([{ _id: 'c2', mode: 'in', date: '2026-09-08', items: [{ spec: 'Φ12×9000', weight: -1, settled: true, costPrice: 10000 }] }]);
    const used2 = PR.fundUsed(O2, P0);
    const al2 = FB.allocFundBatches(B, O2, P0);
    const alU2 = (Array.isArray(al2) ? al2 : (al2.list || al2.batches || [])).reduce((s, x) => s + Number(x.used || 0), 0);
    const ld2 = ((FB.fundLedger(B, O2, P0) || {}).events || []).filter(e => e.type === 'use' || e.type === 'fix').reduce((s, e) => s - Number(e.amount || 0), 0);
    ok(Math.abs(used2 - 150000) < 0.01 && Math.abs(alU2 - 150000) < 0.01 && Math.abs(ld2 - 150000) < 0.01,
      '已结算负数订正单：fundUsed、分批冲抵、额度流水都是 150,000（现在 ' + [used2, alU2, ld2].join(' / ') + '）');
    const rem = PR.stockRemain ? PR.stockRemain(O2, P0) : {};
    const rv = rem['Φ12×9000'] || {};
    ok(Math.abs(Number(rv.cost) - 150000) < 0.01, '在库货值同步减：150,000（现在 ' + rv.cost + '）');
  }

  console.log('\n　镜像闸（preflight）');
  const pf = rd('lab/preflight.py');
  ok(/export\/price\.js|export.*price\.js/.test(pf) && /kpi\.js/.test(pf) && /holiday\.js/.test(pf), 'preflight 有 price.js 五份、kpi.js、holiday.js 的镜像闸');

  console.log(bad ? '\n❌ d268 有 ' + bad + ' 处不对' : '\n✅ d268 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
