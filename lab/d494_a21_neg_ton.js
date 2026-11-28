// d494 · 2026-10-03 V1-1 A2-1（Codex 任务书 §2 A2-1，审核 10-03）：日报 / 导出 / 小程序 在库结存同一口径
// 同一样本：正吨入库、已结算负吨订正（只有金额）、跨月未结算负吨订正、作废单、出库、无价吨、冲突负行。
// 三份实现（dailyExportMail/exportCore.js stockRemainX、export/index.js stockRemainX、miniprogram/utils/price.js stockRemain）
// 逐规格逐字段相同，且等于手算。反证：把任一份换回 HEAD~ 的旧写法（w > 0 跳过负吨 / w > 0 才金额÷吨）必须红。
// 用法：node lab/d494_a21_neg_ton.js        （D494_CHILD=1 不跑反证）
const fs = require('fs'), path = require('path'), cp = require('child_process');
const { load } = require('./load');
const ROOT = path.join(__dirname, '..');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };

// 加载真本，末尾追加一行把内部函数挂出来（只在内存里，不改盘上文件）
function loadExpose(rel, names) {
  const abs = path.join(ROOT, rel), rd = fs.readFileSync;
  fs.readFileSync = function (f, enc) {
    const s = rd.apply(fs, arguments);
    if (path.resolve(String(f)) === abs) {
      let t = String(s);
      if (process.env.D494_PATCH && process.env.D494_PATCH_FILE === rel) {   // 反证：把 stockRemainX 那一行换成旧函数体（只在内存里）
        const i = t.indexOf('function stockRemainX(orders, prices) {'), j = t.indexOf('\n', i);
        t = t.slice(0, i) + process.env.D494_PATCH + t.slice(j);
      }
      return t + '\n;module.exports.__d494 = { ' + names.join(', ') + ' };\n';
    }
    return s;
  };
  try { return load(rel).__d494; } finally { fs.readFileSync = rd; }
}

const PR = require(path.join(ROOT, 'miniprogram/utils/price.js'));
const EC = loadExpose('cloudfunctions/dailyExportMail/exportCore.js', ['stockRemainX']);
const EX = loadExpose('cloudfunctions/export/index.js', ['stockRemainX']);

// 报价：Φ20 建龙价 3200、价差 103 → 指导价 3097（2026-09-01 生效）；Φ16 无报价
const prices = [{ date: '2026-09-01', spread: 103, diameter: 20, category: '螺纹钢', mill: 3200, createTime: '2026-09-01T01:00:00Z' }];
const orders = [
  { _id: 'I1', mode: 'in', date: '2026-08-03', items: [{ spec: 'Φ20×12000', weight: 100, settled: true, costPrice: 3000, costAmount: 300000 }] },
  // 已结算负吨订正：只落了金额 −15000，没落单价（旧导出 w > 0 才金额÷吨 → 当无价）
  { _id: 'I2', mode: 'in', date: '2026-08-20', items: [{ spec: 'Φ20×12000', weight: -5, settled: true, costAmount: -15000 }] },
  // 跨月未结算负吨订正：按 09-02 指导价 3097 暂估 −6194
  { _id: 'I3', mode: 'in', date: '2026-09-02', items: [{ spec: 'Ф20х12000', weight: -2 }] },
  { _id: 'I4', mode: 'in', date: '2026-09-03', voided: true, items: [{ spec: 'Φ20×12000', weight: 50, settled: true, costPrice: 2000 }] },
  { _id: 'O1', mode: 'out', date: '2026-09-10', wxStatus: 'done', items: [{ spec: 'Φ20×12000', weight: 30 }] },
  { _id: 'D1', mode: 'direct', date: '2026-09-10', items: [{ spec: 'Φ20×12000', weight: 9 }] },
  // 无价吨：Φ16 没报价，正负都不进均价分母
  { _id: 'I5', mode: 'in', date: '2026-09-04', items: [{ spec: 'Φ16×9000', weight: 10 }] },
  { _id: 'I6', mode: 'in', date: '2026-09-05', items: [{ spec: 'Φ16×9000', weight: -1 }] },
  // 冲突负行：吨负、金额正 → 进待核（priced:false），不能被负吨处理吃掉
  { _id: 'I7', mode: 'in', date: '2026-09-06', items: [{ spec: 'Φ22×12000', weight: 20, settled: true, costPrice: 3100, costAmount: 62000 }] },
  { _id: 'I8', mode: 'in', date: '2026-09-07', items: [{ spec: 'Φ22×12000', weight: -3, settled: true, costPrice: 3100, costAmount: 9300 }] },
  { _id: 'Z1', mode: 'in', date: '2026-09-08', items: [{ spec: 'Φ22×12000', weight: 0, settled: true, costPrice: 1 }] }
];

