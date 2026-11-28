// d3783 · 问130：提计划点车牌候选后，输入法补发的迟到 input（空串/旧值）把刚带入的车牌冲空。
// 修法同问091-3 _custLock：pickDriver 末尾设 _plateLock，onCarPlate 只认等于所选车牌的 input，onDrvFocus 点进非 driver 栏解封。
// 覆盖 pages/plan/index.js 与 pages/add-tool/logic-plan.js（pg-plan 组件嵌的是它）；反证＝内存里去掉锁判断行，断言必须变红。
const fs = require('fs'), path = require('path');
const { mkPage, ROOT } = require('./mpload');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const W = globalThis.wx;
W.hideKeyboard = () => {};
const LOCK_LINE = /^[ \t]*if \(lk && lk\.ci === ci && v !== lk\.body\) return;[^\n]*\n/m;

// 内存里替换源码再加载：不落盘。logic.js 是 module.exports = function(){ return {...}; }，包成 Page(...) 以便复用 mkPage
const realRead = fs.readFileSync;
function load(rel, mutate) {
  const full = path.join(ROOT, rel);
  fs.readFileSync = function (f, ...a) {
    if (path.resolve(String(f)) === full) {
      let s = realRead.call(fs, f, 'utf8');
      if (/logic(-plan)?\.js$/.test(rel)) {
        if (s.indexOf('module.exports = function () { return {') < 0 || !/\}; \};\s*$/.test(s)) throw new Error('logic.js 形状变了');
        s = s.replace('module.exports = function () { return {', 'Page((function () { return {').replace(/\}; \};\s*$/, '}; })());');
      }
      if (mutate) { const t = s.replace(LOCK_LINE, ''); if (t === s) throw new Error('没找到锁判断行'); s = t; }
      return s;
    }
    return realRead.call(fs, f, ...a);
  };
  try {
    const pg = mkPage(rel, { call: async () => ({}), alert: () => {}, modal: () => {}, askNotice: async () => true });
    pg.onLoad && pg.onLoad({});
    pg.setMode({ currentTarget: { dataset: { m: 'single' } } });   // 单车：cars[0] 一张空车卡
    return pg;
  } finally { fs.readFileSync = realRead; }
}
const ev = (ci, extra) => ({ currentTarget: { dataset: Object.assign({ ci: ci }, extra) }, detail: {} });
const typ = (ci, v) => ({ currentTarget: { dataset: { ci: ci } }, detail: { value: v } });

// 一轮：返回各断言要的现场
function scenario(pg) {
  pg._sugDrivers = [{ truck: '晋A12345', driver: '张三', phone: '13800001111', idNo: '140100199001010011' },
                    { truck: '晋A12399', driver: '李四', phone: '13900002222', idNo: '' }];
  const r = {};
  pg.onDrvFocus(ev(0, { f: 'plate' }));
  pg.onCarPlate(typ(0, 'a123'));
  r.list = (pg.data.drvList || []).length;
  pg.pickDriver(ev(0, { i: 0 }));
  r.afterPick = pg.data.cars[0].plateBody;
  r.driver = pg.data.cars[0].driver; r.phone = pg.data.cars[0].driverPhone; r.id = pg.data.cars[0].driverIdNo; r.prov = pg.data.cars[0].prov;
  pg.onCarPlate(typ(0, ''));          // 输入法迟到的空串
  r.afterEmpty = pg.data.cars[0].plateBody;
  pg.onCarPlate(typ(0, 'A123'));      // 迟到的旧值
  r.afterOld = pg.data.cars[0].plateBody;
  r.driverAfter = pg.data.cars[0].driver;
  // 重新点进车牌栏手输：解封
  pg.onDrvFocus(ev(0, { f: 'plate' }));
  pg.onCarPlate(typ(0, 'b6'));
  r.retype = pg.data.cars[0].plateBody;
  pg.onCarPlate(typ(0, 'b6789'));
  r.retype2 = pg.data.cars[0].plateBody;
  return r;
}
function check(tag, r) {
  ok(r.list >= 1, tag + ' 输入 a123 出候选（' + r.list + ' 条）');
  ok(r.afterPick === 'A12345' && r.prov === '晋', tag + ' 选中后车牌带入 晋 A12345：' + r.prov + r.afterPick);
  ok(r.driver === '张三' && r.phone === '13800001111' && r.id === '140100199001010011', tag + ' 司机、电话、证件号一并带出');
  ok(r.afterEmpty === 'A12345', '★ ' + tag + ' 选中后迟到空串 input：车牌仍是所选值（' + r.afterEmpty + '）');
  ok(r.afterOld === 'A12345', '★ ' + tag + ' 选中后迟到旧值 A123：车牌仍是所选值（' + r.afterOld + '）');
  ok(r.driverAfter === '张三', tag + ' 迟到事件不动司机');
  ok(r.retype === 'B6' && r.retype2 === 'B6789', '★ ' + tag + ' 重新点进车牌栏后手输新值能生效：' + r.retype + ' → ' + r.retype2);
}

for (const rel of ['pages/plan/index.js', 'pages/add-tool/logic-plan.js']) {
  console.log('\n【' + rel + '】');
  check('[正向]', scenario(load(rel, false)));
  // 点进司机栏不解封，仅点车牌栏解封
  const p = load(rel, false);
  p._sugDrivers = [{ truck: '晋A12345', driver: '张三', phone: '13800001111', idNo: '' }];
  p.onDrvFocus(ev(0, { f: 'plate' })); p.onCarPlate(typ(0, 'a1')); p.pickDriver(ev(0, { i: 0 }));
  p.onDrvFocus(ev(0, { f: 'driver' })); p.onCarPlate(typ(0, ''));
  ok(p.data.cars[0].plateBody === 'A12345', '点进司机栏不解封：迟到空串仍被封');
  console.log(' 反证：内存里去掉锁判断行');
  const bad0 = bad;
  const r = scenario(load(rel, true));
  const red = r.afterEmpty !== 'A12345' && r.afterOld !== 'A12345';
  bad = bad0;   // 反证里的红不计入失败
  ok(red, '反证：去锁后迟到空串/旧值把车牌冲掉（' + JSON.stringify(r.afterEmpty) + '、' + JSON.stringify(r.afterOld) + '），断言会红');
}
// 两份源码里锁的三处都在
for (const rel of ['pages/plan/index.js', 'pages/add-tool/logic-plan.js']) {
  const s = realRead.call(fs, path.join(ROOT, rel), 'utf8');
  ok(/this\._plateLock = \{ ci: ci, body: cars\[ci\]\.plateBody \}/.test(s) && /dataset\.f !== 'driver'\) this\._plateLock = null/.test(s) && LOCK_LINE.test(s), rel + ' 设锁、解封、判锁三处俱在');
}
console.log(bad ? '\nd3783 ❌ ' + bad + ' 项失败' : '\nd3783 全部通过');
process.exit(bad ? 1 : 0);