(function main() {
  console.log('\n【d494】A2-1 负吨订正：日报 / 导出 / 小程序同一口径');
  const a = PR.stockRemain(orders, prices), b = EC.stockRemainX(orders, prices), c = EX.stockRemainX(orders, prices);
  const k20 = PR.normSpec('Φ20×12000'), k16 = PR.normSpec('Φ16×9000'), k22 = PR.normSpec('Φ22×12000');
  ok(PR.priceOf(prices, k20, '2026-09-02') === 3097, '样本前提：09-02 Φ20 指导价 3097');
  // 10-10 随 3b246c58（stockRemain 改移动加权）＋d1c7e392（订正按 correctsCode 并回原单；负吨没指回原单＝找不到原单，
  //   只动实物、按池子均价扣、成本待核 corrPendW）：本样本 I2/I3/I8 都没带 correctsCode，不再按「订正金额／暂估价」改均价。
  // 手算 Φ20：100 吨@3000 → 负吨 −5、−2 按池子均价 3000 扣 → 93 吨；出 30 → 在库 63 吨、有价 63 吨、货值 63×3000=189000；待核 corrPendW=7
  const cost20 = 189000;
  ok(a[k20] && a[k20].weight === 63 && a[k20].pricedW === 63 && a[k20].cost === cost20 && a[k20].corrPendW === 7,
    '小程序正本 Φ20：在库 63 吨、有价 63 吨、货值 ' + cost20 + '、订正待核 7 吨（作废 50 吨、直发 9 吨不进）');
  // Φ16：无价，在库 9 吨、有价 0、货值 0
  ok(a[k16] && a[k16].weight === 9 && a[k16].pricedW === 0 && a[k16].cost === 0, '小程序正本 Φ16：无价 10−1=9 吨在库、不出均价');
  // Φ22：冲突负行（吨负、金额正）找不到原单：吨照扣、按池子均价 3100 扣 3 吨 → 在库 17、有价 17、货值 52700，待核 corrPendW=3
  ok(a[k22] && a[k22].weight === 17 && a[k22].pricedW === 17 && a[k22].cost === 52700 && a[k22].corrPendW === 3, 'Φ22 冲突负行进待核：吨照扣（17）、按池子均价扣 9300（17 吨 52700）、待核 3 吨');
  ok(JSON.stringify(b) === JSON.stringify(a), '日报 exportCore.stockRemainX 与小程序正本逐字段相同');
  ok(JSON.stringify(c) === JSON.stringify(a), '导出 export/index.js stockRemainX 与小程序正本逐字段相同');
  // 邮件「库存台账」在库均价列 = cost ÷ pricedW 取整（avgOf），三方同一个数
  const avgMail = r => (r && r.pricedW > 0) ? Math.round(r.cost / r.pricedW) : '';
  ok(avgMail(b[k20]) === avgMail(a[k20]) && avgMail(b[k20]) === 3000, '库存台账在库均价列 Φ20 = 3000（邮件与小程序同数）');
  // 源码：两份都只委托正本，不再自留一套
  ['cloudfunctions/dailyExportMail/exportCore.js', 'cloudfunctions/export/index.js'].forEach(f => {
    const s = fs.readFileSync(path.join(ROOT, f), 'utf8');
    const m = /function stockRemainX\(orders, prices\) \{([^\n]*)\}/.exec(s);
    ok(m && /\.stockRemain\(orders, prices\)/.test(m[1]) && !/weight/.test(m[1]), f + ' stockRemainX 只调 price.js 正本');
  });

  // 2026-10-03 195 补（审核 a759967 核后意见）：反证要 git 取 e236919 旧写法；不是 git 仓库（或没有 e236919）时明确跳过、单独计数，不抛（同 d490、d496）
  let skip = 0;
  const GIT = (() => { try { cp.execSync('git rev-parse --verify -q e236919^{commit}', { cwd: ROOT, stdio: 'ignore' }); return true; } catch (e) { return false; } })();
  if (!process.env.D494_CHILD && !GIT) { skip += 2; console.log('\n  ⏭  反证 R1、R2 需 git（本目录不是仓库或没有 e236919），跳过'); }
  if (!process.env.D494_CHILD && GIT) {
    console.log('\n反证（换回旧写法必须红）');
    const old = cp.execSync('git show e236919:cloudfunctions/dailyExportMail/exportCore.js', { cwd: ROOT, maxBuffer: 64 << 20 }).toString();
    const oldX = cp.execSync('git show e236919:cloudfunctions/export/index.js', { cwd: ROOT, maxBuffer: 64 << 20 }).toString();
    const grab = (s) => { const i = s.indexOf('function stockRemainX(orders, prices) {'); return s.slice(i, s.indexOf('\n}\n', i) + 2); };
    const CASES = [
      ['R1 日报换回 w > 0 跳过负吨', 'cloudfunctions/dailyExportMail/exportCore.js', grab(old)],
      ['R2 导出换回自抄版（负行金额÷吨取不到）', 'cloudfunctions/export/index.js', grab(oldX)]
    ];
    CASES.forEach(([name, file, body]) => {
      let rc = 0;
      try { cp.execFileSync(process.execPath, [__filename], { env: Object.assign({}, process.env, { D494_CHILD: '1', D494_PATCH: body, D494_PATCH_FILE: file }), stdio: 'pipe' }); } catch (e) { rc = e.status || 1; }
      ok(rc !== 0, name + ' → 红（rc=' + rc + '）');
    });
  }
  console.log((bad ? '\n❌ d494 有 ' + bad + ' 条没过' : '\n✅ d494 全部通过') + (skip ? '（跳过 ' + skip + ' 项，见上 ⏭）' : ''));
  process.exit(bad ? 1 : 0);
})();
