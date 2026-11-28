// ★ 本文件由 lab/pgmod.py 从 index.js 生成，别手改——改 index.js 后重跑 `python3 lab/pgmod.py`（preflight【四十九】核一致）
// 计划单待导出：一页两半，按角色各看各的（2026-08-30 拆岗）
//   库管：核对、补车辆与司机、导出提货申请单发库房、**回来传库房盖章的出库单核定实发吨数**
//   业务经理：开销售结算单给客户——库管没传出库单之前开不了，开的时候吨数也改不动
// 一页装两个岗是有意的：这两步前后脚发生，共用同一张计划的抬头和明细，拆成两页要各查一遍、
// 各渲染一遍，反而更容易两边对不上。
const { call, dropCache, alert, askNotice, modal } = require('../../utils/api.js');
const { submitFlow } = require('../../utils/submitFlow.js');   // 2026-09-24 C2 F11：写动作走三态（提交编号、连点、结果未明、提交时）
const LGU = require('../../utils/lossgate.js');   // 2026-10-16 G08：亏损单领导确认（弹窗与重发；放行由服务端定）
const PA = require('../../utils/planActs.js');   // 2026-09-23 C1 返修：去提货全项目一份
const LZ = require('../../utils/lazyshell.js');   // 问1007：大方法体在分包模块，页面留薄壳
const AI = require('../../utils/ai.js');   // 2026-10-23 C035 遗留：出库单照片上传要带本人段的路径（upPath）
// askNotice：一次性订阅，谁要收通知谁得先点过「允许」，点一次够一条。库管/业务经理在这页每做一个动作就顺手攒一条额度（2026-09-09 第 1/4 条）。
const { exportXls } = require('../../utils/xls.js');
const { makeSaleBillPdf } = require('../../utils/salebillpdf.js');
const SB = require('../../utils/salebill.js');   // 2026-09-23 待办 3.3：开单共用段（详情页同一份）
const { specShort } = require('../../utils/specs.js');
const { isCoil } = require('../../utils/speckey.js');   // 问139：盘螺不设件数
const { stampShort, mdOf, today } = require('../../utils/fmt.js');
const { isKeeper, isSales } = require('../../utils/role.js');
const OM = require('../../utils/ocrmark.js');   // 问044 拍照识别标记
const OW = require('../../utils/ocrwb.js');
const OPTS = { head: ['shipDate', 'truck'], pieces: true };
// 放行盖章出库单时预填的原因（与 pages/detail 同一句，改一处要改两处）
const WAIVE_WHY = '盖章出库单上传故障，已核实实物出库';
const { saveGroups } = require('../../utils/savephotos.js');
const live = require('../../utils/live.js');   // 别的手机确认/批准/导出了，这页自己重取（2026-09-09 第 21 条）
const draft = require('../../utils/draft.js');   // 2026-09-24 第 1-2 批 F4（审核 09-24 定纳入）：补司机车牌那块（15 个输入）接草稿
const { hhmm } = require('../../utils/draftbar.js');
const { takeLocate } = require('../../utils/todolocate.js');   // 待办卡定位（2026-09-19）
const CUSTN = require('../../utils/custname.js');   // 2026-09-23 待办 1.8：客户只显示公司名，全项目一份

// 千分位：与库存/盈亏/额度页同一写法，不用 JS 的本地化 API（真机 locale 数据不保证齐全）
function money(v) { return String(v).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
const PLPL = require('../../utils/planpl.js');   // 2026-10-03 清单 205：销售单行金额按行到分（审批页同一份）
const CENTS = require('../../utils/cents.js');
const TC = require('../../utils/todaycard.js');   // 10-06 wfk：库管首屏「今天要处理」

// 客户/司机微信发来的一段话（车牌、姓名、电话、身份证号，顺序不定，可能带"车牌："这类前缀）
// 按各自的格式特征认出来，不是靠位置——这样不管对方怎么排、换不换行都能认。
// 车牌形状只认 cars.js / 服务端 WB_PLATE_RE 那一套（省 + 字母 + 5~6 位）。这里以前自己写了一版
// 放过「晋A1234」「晋12345A」，落到行上之后服务端认不出，盖章单的口子全变成「第 N 辆（车号未记）」
const PLATE_RE = /^[京津沪渝冀豫云辽黑湘皖鲁新苏浙赣鄂桂甘晋蒙陕吉闽贵粤青藏川宁琼][A-Z][A-Z0-9]{5,6}$/;
const PHONE_RE = /^1[3-9]\d{9}$/;
const IDNO_RE = /^\d{17}[\dXx]$/;
// 18 位是标准，15 位是老身份证，都认。17 位一定是抄漏了一位——
// 原来它不匹配就被静默丢掉，车牌姓名电话都填上了、就证件号是空的，谁也发现不了
// （2026-08-31 用户粘 一串 17 位 实测）。现在照样收下，但在界面上标出来让人核。
const IDNO_LOOSE_RE = /^\d{15}$|^\d{17}$/;
// 姓名：汉族 2–4 字；带·的少数民族名另放宽。
// 原来是 {2,8}，微信里随手一句「师傅明天早上到」也落进来，被当成司机名跟下一行的车牌配成一组，
// 之后整串错位——导出的提货申请单上司机那栏就印着这句闲聊。
const NAME_RE = /^(?:[一-龥]{2,4}|[一-龥]{1,6}·[一-龥]{1,8})$/;
// 闲聊词：微信里发车辆信息必然夹着这些。长度挡不住四个字的「好的收到」，只能按词挡。
// 只要包含其中任一个就不当姓名——真名撞上的概率远低于漏挡闲聊的代价。
const CHAT_RE = /(师傅|收到|好的|好嘞|辛苦|麻烦|谢谢|多谢|明天|今天|昨天|后天|早上|上午|中午|下午|晚上|出发|发车|装车|卸货|路上|到了|安排|联系|电话|几点|大概|大约|马上|已经|可以|没问题|行吧|嗯呐)/;
// "车牌 晋A12345" 这种带空格的标签，第二个字段会被当成姓名，先把标签词剔掉
const LABEL_RE = /^(车|车牌|车号|车牌号|挂车|司机|姓名|司机姓名|驾驶员|电话|手机|手机号|联系方式|联系电话|身份证|身份证号|证件号|身份证号码|备注|规格|吨数|数量)$/;

// 一次粘贴里可能有好几辆车。不按行拆——对方换不换行没准；按"槽位"拆：
// 同一组里某一项已经填过了，再来一个同类项就说明换车了，开新组。
// 这样 "晋A 张三 138… 晋B 李四 139…" 和 "张三 138… 晋A / 李四 139… 晋B" 都能拆对。
function parseDriverList(text) {
  const groups = [];
  const blank = () => ({ truck: '', driver: '', driverPhone: '', driverIdNo: '' });
  let cur = null;
  // 微信里转过来的车牌常带空格：「晋 M06865D」（旧单据里就有，见 utils/cars.js）。
  // 下面按空白切词，不先粘回去的话它会碎成「晋」和「M06865D」——两截都匹配不上任何规则，
  // 整组被丢掉，界面上就成了「三辆车只认出一辆」。2026-09-02 用户实测报的就是这个。
  const glued = String(text || '').replace(
    /([京津冀晋蒙辽吉黑沪苏浙皖闽赣鲁豫鄂湘粤桂琼渝川贵云藏陕甘青宁新港澳台])[\s\u00a0]+([A-Za-z][A-Za-z0-9]{4,7})(?![A-Za-z0-9])/g,
    '$1$2');
  glued.split(/[\n\r,，;；\s\/|、]+/)
    .map(s => s.replace(/^[^:：]{0,6}[:：]/, '').trim())
    .filter(Boolean)
    .forEach(s => {
      const up = s.toUpperCase();
      let k = '', v = s;
      if (IDNO_RE.test(s) || IDNO_LOOSE_RE.test(s)) { k = 'driverIdNo'; v = up; }
      else if (PHONE_RE.test(s)) { k = 'driverPhone'; }
      else if (PLATE_RE.test(up)) { k = 'truck'; v = up; }
      else if (!LABEL_RE.test(s) && !CHAT_RE.test(s) && NAME_RE.test(s)) { k = 'driver'; }
      if (!k) return;
      if (!cur) cur = blank();
      else if (cur[k]) { groups.push(cur); cur = blank(); }
      cur[k] = v;
    });
  if (cur) groups.push(cur);
  // **一组必须有车牌才算数。**提货申请单上车号是逐行必填的，没车牌的组归不了车、
  // 填不进单子，留着只会在界面上多出一辆认不出的"车"。
  // 原来是 `truck || driverPhone || driverIdNo`，闲聊错位切出来的半截组
  // （只有姓名和电话、没车牌）就是这么漏进去的。
  return groups.filter(g => g.truck);
}

const CN = ['一', '二', '三', '四', '五', '六', '七', '八', '九', '十'];
function blankCar() { return { truck: '', driver: '', driverPhone: '', driverIdNo: '' }; }
// 2026-09-24 返修 6（审核 5a-6）：草稿不存服务端下发的司机电话、证件号——打码值（带 *）和服务端给的原值一律不进本地；用户自己手输的照存（同提计划页）
const PII_F = ['driverPhone', 'driverIdNo'];
function srvPiiOf(fmtE, fmtL) {
  const m = {};
  const put = (k, arr) => { const set = {}; (arr || []).forEach(c => PII_F.forEach(f => { if (c && c[f]) set[f + ':' + c[f]] = 1; })); m[k] = set; };
  fmtE.forEach(p => put('E' + p._id, p.cars)); fmtL.forEach(p => put('L' + p._id, p.trucks));
  return m;
}
function stripPii(arr, set) {
  return (arr || []).map(c => {
    if (!c || typeof c !== 'object') return c;
    const y = Object.assign({}, c);
    PII_F.forEach(f => { const v = String(y[f] || ''); if (v && (v.indexOf('*') >= 0 || (set && set[f + ':' + v]))) delete y[f]; });
    return y;
  });
}
function mergePii(srv, mine) { return (mine || []).map((c, i) => { const y = Object.assign({}, c); PII_F.forEach(f => { if (!(f in y)) y[f] = ((srv || [])[i] || {})[f] || ''; }); return y; }); }

// 单车上限：统一取 utils/specs.js 的 MAX_CAR_TONS（马超 2026-09-18 定：两处都按 40）。
// 以前这里写死 36、计划页写 40，一张合法的 40 吨计划到这页就被标超载。
const TRUCK_CAP = require('../../utils/specs.js').MAX_CAR_TONS;

// 把明细行装进 k 辆车：**整行不拆**，目标是「最重那辆尽量轻」，其次「两车尽量匀」。
// 钢材按捆装，拆行就得按件拆、单子也跟着变复杂，所以先不拆；
// 真有单行自己就超上限的，另行标出来让人处理，不在这儿硬塞。
//
// 为什么不用贪心了事：SJTH-202608-007 这单实测，从大到小依次放最轻的车（LPT）给出
// 36.345 / 34.026 —— 最重那辆已经压着 36 吨上限；而最优解是 35.776 / 34.595。
// 差的就是这 0.5 吨，超载罚款可不看算法优不优雅。行数少（提货计划一般 3~8 行），
// 直接把所有装法穷举一遍取最优，穷举不动了才退回贪心。
function packCars(weights, k) {
  const n = weights.length;
  const out = new Array(n).fill(0);
  if (k <= 1 || !n) return out;

  if (Math.pow(k, n) <= 200000) {
    let best = null, bestKey = null;
    const cur = new Array(n).fill(0);
    const dfs = function (i, used) {
      if (i === n) {
        const load = new Array(k).fill(0);
        for (let j = 0; j < n; j++) load[cur[j]] += weights[j];
        for (let j = 0; j < k; j++) if (!(load[j] > 0)) return;   // 空车不算一个解
        let mx = load[0], mn = load[0];
        for (let j = 1; j < k; j++) { if (load[j] > mx) mx = load[j]; if (load[j] < mn) mn = load[j]; }
        const key = mx * 1e6 + (mx - mn);        // 先比最重的，再比差距
        if (bestKey === null || key < bestKey) { bestKey = key; best = cur.slice(); }
        return;
      }
      // 只允许用到「已用过的车 + 下一辆」，把「整体换个车号」的重复解剪掉
      const lim = Math.min(k, used + 1);
      for (let c = 0; c < lim; c++) { cur[i] = c; dfs(i + 1, c + 1 > used ? c + 1 : used); }
    };
    dfs(0, 0);
    if (best) return best;
  }

  // 兜底：从大到小依次放进当前最轻的那辆
  const idx = weights.map(function (w, i) { return i; })
                     .sort(function (a, b) { return weights[b] - weights[a]; });
  const load = new Array(k).fill(0);
  idx.forEach(function (i) {
    let m = 0;
    for (let j = 1; j < k; j++) if (load[j] < load[m]) m = j;
    out[i] = m; load[m] += weights[i];
  });
  return out;
}

// 按吨数重新分车：车数取「粘出来的车辆数」和「总吨 ÷ 上限向上取整」里大的那个，
// 不够的补空车位让库管填司机——宁可多列一辆等着填，也不能把 40 吨塞进一辆车。
function reflow(cars, rows) {
  const w = (rows || []).map(function (r) {
    // planW 优先；只有 wText 的行也认，别让重量悄悄变成 0
    const n = Number(r.planW);
    return n > 0 ? n : (Number(r.wText) || 0);
  });
  const total = w.reduce(function (a, b) { return a + b; }, 0);
  // 车数不能超过行数——整行不拆，两行货再重也只能分给两辆车。
  // 漏了这一句的后果：73 吨 2 行会算出「要 3 辆」，凭空多列一辆永远装不上货的空车
  // （2026-08-31 演习台当场抓到）。
  const need = Math.max(1, Math.min(w.length || 1,
    Math.ceil(Number((total / TRUCK_CAP).toFixed(6)))));
  let cs = (cars || []).slice();
  while (cs.length < need) cs.push(blankCar());
  const k = cs.length;
  const assign = packCars(w, k);
  const rs = (rows || []).map(function (r, i) { return Object.assign({}, r, { car: assign[i] }); });
  return { cars: carStat(renumberCars(cs), rs), rows: rs };
}

// 每辆车装了多少：界面上直接显示，不用人自己加
function carStat(cars, rows) {
  return (cars || []).map(function (c, ci) {
    const mine = (rows || []).filter(function (r) { return Number(r.car || 0) === ci; });
    const w = mine.reduce(function (a, r) {
      const n = Number(r.planW);
      return a + (n > 0 ? n : (Number(r.wText) || 0));
    }, 0);
    // 超上限分两种，提示不一样：
    //   多行超  —— 挪一行到别的车上就解决了，是分车没分好
    //   单行超  —— 这一行自己就比一车还重（8-27 那单 Φ32 一行 37.485 吨是真发生过的），
    //             挪不动，只能确认车辆载重够、或者按件拆。不能一律喊「超载」，
    //             把真实存在的合法装载天天报成错，报久了就没人看了。
    const heavy = w > TRUCK_CAP + 0.0005;
    return Object.assign({}, c, {
      loadW: w.toFixed(3), loadN: mine.length,
      // ⑩ 装车条的长度＝装载率（已装吨 ÷ TRUCK_CAP），夹在 4~100：
      //   夹 4 是让空车也看得见一小截（0 宽的话车图标贴在最左边，像没渲染出来）；
      //   夹 100 是不让超载那辆冲出容器——超载这件事由 .carwarn 和赤陶色说，不靠条的长度说。
      //   分母直接用 TRUCK_CAP，跟上面判超载用的是同一个常量，不会两处各说各的。
      loadPct: Math.max(4, Math.min(100, Math.round(w / TRUCK_CAP * 100))),
      over: heavy && mine.length > 1,
      lone: heavy && mine.length === 1,
      idBad: !!(c.driverIdNo && !IDNO_RE.test(String(c.driverIdNo)))
    });
  });
}
function renumberCars(cars) {
  cars.forEach((c, i) => {
    c.name = '车辆' + (CN[i] || (i + 1));
    c.chip = '车' + (CN[i] || (i + 1));
  });
  return cars;
}

// 按规格去重：同规格多行合并成一行，吨数相加（销售单是按规格开的，不按计划行）
function saleRowsOf(p) {
  const seen = {}, out = [];
  // 实发吨数（库管传盖章出库单时核定的）。有它就以它为准，业务经理只定价、不定量。
  const act = {};
  // 2026-10-03 清单 206 尾巴（审核 bb3c4d3 核后①）：actualRows 是出库单 items 逐行（qPlans 下发）。同规格多行要加起来，原来后一行覆盖前一行；
  // 各行吨数另记 actW——开单面板 srcW 取它（服务端 spreadBySpec 按 order.items 摊），计划转单后改单申请、全车实发折回都会改行吨，plan.rows 已不是正本
  const actW = {};
  (p.actualRows || []).forEach(function (r) {
    const k = String(r.spec || ''), w = Number(r.weight || 0);
    act[k] = Number((Number(act[k] || 0) + w).toFixed(3));
    (actW[k] = actW[k] || []).push(w);
  });
  const locked = !!p.wbDone;
  (p.rows || []).forEach(function (r) {
    const sp = String(r.spec || '');
    if (!sp) return;
    const w = Number(r.weight || 0), q = Number(r.quotePrice || 0);
    if (seen[sp] !== undefined) { out[seen[sp]].planW += w; out[seen[sp]].lcs.push(PLPL.quoteLineCents(r)); out[seen[sp]].srcW.push(w); return; }
    seen[sp] = out.length;
    out.push({
      spec: sp,
      disp: r.cat === '螺纹钢' ? specShort(sp) : (r.cat + ' ' + sp.replace(r.cat, '')),
      planW: w, planP: q,
      wText: '', pText: '', amtText: '', wChg: false, pChg: false,
      lcs: [PLPL.quoteLineCents(r)],   // 2026-10-03 清单 205（审核 ec3d46a 核后）：合并前各计划行的行分（planpl，与审批页同一份）
      srcW: [w]   // 2026-10-03 清单 206：合并前各行吨数，开单面板按服务端 spreadBySpec 摊回各行再逐行到分（utils/salebill.js calc）
    });
  });
  out.forEach(function (x) {
    // 盖章单来了就换成实发数：这才是要开给客户的量
    if (locked && act[x.spec] > 0) x.planW = act[x.spec];
    x.locked = locked;
    if (actW[x.spec]) x.srcW = actW[x.spec];
    x.wText = x.planW.toFixed(3);
    x.pText = x.planP > 0 ? String(x.planP) : '';
    // 2026-10-03 清单 205：金额按行到分（planpl.quoteLineCents）——没换实发数时＝合并前各行行分之和（与审批页合计同一个数），换了实发数按实发吨×报价到分；两位小数照旧
    const c = (locked && act[x.spec] > 0) ? PLPL.quoteLineCents({ weight: x.planW, quotePrice: x.planP })
      : (x.lcs.some(function (v) { return v === null; }) ? null : CENTS.sumCents(x.lcs));
    x.amtText = Number.isSafeInteger(c) ? money((c / 100).toFixed(2)) : '';
    delete x.lcs;
  });
  return out;
}

// 已锁待提（锁货锁价）：已锁天数 + 库存费（0.45×吨×天），≥3 天逾期必须出货
function fmtLock(p) {
  const lt = p.lockedTime || p.reviewTime || null;
  const ms = lt ? new Date(lt).getTime() : Date.now();
  const days = Math.max(0, Math.floor((Date.now() - ms) / 86400000));
  const w = Number(p.totalWeight || 0);
  return {
    _id: String(p._id), rev: p.rev, code: p.schemeCode || '（无编号）',   // 2026-09-24 第 1-2 批 F12：带上版本号，抢先类提交时回传 seenRev
    customerName: CUSTN.custOf(p),
    w: w.toFixed(3),
    specs: (p.rows || []).map(function (r) { return specShort(String(r.spec || '')); }).join('、'),
    days: days, fee: Math.round(require('../../utils/price.js').HOLD_RATE * w * days),   // 2026-09-24 定价技术修正 7（Y11）：引正本常量；2026-09-26 72：3 天期限取消，不再有 overdue
    // 补司机面板（2026-09-11 审计）：客户提的锁价单常常没填司机，业务经理原来在这里点「出提货单」
    // 必被拒、又没处补。这里带出每辆车四项，缺了就给业务经理补（服务端 fillLockTrucks 放行对应业务经理）
    trucks: lockTrucksOf(p),
    missing: lockTrucksOf(p).some(function (t) { return !t.truckNo || !t.driver || !t.driverPhone || !t.driverIdNo; })
  };
}
function lockTrucksOf(p) {
  const src = (Array.isArray(p.trucks) && p.trucks.length) ? p.trucks
    : [{ truckNo: p.truckNo || '', driver: p.driver || '', driverPhone: p.driverPhone || '', driverIdNo: p.driverIdNo || '' }];
  return src.map(function (t) {
    return { truckNo: t.truckNo || '', driver: t.driver || '', driverPhone: t.driverPhone || '', driverIdNo: t.driverIdNo || '' };
  });
}

// 从出库单已有信息生成待导出页的车辆列表 + 每行归哪辆车。
// 优先逐行（actualRows 里每行带 truck/driver），按车牌归并；没有逐行就看单头 carInfo / 摊卡的 truckNo。
function prefillCars(p) {
  const rowsIn = Array.isArray(p.actualRows) ? p.actualRows : [];
  const clean = function (t) { const x = String(t || '').trim(); return (x === '待补' || /\s等\s\d+\s车$/.test(x)) ? '' : x; };
  const cars = [], rowCar = [], idx = {};
  let rowPhone = '';
  rowsIn.forEach(function (it, i) {
    const t = clean(it.truck);
    const key = t || ('_' + (it.driver || '') + (it.driverPhone || ''));
    // 09-29 派活①：行上只有电话（服务端拿单头兜的）不算逐行填过，走单头
    if (!t && !it.driver && !it.driverIdNo) { rowCar[i] = 0; if (!rowPhone && it.driverPhone) rowPhone = it.driverPhone; return; }
    if (idx[key] === undefined) {
      idx[key] = cars.length;
      cars.push(Object.assign(blankCar(), { truck: t, driver: it.driver || '', driverPhone: it.driverPhone || '', driverIdNo: it.driverIdNo || '' }));
    }
    rowCar[i] = idx[key];
  });
  if (cars.length) return { cars: cars, rowCar: rowCar };
  const h = p.carInfo || {};
  const t = clean(h.truck) || clean(p.truckNo);
  const ph = h.driverPhone || rowPhone;
  if (t || h.driver || ph || h.driverIdNo) {
    return { cars: [Object.assign(blankCar(), { truck: t, driver: h.driver || '', driverPhone: ph || '', driverIdNo: h.driverIdNo || '' })], rowCar: [] };
  }
  return { cars: [blankCar()], rowCar: [] };
}

function fmtPlan(p) {
  return {
    _id: p._id, rev: p.rev, orderId: p.orderId || '',   // 2026-09-24 第 1-2 批 F12：带上版本号，抢先类提交时回传 seenRev
    // 2026-09-23 待办 3.4：三颗动作按钮取自服务端给的 acts（权限状态表）——导出看计划、转业务 / 开结算看那张出库单
    canExport: (p.acts || []).indexOf('markPlanExported') >= 0, canConfirmBill: (p.orderActs || []).indexOf('keeperConfirmBill') >= 0,
    canSale: (p.orderActs || []).indexOf('issueSaleBill') >= 0,
    schemeCode: p.schemeCode || '（无编号）',
    bk: require('../../utils/bookunits.js').SHORT[String(p.stockOwner || '')] || '',   // 问1123-11：账标（集采／本部，自营不带）
    customerName: CUSTN.custOf(p),
    // 切 ISO 串切出来的是 UTC，比北京时间早 8 小时；走 fmt 按 UTC+8 折算
    reviewBy: CUSTN.opLabel(p.reviewBy, p.customerName), rt: stampShort(p.reviewTime),   // 2026-09-23 待办 1.8
    // 业务经理与回款方式：导出前让库管再核一眼——这两项会印到提货申请单上，
    // 而回款方式还决定了这张单是不是挂着应收
    salesManager: p.salesLabel || p.salesManager || '',   // 2026-09-23 待办 1.10（D13）：显示「单位 · 姓名」（服务端给的 salesLabel）
    credit: require('../../utils/arpay.js').planIsCredit(p),
    payModeText: require('../../utils/arpay.js').planPayText(p),
    code: p.code || '', saleCode: p.saleCode || '',
    // 多车计划摊开的每张卡：第几车 / 共几车 / 本车车牌；actualRows 逐行带车牌，上传盖章单时按车筛规格。
    // 2026-09-11 审计：这几项服务端 qPlans 一直给，这里没带过来，wxml 的「第 N / M 车」和 openWb 按车筛都落空。
    multiCar: !!p.multiCar, carIndex: p.carIndex || 0, carTotal: p.carTotal || 0,
    truckNo: p.truckNo || '', actualRows: Array.isArray(p.actualRows) ? p.actualRows : [],
    exported: p.exported === true,
    // 走查 H4：标题原来永远是「审批通过」——批完之后要经历"待导出→待传出库单→待确认实发→待开结算"
    // 好几步，标题不动等于没告诉库管这单现在卡在哪。按进度算一个短语，配一个颜色点。
    // 2026-09-24 C6（清单 A4）：进度短语改用 state12 的说法（同出库单详情状态行）——原来「待确认实发」「待导出提货单」自成一套。
    // 判据照旧（这张卡是计划，进度跟着它的出库单走），只把字换成 state12.STATES 里对应那一态
    stage: (function () {
      const S12 = require('../../utils/state12.js').STATES;
      if (p.saleSettled) return { t: S12.completed, c: 'dg' };
      if (p.wbConfirmed) return { t: S12.settle_pending, c: 'dg' };
      if (p.wbDone) return { t: S12.keeper_confirm, c: 'da' };
      // 放行过的（领导/运维明确决定这一单不要盖章单）：下一步是开结算（state12 同口径到「待销售结算」）；放行本身另有标记（wbWaived）
      if (p.wbWaived) return { t: S12.settle_pending, c: 'dg' };
      if (p.exported) return { t: S12.wenxi_pending, c: 'da' };
      return { t: S12.keeper_export, c: 'da' };
    })(),
    et: mdOf(p.exportTime),
    // 库房盖章出库单：开单卡口和界面提示都看它
    wbDone: !!p.wbDone,
    wbWaived: !!p.wbWaived,   // 2026-09-20：放行过的要在提货页看得出来
    wbRequired: !!p.wbRequired,   // 没戳的老单本来就不卡，不给放行入口（免得留一条无意义的痕）
    wbConfirmed: !!p.wbConfirmed,
    // 一单几辆车就留几个口子（2026-09-02 用户定：「几车就留几个口子，才能形成闭环」）。
    // 哪辆传了、哪辆没传只认服务端的 wbMissing 这一份，前端不另算。
    // 原来这页传第一张就把整张计划当「已传」，第二辆第三辆永远传不上来。
    wbTrucks: p.wbTrucks || [],
    wbMissing: p.wbMissing || [],
    wbMulti: (p.wbTrucks || []).length > 1,
    wbCars: (p.wbTrucks || []).map(function (t) {
      return { truck: t, done: (p.wbMissing || []).indexOf(t) < 0 };
    }),
    wbMissText: (p.wbMissing || []).length && (p.wbTrucks || []).length > 1
      ? ('还差 ' + (p.wbMissing || []).join('、') + ' 这 ' + (p.wbMissing || []).length + ' 辆') : '',
    wbNo: p.wbNo || '',
    wbBy: p.wbBy || '',
    wbAt: mdOf(p.wbAt),
    saleSettled: !!p.saleSettled,
    // 规格②：闻喜库对这单提了重传申请（库管在卡上直接同意 / 不同意）
    retakeReq: p.retakeReq || null,
    // 闻喜库传来的照片（库管/业务经理可存到相册，2026-09-06）
    wxBills: Array.isArray(p.wxBills) ? p.wxBills : [],
    hasWxPhotos: (Array.isArray(p.wxBills) ? p.wxBills : []).some(function (b) { return (b.bill||[]).length || (b.stamp||[]).length || (b.head||[]).length || (b.tail||[]).length; }),
    saleSettleNo: p.saleSettleNo || '',
    // 上传面板用：默认带出计划吨数，库管照盖章单改
    wbRows: (p.rows || []).reduce(function (acc, r) {
      const sp = String(r.spec || '');
      if (!sp) return acc;
      const hit = acc.filter(function (x) { return x.spec === sp; })[0];
      if (hit) { hit.planW += Number(r.weight || 0); hit.wText = hit.planW.toFixed(3); return acc; }
      acc.push({
        spec: sp,
        disp: r.cat === '螺纹钢' ? specShort(sp) : (r.cat + ' ' + sp.replace(r.cat, '')),
        planW: Number(r.weight || 0), wText: Number(r.weight || 0).toFixed(3),
        pcText: '', chg: false,
        coil: r.cat === '盘螺' || isCoil(sp)   // 问139：盘螺不设件数
      });
      return acc;
    }, []),
    // 车辆按"辆"存，明细行只记归属哪辆：一车拉两个规格就是两行挂同一辆车。
    // 预填（2026-09-09 第 16/17 条）：计划里填过的、或业务经理批准后补的车/司机已经在出库单上，
    // 从 actualRows（逐行）/ carInfo（单头）/ truckNo（多车摊卡）生成车辆，库管只核不打。都没有才给空车。
    cars: renumberCars(prefillCars(p).cars),
    rows: (p.rows || []).map((r, ri) => ({
      spec: r.spec || '',
      disp: r.cat === '螺纹钢' ? ('螺纹钢 ' + specShort(r.spec)) : (r.cat + ' ' + String(r.spec || '').replace(r.cat, '')),
      grade: r.grade || '', weightType: r.weightType || '', reachDate: r.reachDate || '',
      // planW 是给装车算法用的数值；wText 是显示用的两位小数字符串。
      // 别只留 wText —— 2026-08-31 加自动分车时我读了 planW，这里没有这个字段，
      // 每一行的重量都成了 0，五行全塞进车一。静态检查看不出来，演习台当场红了。
      planW: Number(r.weight || 0),
      wText: Number(r.weight || 0).toFixed(3), car: prefillCars(p).rowCar[ri] || 0
    })),
    // 销售单的可编辑行：吨数默认取计划吨数、单价默认取计划单上库管填的客户报价，两个都能改。
    // **改的只是导出的那张纸，不动库里的单据**——单据要改走改单申请，账和纸分开才追得回来。
    saleRows: saleRowsOf(p),
    w: Number(p.totalWeight || 0).toFixed(3)   // 走查 C8
  };
}

const { go } = require('../../utils/go.js');   // 2026-09-23 待办 3.3：跳转兜底（全项目一份）

// 2026-09-24 C2 外壳（施工单 3-2 / 3-4 / 3-6，审核同意本岗保留原页、别岗挂模块）：slothost 按本机岗位此刻这个槽代表的逻辑页挂模块，本岗照原页跑
const slothost = require('../../utils/slothost.js');
const HOST = ['/pages/planexport/index', {'/pages/planapprove/index': 'approve', '/pages/salesplan/index': 'salesplan'}];
module.exports = function () { return {
  onBookChange() { this.load(); },   // 问1192：全站切换条换了所选账，本页重取
  data: {
    lite: false,
    draftBar: '', draftT: '', draftN: 0, undoBar: false,   // 2026-09-24 第 1-2 批 F4：「接着填 · HH:MM 存的，N 张」/「已清掉 · 撤销」
    capTons: TRUCK_CAP,   // 文案里的单车上限也取常量，别在 wxml 里写字面量（2026-09-18）
    // 全局动效字段，由 app.js 的 Page 包装统一喂（utils/motion.js）：
    // gx/gy = 光斑跟手机倾斜的位移（L7）
    gx: 0, gy: 0,

    // 这一页两个岗各看一半，判定用本地角色只管显示；服务端按 openid 认岗位，藏不藏都拦得住。
    // 这里不能在 data 里直接求值：data 是模块加载时算的，那会儿本地角色可能还没落地，
    // 而且运维切页签视图之后也不会跟着变。放 onShow 里每次进页重算。
    isKeeper: false, isSales: false, segK: false, canWaive: false,
    todayCells: [], todayOk: false, todayRow: null, greet: '',   // 10-06 wfk：库管首屏「今天要处理」（utils/todaycard.js）
    // 待办卡定位（2026-09-19）：locN>1 顶部吸顶「来自待办 N 笔」，focusCode 命中卡加 .todofocus 高亮
    locN: 0, focusCode: '',
    // 上传库房出库单：wbOpen 是展开的那张单的 _id
    aip: [],   // 问138 AI 主动提醒条（C）
    wbOpen: '', wbRows: [], wbPcs: true, wbW: '0.000', wbNo: '', wbTruck: '', wbDate: '',
    // 走查 H10：日期用日历选（上限今天）、多车车牌从本单还缺的那几辆里选，都不再手打
    maxDate: today(), wbTruckPick: [], wbTruckIdx: 0,
    // 规格②：过磅吨数按车填（一车过一次磅，天然是车级的数）
    wbWeigh: '', wbWeighText: '', wbWeighWarn: false, wbOver: '',
    wbFile: '', wbBusy: false, wbTip: '', wbWarn: '',
    ocr: {}, ocrSt: '', ocrTitle: '', ocrThumb: '', ocrCnt: {},
    loading: true, error: false, esShow: false, list: [], doneList: [], lockedList: [], busyId: '',
    // 销售单面板：saleOpen 是展开的那张单的 _id，saleRows 是当前在改的行
    saleOpen: '', saleRows: [], saleW: '0.000', saleAmt: '0.00', saleChg: false, salePdfBusy: false },

  // 从流水页「去开单」跳过来带 oid（出库单 _id）：加载完滚到那张卡（2026-09-11）
  okSign(text) {
    const c = this.selectComponent('#ok');
    if (c) c.play(text); else wx.showToast({ title: text, icon: 'success' });
  },
  // 2026-09-18 起这一页是 tabBar 页：switchTab 进来**不会再走 onLoad**。定位参数既认 URL
  // （老路径、分享进来），也认本地那把钥匙（list 页跳过来时放的），统一在 onShow 里取。
  // 2026-09-23 待办 3.3（规格-统一详情页模板 §六之二）：卡片最底「查看完整单据 ›」→ 详情页一页走到底（已出单落出库单，未出看计划版）。
  // navigateTo 保留本页，返回时滚动位置和展开态都还在（铁律二）；高频动作一步不变
  openFullDoc(e) {
    const id = e.currentTarget.dataset.id;
    if (!id) return;
    go('navigateTo', '/pages/detail/index?plan=' + id + '&from=planexport', { what: '单据详情', hard: true });
  },
  onLoad(opts) {
    this.setData({ lite: require('../../utils/lite.js').lite() });
    try { this.setData({ greet: require('../../utils/greet.js').greetOf(require('../../utils/role.js').getRole(), require('../../utils/user.js').getName()) }); } catch (e) {}   // 问112-L05：库管用全名、不加称谓
    wx.setNavigationBarTitle({ title: '提货' });   // 2026-09-24 C2 批 B（施工单 3-1 / 3-3 / 3-5、导航地图定稿标题）：标题由逻辑页自己设（外壳页 json 标题为空，挂在别的槽里也对）
    this._focusOid = (opts && opts.oid) || '';
    require('../../utils/todolocate.js').locateFromQuery('planexport', opts);   // 2026-09-23 待办 2.3：服务通知直达那一张
  },
  pickFocus() {
    if (this._focusOid) return;
    try {
      const k = wx.getStorageSync('planexportFocus');
      if (k) { this._focusOid = String(k); wx.removeStorageSync('planexportFocus'); }
    } catch (e) {}
  },
  focusCard() {
    const oid = this._focusOid;
    if (!oid) return;
    this._focusOid = '';
    const hit = (this.data.list || []).some(function (p) { return p.orderId === oid; });
    if (!hit) {
      wx.showToast({ title: '这单不在待开列表', icon: 'none' });
      return;
    }
    wx.nextTick(function () {
      wx.pageScrollTo({ selector: '#pc-' + oid, duration: 300 });
    });
  },

  onShow() {
    try { if (typeof this.getTabBar === 'function' && this.getTabBar()) this.getTabBar().refresh(); } catch (e) {}   // 问1096：底栏高亮放 onShow 第一句，后面任何一句抛错或提前 return 都不影响
    require('../../utils/route.js').restoreCtx(this, '/pages/planexport/index');   // 2026-10-04 乙组 E10：父页被重建时恢复筛选 / 滚动 / 定位（一次性钥匙）
    this.pickFocus();
    this._loc = takeLocate('planexport') || this._loc;   // 待办卡带来的这批单号，load 完再定位
    if (typeof this.getTabBar === 'function' && this.getTabBar()) this.getTabBar().refresh();
    // 放行盖章单只给领导/运维：和详情页那颗、和服务端同一个口径（2026-09-20）。
    // ★ 已知的一件事，别当 bug 去"修"：**领导有这个权限，但当前没有任何入口能走到这一页**
    //   —— `T.pickup` 在 ROLE_TABS 里只出现在 keeper 那一行。所以这颗近路实际只有运维用得上，
    //   领导走流水页 → 单据详情页那颗放行，那条路没断。
    //   **不许因此把这里收成 ['admin']**：权限归权限、可达性归可达性。
    //   把一个临时的导航事实写死进权限规则，哪天有人给领导补了一条路，那条权限就悄悄是错的，
    //   而且没人会想起来回头改。要给领导补近路得动 ROLE_TABS —— 那张表冻结，要马超本人点头。
    const _me = require('../../utils/user.js').peekMe() || {};
    this.setData({ isKeeper: isKeeper(), isSales: isSales(), segK: require('../../utils/role.js').getRole() === 'keeper',
                   canWaive: ['boss', 'admin'].indexOf(String(_me.role || '')) >= 0 });
    if (!live.fresh(this) || this._loc) {   // 2026-10-16 R14：15 秒内刚成功读过不重拉；其余已有数据时静默刷新（10-17 审核：带回程定位钥匙时照拉，d462）
      dropCache();   // 退出再进一定拿新数据，别吃 12 秒读缓存
      this.load(null, { silent: true });
    }
    this.loadToday();
    live.stop(this._live);
    this._live = live.start((o) => this.load(null, o));
  },
  onHide() { this.saveDraft(); live.stop(this._live); this._live = null; },   // 2026-09-24 第 1-2 批 F4：切出去存草稿
  onUnload() { this.saveDraft(); live.stop(this._live); this._live = null; },
  // 2026-09-28 C3 验收（审核定）：focusCode 只在用户主动刷新时清（下拉刷新、点重试、点「看全部」）；onShow 自动重载、轮询、办完刷新都不清
  onPullDownRefresh() { this.setData({ focusCode: '' }); dropCache(); this.load(() => wx.stopPullDownRefresh()); },

  x88Ask() { require.async('../aiask/x088_carry.js').then(m => m.goAsk('export', { msg: '导出读取失败', plan: '导出页', step: '读取', error: '加载失败' })).catch(e => { console.error('[问1094] 加载问 AI 带入模块失败', e); try { wx.showToast({ title: '没能打开问 AI，请重试', icon: 'none', duration: 2500 }); } catch (_) { /* 提示失败不挡主流程 */ } }); },   // 问1094-02：aiask 是分包，同步 require 真机会整页脚本加载失败   // 问088 L360
  retry() { this.setData({ focusCode: '' }); this.load(); },
  // 问138 C：库管提货页——明日已批计划吨数超出该规格在库（服务端在卡上挂 tmr，口径见 cloudfunctions/api tmrShortMark）；闸与取数失败处理见 utils/aiproactive.js
  aipPickup(plans) {
    const AIP = require('../../utils/aiproactive.js'), now = Date.now();
    AIP.present(this, 'aip', ['keeper'], () => [AIP.buildC(plans, now)]);
  },
  onAip(e) {
    const it = (e.detail && e.detail.item) || {};
    if (!it.ref) return;
    this.setData({ focusCode: it.ref });
    wx.nextTick(function () { wx.pageScrollTo({ selector: '.todofocus-wrap', duration: 300 }); });
  },
  load(cb, opts) {
    const seq = this._loadSeq = (this._loadSeq || 0) + 1;
    const q = live.quiet(this, opts);   // 2026-10-16 R14：已有数据时静默，失败保留旧列表、不弹窗
    Promise.all([
      call('qPlans', { status: 'approved' }),
      call('qPlans', { status: 'locked' })
    ]).then(([list, lockedRaw]) => {
      if (seq !== this._loadSeq) { cb && cb(); return; }
      if (!Array.isArray(list) || !Array.isArray(lockedRaw)) throw new Error('提货列表没读完整，请重试');
      // 2026-09-23 返修 B1 补（用户：输完车牌去点电话，车牌没了；输身份证时电话又没了）：
      // 30 秒轮询 / 别处改单触发的 load 会把整份 list / lockedList 换成服务端的——没保存的格子被冲掉。
      // live.touch 只护 2 分钟，停下来问司机要身份证超过 2 分钟照样冲。改成**按有没有没保存的改动护**，不按时间：
      // 有改动的卡保留本地正在编辑的部分（锁价卡的车辆四项；提货卡的车辆和行分配），其余照常实时刷新；保存成功才清。
      const dirty = this._dirty || {};
      const oldE = {}, oldL = {};
      (this.data.list || []).forEach(p => { oldE[p._id] = p; });
      (this.data.lockedList || []).forEach(p => { oldL[p._id] = p; });
      // 2026-09-24 第 1-2 批 F4：第一次取到列表时，把上次没保存的车辆那几格接回来（走上面同一套「有改动的卡保留本地」），顶上出恢复条
      // 2026-09-24 返修 6（审核 5a-6）：记下服务端下发的司机电话、证件号（打码值、全号），存草稿时这些不进本地；恢复时没存的格按服务端当前值补回
      const fmtE = (list || []).map(fmtPlan), fmtL = (lockedRaw || []).map(fmtLock);
      this._srvPii = srvPiiOf(fmtE, fmtL);
      if (!this._pkRestored) {
        this._pkRestored = true;
        const pk = draft.load('pickup');
        let n = 0;
        if (pk) {
          Object.keys(pk.E || {}).forEach(id => { const sp = fmtE.find(x => x._id === id); if (sp) { dirty['E' + id] = true; oldE[id] = Object.assign({}, oldE[id] || {}, pk.E[id], { cars: mergePii(sp.cars, pk.E[id].cars) }); n++; } });
          Object.keys(pk.L || {}).forEach(id => { const sp = fmtL.find(x => x._id === id); if (sp) { dirty['L' + id] = true; oldL[id] = Object.assign({}, oldL[id] || {}, pk.L[id], { trucks: mergePii(sp.trucks, pk.L[id].trucks) }); n++; } });
          this._dirty = dirty;
        }
        if (n) this.setData({ draftBar: '继续填写　' + hhmm(draft.savedAt('pickup')) + ' 存的，' + n + ' 张', draftT: hhmm(draft.savedAt('pickup')), draftN: n, undoBar: false });
      }
      const all = fmtE.map(p => (dirty['E' + p._id] && oldE[p._id]) ? Object.assign({}, p, { cars: oldE[p._id].cars, rows: oldE[p._id].rows }) : p);
      if (!Object.keys(dirty).some(k => k.charAt(0) === 'E')) this._pasted = {};
      this.setData({ lockedList: fmtL.map(p => (dirty['L' + p._id] && oldL[p._id]) ? Object.assign({}, p, { trucks: oldL[p._id].trucks }) : p) });
      // 分组按「这张计划走到哪一步」，不按「导没导出」（2026-08-30 巡检抓到的断链）。
      // 原来 list=未导出、doneList=已导出，而上传盖章单和开结算单**都发生在导出之后**——
      // 库管一点「确认导出」，这张计划就挪进 doneList，上传出库单的整块界面跟着消失，
      // 盖章单再也传不进来，业务经理那半永远显示「还没传」，一张结算单都开不出来。
      // 现在只有开完销售结算单才算走完，进「已完成」。
      // locN 跟着列表一起复位（2026-09-20）：这里是**无条件回填全量**，
      // 而待办筛选的 _loc 在 applyTodoLocate:452 就消费掉了——不复位的话，列表已经是全量、
      // 顶上「来自待办 N 笔」还挂着，**界面在说谎**：用户以为自己看的是筛过的那几笔。
      // 紧接着的 applyTodoLocate() 若有新的 _loc，会把它们再设回去，所以不会误伤真正的定位。
      // focusCode 不在这里清（2026-09-28 C3 验收收窄）：onShow 自动重载不清，只在下拉刷新、重试、「看全部」清。
      live.ok(this);
      this.setData({
        loading: false, error: false,
        list: all.filter(p => !p.saleSettled),
        doneList: all.filter(p => p.saleSettled).slice(0, 10),
        locN: 0
      });
      this.focusCard();
      this.applyTodoLocate();
      this._todayRow();
      this.aipPickup(list);   // 问138 C
      cb && cb();
    }).catch(err => {
      if (seq === this._loadSeq) { if (q) this.setData({ loading: false }); else { this.setData({ loading: false, error: true }); alert('读取失败', err); } }
      cb && cb();
    });   // 走查 V8
  },

  // 待办卡定位（2026-09-19）：卡上的单号既可能是计划号（schemeCode）也可能是提货单号（order.code），
  // 两个字段都比。n===1 滚到那张 + 高亮；n>1 筛成只剩这几笔 + 顶部 <todobar> 出口。
  applyTodoLocate() {
    const loc = this._loc;
    if (!loc) return;
    this._loc = null;
    const set = {};
    loc.codes.forEach(function (c) { set[c] = 1; });
    const hit = function (p) { return !!(set[p.schemeCode] || set[p.code]); };
    // 只认在办的两段（已锁待提 + 提货在办）；「已开销售结算单」是完成态，待办不会指向它。
    const list = this.data.list || [], locked = this.data.lockedList || [];
    const matched = list.filter(hit).length + locked.filter(hit).length;
    if (!matched) { wx.showToast({ title: '这几笔已不在待办列表（可能已处理）', icon: 'none' }); return; }
    if (loc.n > 1) {
      // 筛成只剩这几笔：两段各自过滤，已完成段收起（顶部 todobar 的「看全部」再拉回全量）
      this.setData({ list: list.filter(hit), lockedList: locked.filter(hit), doneList: [], locN: matched, focusCode: '' });
    } else {
      // n===1：命中那张卡外层包了 .todofocus-wrap（全页唯一），滚过去，高亮 3.2s 一条 CSS 动画自动淡完
      this.setData({ focusCode: loc.codes[0], locN: 0 });
      wx.nextTick(function () { wx.pageScrollTo({ selector: '.todofocus-wrap', duration: 300 }); });
      const one = list.filter(hit).concat(locked.filter(hit))[0];
      require('../../utils/todolocate.js').openAfterFocus('planexport', loc, loc.codes[0], one && '/pages/detail/index?plan=' + one._id + '&from=planexport');   // C3
    }
  },
  // 「看全部」：撤筛选、清高亮，重新拉全量（load 里 _loc 已空，不会再筛）
  // ── 10-06 wfk（定稿 各岗首屏化 / 送用户-库管出入库A）：库管首屏两格（qTodo mine 实际有的项），点格只看该类，行取第一张待导出 ──
  loadToday() {
    if (!this.data.segK) return;
    call('qTodo', require('../../utils/role.js').todoArg()).then(d => {
      this.setData({ todayCells: TC.cellsOf('planexport', (d && d.mine) || []), todayOk: true });
      this._todayRow();
    }).catch(() => {});
  },
  _todayRow() {
    if (!this.data.segK) return;
    const ls = this.data.list || [];
    let p = ls.find(x => !x.exported), tag = '待导出';
    if (!p) { p = ls.find(x => x.wbDone && !x.wbConfirmed); tag = '待确认'; }
    this.setData({ todayRow: p ? { title: (p.code || p.schemeCode) + '　' + p.w + ' 吨', sub: p.customerName || '', tag: tag, code: p.schemeCode || p.code } : null });
  },
  onTodayCell(e) {
    const c = (this.data.todayCells || [])[Number(e.detail && e.detail.i)];
    if (!c) return;
    if (c.go !== 'planexport') { require('../../utils/todonav.js').goTodo(c.go, TC.dsOf(c)); return; }
    const codes = (c.src.items || []).map(x => x && x.code).filter(Boolean);
    if (!codes.length) return;
    this._loc = { codes: codes, n: codes.length };
    this.applyTodoLocate();
  },
  onTodayRow() {
    const r = this.data.todayRow;
    if (!r || !r.code) return;
    this.setData({ focusCode: r.code });
    wx.nextTick(function () { wx.pageScrollTo({ selector: '.todofocus-wrap', duration: 300 }); });
  },
  locAll() { this.setData({ locN: 0, focusCode: '' }); this.load(); },
  // 返修 B1 补：记下 / 清掉「这张卡有没保存的改动」（kind：E 提货卡、L 锁价卡；idx 是列表下标，清用 id）。只有保存成功才清
  _markDirty(kind, idx) {
    const p = (kind === 'L' ? this.data.lockedList : this.data.list)[idx];
    if (!p) return;
    this._dirty = this._dirty || {};
    this._dOwner = draft.keyOf('pickup');   /*D1460-GUARD*/
    this._dirty[kind + p._id] = true;
    // 2026-09-24 第 1-2 批 F4：动手改了——收起恢复条，停 1 秒存草稿
    if (this.data.draftBar) this.setData({ draftBar: '' });
    if (this._dt) clearTimeout(this._dt);
    this._dt = setTimeout(this.saveDraft.bind(this), 1000);
  },
  _clearDirty(kind, id) { if (this._dirty) delete this._dirty[kind + id]; this.saveDraft(); },   // 保存成功：这张卡从草稿里拿掉
  // 2026-09-24 第 1-2 批 F4：只存还没保存的那几张卡的车辆那几格（提货卡 cars / rows，锁价卡 trucks）；一张都没有就删草稿
  saveDraft() {
    if (this._dOwner && this._dOwner !== draft.keyOf('pickup')) return;   // 改的时候是谁的身份，才存给谁（定时器到点身份已换就不存）   /*D1460-GUARD*/
    const dirty = this._dirty || {}, out = { E: {}, L: {} };
    let n = 0;
    const sv = this._srvPii || {};   // 2026-09-24 返修 6：服务端下发的电话、证件号不进草稿（手输的照存）
    (this.data.list || []).forEach(p => { if (dirty['E' + p._id]) { out.E[p._id] = { cars: stripPii(p.cars, sv['E' + p._id]), rows: p.rows }; n++; } });
    (this.data.lockedList || []).forEach(p => { if (dirty['L' + p._id]) { out.L[p._id] = { trucks: stripPii(p.trucks, sv['L' + p._id]) }; n++; } });
    if (n) draft.save('pickup', out); else draft.clear('pickup');
  },
  // 「清掉」：没保存的改动全丢，按服务端重取；不二次确认，3 秒内可撤销
  draftClear() {
    if (this._dt) { clearTimeout(this._dt); this._dt = null; }
    this._pkSnap = draft.load('pickup');
    draft.clear('pickup');
    this._dirty = {};
    this.setData({ draftBar: '', undoBar: true });
    if (this._undoT) clearTimeout(this._undoT);
    this._undoT = setTimeout(() => { this._pkSnap = null; this._undoT = null; this.setData({ undoBar: false }); }, 3000);
    this.load();
  },
  undoClear() {
    if (!this._pkSnap) return;
    if (this._undoT) { clearTimeout(this._undoT); this._undoT = null; }
    draft.save('pickup', this._pkSnap); this._pkSnap = null;
    this._pkRestored = false;   // 下一次取列表时按草稿接回
    this.setData({ undoBar: false });
    this.load();
  },
  // 切页签：没保存的车辆那几格先存成草稿再走（回来接着填），不拦
  canLeave() { this.saveDraft(); return true; },
  goSeg() { this.saveDraft(); require('../../utils/go.js').goTab('/pages/add/index'); },   // 2026-10-04 出入库分段：提货→入库

  // 锁价单补司机（业务经理）：改一格存一格，点保存再交服务端 fillLockTrucks
  // 2026-09-23 返修 B1（用户真机报：锁价补司机输不进去，得输一栏保存一次）：
  // 原来四项都只挂 bindblur——键盘弹着直接点「保存」，tap 先于 blur，正在输的那一栏丢；失焦时又整份重设 lockedList，别的框整块重渲。
  // 改成边输边按路径只存这一格；同时告诉 30 秒轮询「正在填」，别把没保存的冲掉（同开单表 live.touch）。
  onLockInput(e) {
    const li = Number(e.currentTarget.dataset.li), ti = Number(e.currentTarget.dataset.ti), f = e.currentTarget.dataset.f;
    if (!this.data.lockedList[li] || !this.data.lockedList[li].trucks[ti]) return;
    live.touch();
    this._markDirty('L', li);   // 返修 B1 补
    this.setData({ ['lockedList[' + li + '].trucks[' + ti + '].' + f]: String(e.detail.value || '') });
    // 2026-09-23 待办 5.3：车牌输完整后给「这辆车上次」的建议，点「带入」才填司机和电话
    if (f === 'truckNo') require('../../utils/truckhint.js').fetch('lk' + li + '_' + ti, e.detail.value, h => {
      if (this.data.lockedList[li] && this.data.lockedList[li].trucks[ti]) this.setData({ ['lockedList[' + li + '].trucks[' + ti + '].hint']: h });
    });
  },
  useLockHint(e) {
    // 2026-09-23 返修 B2 追加（用户真机：候选一个都点不上）：改 touchstart 选中——早于输入框失焦和页面回弹，选完主动收键盘
    if (wx.hideKeyboard) wx.hideKeyboard();
    const li = Number(e.currentTarget.dataset.li), ti = Number(e.currentTarget.dataset.ti);
    const t = this.data.lockedList[li] && this.data.lockedList[li].trucks[ti];
    const h = t && t.hint;
    if (!h) return;
    const base = 'lockedList[' + li + '].trucks[' + ti + '].';
    const d = { [base + 'hint']: null };
    if (h.driver) d[base + 'driver'] = h.driver;
    if (h.phone) d[base + 'driverPhone'] = h.phone;
    live.touch();
    this._markDirty('L', li);
    this.setData(d);
  },
  saveLockTrucks(e) {
    const li = Number(e.currentTarget.dataset.li);
    const p = this.data.lockedList[li];
    if (!p || this.data.busyId) return;
    if (wx.hideKeyboard) wx.hideKeyboard();
    const trucks = (p.trucks || []).map(t => Object.assign({}, t, { truckNo: String(t.truckNo || '').trim(), driver: String(t.driver || '').trim(),
      driverPhone: String(t.driverPhone || '').trim(), driverIdNo: String(t.driverIdNo || '').trim() }));
    this.setData({ busyId: p._id });
    submitFlow('fillLockTrucks', { planId: p._id, trucks: trucks }).then(d => {
      this.setData({ busyId: '' });
      this._clearDirty('L', p._id);   // 保存成功：以服务端为准
      const miss = (d && d.missing) || [];
      wx.showToast({ title: miss.length ? '已保存，还缺 ' + miss.length + ' 项' : '司机车牌已补齐', icon: 'none' });
      this.load();
    }).catch(err => { this.setData({ busyId: '' }); alert('保存失败', err); });
  },

  // 锁货 → 去提货：转入正常提货流程，锁的价带进结算。2026-09-23 C1 返修：走 utils/planActs.js 同一份，叫法统一「去提货」
  issuePickup(e) {
    const id = e.currentTarget.dataset.id;
    if (!id || this.data.busyId) return;
    // 缺司机车牌时按钮只是变灰、点了照样会走到服务端被拒——这里先拦住、说清楚
    const lp = (this.data.lockedList || []).filter(x => x._id === id)[0];
    if (lp && lp.missing) { wx.showToast({ title: '先在上面补齐司机车牌并保存', icon: 'none' }); return; }
    PA.issuePickup({ _id: id, schemeCode: (lp && (lp.schemeCode || lp.code)) || '' }, PA.hostOf(this));
  },


  // 库管确认出库单（2026-09-06 库管确认闸）：传齐后库管核对无误 → 转业务经理开结算
  confirmBill(e) {
    const id = e.currentTarget.dataset.id;
    if (!id || this.data.busyId) return;
    this.setData({ busyId: id });
    modal({
      title: '确认无误', content: '这单实发与盖章单核对无误？确认后转业务经理开结算。', confirmText: '确认无误',
      success: m => {
        if (!m.confirm) { this.setData({ busyId: '' }); return; }
        this.setData({ busyId: id });
        wx.showLoading({ title: '处理中', mask: true });
        const it0 = (this.data.list || []).filter(x => x && x._id === id)[0] || {};
        askNotice().then(() => submitFlow('keeperConfirmBill', { id: id })).then(() => {
          wx.hideLoading(); this.setData({ busyId: '' });
          this.okSign(require('../../utils/stview.js').doneLine('已确认', it0.code || it0.schemeCode || '', 'order', { mode: 'out', exported: true, wbConfirmed: true }));   // 2026-09-24 F11 话术（设计复核 202，审核定）④
          this.load();
        }).catch(err => { wx.hideLoading(); this.setData({ busyId: '' }); alert('确认失败', err); });
      },
      fail: () => this.setData({ busyId: '' })
    });
  },

  onField(e) {
    const i = Number(e.currentTarget.dataset.i);
    const c = Number(e.currentTarget.dataset.c);
    const f = e.currentTarget.dataset.f;
    // 2026-09-23 待办 返修 B1 补（tapfuzz 抓到）：路径是拼出来的——下标不是这张卡上真有的车、格子名不是字符串，
    // 就会写出 list[0].cars[NaN].x，把 cars 从数组冲成对象，下一下「加车」崩
    const p0 = this.data.list[i];
    if (!p0 || !Array.isArray(p0.cars) || !(c >= 0 && c < p0.cars.length && c === Math.floor(c)) || typeof f !== 'string' || !/^\w+$/.test(f)) return;
    live.touch();   // 2026-09-23 返修 B1：边输边存（原来 bindblur，键盘弹着点「确认导出」会丢正在输的那一格），轮询别冲掉
    this._markDirty('E', i);   // 2026-09-23 返修 B1 补：这张卡有没保存的改动，刷新别冲掉
    this.setData({ ['list[' + i + '].cars[' + c + '].' + f]: String(e.detail.value || '').trim() });
  },

  // 把客户/司机发来的一整段话粘进来，自动拆成一辆或几辆车；拆错了下面逐格随手改
  onPaste(e) {
    const i = Number(e.currentTarget.dataset.i);
    const p = this.data.list[i];
    if (!p) return;
    const txt = String(e.detail.value || '');
    // 光标进出粘贴栏会再触发一次 blur，原样重解析会把手工改过的格子又冲掉
    this._pasted = this._pasted || {};
    if (this._pasted[p._id] === txt) return;
    const gs = parseDriverList(txt);
    if (!gs.length) return;
    this._pasted[p._id] = txt;

    // **合并，不是替换**（2026-08-31 用户报「填了两个司机只显示一个」）。
    // 原来每次粘贴都拿这一次的解析结果整个盖掉 cars：先粘车一、再粘车二，
    // 车一就没了。库管本来就是一辆一辆问来的，一次粘一段是常态。
    // 按车牌认同一辆：同车牌的补齐空格子（新粘的更全就用新的），没见过的追加。
    const cur = (p.cars || []).slice();
    gs.forEach(function (g) {
      const hit = cur.filter(function (c) { return c.truck && c.truck === g.truck; })[0];
      if (hit) {
        ['driver', 'driverPhone', 'driverIdNo'].forEach(function (f) { if (g[f]) hit[f] = g[f]; });
      } else {
        // 之前「增列车辆」加出来的空车位先用掉，别又多出一辆空的
        const blank = cur.filter(function (c) { return !c.truck && !c.driver && !c.driverPhone; })[0];
        if (blank) Object.assign(blank, g); else cur.push(Object.assign(blankCar(), g));
      }
    });
    const r1 = reflow(cur, p.rows || []);
    this._markDirty('E', i);   // 2026-09-23 返修 B1 补：这张卡有没保存的改动，刷新别冲掉
    this.setData({ ['list[' + i + '].cars']: r1.cars, ['list[' + i + '].rows']: r1.rows });
    // 认出几组、还差几辆，明说。原来粘完什么都不提示：三辆车只认出一辆时，
    // 界面看着就是「填了一个、另外两个是空的」，人不知道是自己没粘全还是系统没认出来。
    const need = (r1.cars || []).length;
    const done = (r1.cars || []).filter(function (c) { return c.truck && c.driver; }).length;
    wx.showToast({
      icon: 'none',
      duration: done >= need ? 1500 : 3000,
      title: done >= need
        ? ('认出 ' + gs.length + ' 组，' + need + ' 辆车都齐了')
        : ('认出 ' + gs.length + ' 组，还差 ' + (need - done) + ' 辆。没认出来的多半是车牌写法特别，可以再粘一次或手填')
    });
  },

  // 存闻喜库照片到相册：弹出选存哪一种（或全部），处理相册授权。库管、业务经理都能用（2026-09-06）
  savePhotos(e) {
    const pi = Number(e.currentTarget.dataset.i);
    const p = this.data.list[pi]; if (!p) return;
    const g = { bill: [], stamp: [], head: [], tail: [] };
    (p.wxBills || []).forEach(function (b) {
      ['bill', 'stamp', 'head', 'tail'].forEach(function (k) { g[k] = g[k].concat(b[k] || []); });
    });
    saveGroups([
      { label: '盖章提货单', files: g.bill },
      { label: '盖章出库单', files: g.stamp },
      { label: '车头照片', files: g.head },
      { label: '车尾照片', files: g.tail }
    ]);
  },
  pickCar(e) {
    const i = Number(e.currentTarget.dataset.i);
    const r = Number(e.currentTarget.dataset.r);
    const c = Number(e.currentTarget.dataset.c);
    const p = this.data.list[i];
    if (!p) return;
    const rows = (p.rows || []).map(function (x, ri) {
      return ri === r ? Object.assign({}, x, { car: c }) : x;
    });
    // 手工挪一行，车头那两个数得跟着变，否则界面上写的载重是上一次的
    this._markDirty('E', i);   // 2026-09-23 返修 B1 补：这张卡有没保存的改动，刷新别冲掉
    this.setData({ ['list[' + i + '].rows']: rows,
                   ['list[' + i + '].cars']: carStat(p.cars || [], rows) });
  },

  addCar(e) {
    const i = Number(e.currentTarget.dataset.i);
    const p = this.data.list[i];
    if (!p || (p.cars || []).length >= 10) return;
    this._markDirty('E', i);   // 2026-09-23 返修 B1 补：这张卡有没保存的改动，刷新别冲掉
    this.setData({ ['list[' + i + '].cars']:
      carStat(renumberCars((p.cars || []).concat([blankCar()])), p.rows || []) });
  },

  delCar(e) {
    const i = Number(e.currentTarget.dataset.i);
    const c = Number(e.currentTarget.dataset.c);
    const p = this.data.list[i];
    if (!p || (p.cars || []).length <= 1) return;
    const cars = renumberCars((p.cars || []).filter((x, j) => j !== c));
    const rows = (p.rows || []).map(r => {
      let k = Number(r.car || 0);
      if (k === c) k = 0; else if (k > c) k -= 1;
      return Object.assign({}, r, { car: k });
    });
    this._markDirty('E', i);   // 2026-09-23 返修 B1 补：这张卡有没保存的改动，刷新别冲掉
    this.setData({ ['list[' + i + '].cars']: carStat(cars, rows), ['list[' + i + '].rows']: rows });
  },

  // 业务经理批准后补司机车牌（2026-09-09 第 15 条）：只写进出库单，不导出；库管进来看到的就是填好的
  saveTrucks(e) {
    const i = Number(e.currentTarget.dataset.i);
    const p = this.data.list[i];
    if (!p || this.data.busyId) return;
    const cars = p.cars || [];
    const prows = p.rows || [];
    const rows = prows.map(r => {
      const c = cars[Math.min(Number(r.car || 0), cars.length - 1)] || {};
      return { truck: c.truck || '', driver: c.driver || '', driverPhone: c.driverPhone || '', driverIdNo: c.driverIdNo || '' };
    });
    if (!rows.some(r => r.truck || r.driver || r.driverPhone || r.driverIdNo)) { wx.showToast({ title: '请填写车辆信息', icon: 'none' }); return; }
    this.setData({ busyId: p._id });
    askNotice().then(() => submitFlow('savePlanTrucks', { id: p._id, rows: rows }))
      .then(() => { this.setData({ busyId: '' }); this._clearDirty('E', p._id); this.okSign('司机信息已保存'); this.load(); })
      .catch(err => { this.setData({ busyId: '' }); alert('保存失败', err); });
  },

  // 确认无误：逐行落车辆与司机 + 标记已导出 + 导出提货申请单
  confirmExport(e) {
    const i = Number(e.currentTarget.dataset.i);
    const p = this.data.list[i];
    if (!p || this.data.busyId) return;
    const cars = p.cars || [];
    const prows = p.rows || [];
    // 车牌 / 司机 / 电话 / 证件号是提货申请单上逐行必须有的四样，计划表里没有，只能在这一步补。
    // 缺了就别导——导出去一张没车没司机的单子，等于白导。只校验真正被用到的车。
    //
    // 证件号 2026-08-31 补进必填：原来只查前三样，而识别规则又只认 18 位，
    // 于是粘进来一个 17 位的证件号会被静默丢掉、导出的单子上那一栏是空的，
    // 一路到库房才发现。少查一样，就等于给静默失败留了个洞。
    const used = {};
    prows.forEach(r => { used[Math.min(Number(r.car || 0), cars.length - 1)] = 1; });
    const miss = [], badId = [];
    Object.keys(used).forEach(k => {
      const c = cars[Number(k)] || {};
      const m = [];
      if (!c.truck) m.push('车牌');
      if (!c.driver) m.push('司机');
      if (!c.driverPhone) m.push('电话');
      if (!c.driverIdNo) m.push('证件号');
      if (m.length) miss.push((cars.length > 1 ? c.name + '：' : '') + m.join('、'));
      else if (!IDNO_RE.test(String(c.driverIdNo))) {
        badId.push((cars.length > 1 ? c.name + '：' : '') + c.driverIdNo);
      }
    });
    if (miss.length) {
      modal({ title: '信息尚缺', showCancel: false,
        content: miss.join('\n') + '\n补齐后再导出。' });   // 多车逐行，不把数串成一段
      return;
    }
    const go = () => {
      const rows = prows.map(r => {
        const c = cars[Math.min(Number(r.car || 0), cars.length - 1)] || {};
        return { truck: c.truck, driver: c.driver, driverPhone: c.driverPhone, driverIdNo: c.driverIdNo };
      });
      this.setData({ busyId: p._id });
      askNotice().then(() => submitFlow('markPlanExported', { id: p._id, rows: rows, seenRev: Number(p.rev) || 0 }))   // 2026-09-24 第 1-2 批 F12：回传所见版本；老单没 rev 按 0 传（undefined 会被序列化丢掉，服务端当成没带版本拒）
        .then(() => {
          this.setData({ busyId: '' });
          this._clearDirty('E', p._id);
          this.load();
          // ⑪ 单据描出来 + 盖章。整条流程里最有仪式感的一步：单子出来了、可以去拉货了。
          // 它演 2.4 秒，比通用对勾长，但这一步一天最多做几次，值得。
          // 组件自带收场，这儿不用管什么时候关。
          const es = this.selectComponent('#es');
          // 走查 W37：动画播放期间把 textarea 藏起来，原生组件会穿到动画上面
          if (es) { this.setData({ esShow: true }); es.play({ text: '提货申请单已导出', cells: [{ k: '车数', v: cars.length, u: '车' }, { k: '吨数', v: p.w, u: '吨' }] }, () => this.setData({ esShow: false })); }
          return exportXls({ type: 'outbill', orderId: p.orderId });
        })
        .catch(err => {
          this.setData({ busyId: '' });
          // 09-29 派活②：被「刚被改过」拒→取最新版，已填车辆照留（dirty）
          if (err && !err.unknown && /刚被改过/.test(err.message)) {
            (this._dirty = this._dirty || {})['E' + p._id] = true;
            dropCache();
            this.load(() => modal({ title: '已更新到最新版', content: '请再点一次导出', showCancel: false }));
            return;
          }
          alert('操作失败', err, { form: true });
        });
    };
    // 位数不对不硬拦——万一真有特殊证件——但必须让人看一眼再决定。
    if (badId.length) {
      this.setData({ busyId: p._id });
      modal({
        title: '证件号位数不对',
        content: badId.join('\n') + '\n身份证号应为 18 位，请核对。' +
                 '这一栏要印到发给库房的提货申请单上，司机凭它提货。核对原件后再导。',
        confirmText: '仍要导出', cancelText: '回去改',
        success: m => { if (m.confirm) go(); else this.setData({ busyId: '' }); },
        fail: () => this.setData({ busyId: '' })
      });
      return;
    }
    go();
  },

  exportOut(e) {
    const p = this.pick(e); if (!p) return;
    exportXls({ type: 'outbill', orderId: p.orderId });
  },
  // 点「导出销售单」先展开面板改数，不直接导——吨数和单价十有八九要动一动
  // ---------- 库房盖章出库单（库管）----------
  //
  // 顺序：展开 → 拍照/传图 → 识别预填 → 库管照纸核一遍、要改就改 → 确认上传。
  // 识别只做预填，最后按哪个数走是库管点的头——跟销项票、定价单那两处一个规矩。

  // 就地放行：弹同一个框（原因已预填）、确认、**这张卡当场变成「待销售结算」（带放行标记），不跳页**
  waiveWbHere(e) {
    const p = this.data.list[Number(e.currentTarget.dataset.i)];
    if (!p || !p.orderId) return;
    const that = this;
    wx.showModal({
      title: '确认放行', editable: true, content: WAIVE_WHY,
      // 2026-09-23 占位字统一（§85-3）：本文件 placeholder 只写字段名，不写举例 / 样例值 / 必填选填 / 规则说明
      placeholderText: '放行原因',
      confirmText: '放行',
      success(m) {
        if (!m.confirm) return;
        const why = String(m.content || '').trim();
        if (why.length < 2) { wx.showToast({ title: '写一句为什么放行', icon: 'none' }); return; }
        if (that.data.busyId) return;   // 防连点：本页别的写动作还在路上
        that.setData({ busyId: p._id });
        wx.showLoading({ title: '处理中', mask: true });
        submitFlow('waiveWb', { id: p.orderId, why: why })
          .then(() => {
            that.setData({ busyId: '' });
            wx.hideLoading();
            dropCache();
            wx.showToast({ title: '已放行', icon: 'success' });
            that.load();     // 原地刷新这一页，卡自己变成「待销售结算」（带放行标记）
          })
          .catch(err => { that.setData({ busyId: '' }); wx.hideLoading(); alert('没能放行', err); });
      }
    });
  },

  openWb(e) {
    const p = this.data.list[Number(e.currentTarget.dataset.i)];
    if (!p) return;
    if (this.data.wbOpen === p._id) { this.setData({ wbOpen: '' }); return; }
    // 多车单默认落到还没传的第一辆，不然第二张会盖掉第一张
    const truck = (p.wbMissing && p.wbMissing[0]) || (p.cars && p.cars[0] && p.cars[0].truck) || '';
    // 多车单：这张盖章单只列本车拉的规格。服务端 actualRows 带了行级车牌，按它筛；
    // 一行都对不上（老单只在单头写「等 N 车」）才退回整单。不筛的话别的车的规格也得填数，
    // 服务端现在会拒，以前则是按规格累加、吨数翻倍。
    let rows = JSON.parse(JSON.stringify(p.wbRows || []));
    if (p.wbMulti && truck) {
      const own = {};
      (p.actualRows || []).forEach(function (r) { if (r && r.truck === truck) own[r.spec] = 1; });
      if (Object.keys(own).length) rows = rows.filter(function (x) { return own[x.spec]; });
    }
    this._aiRule = null; this._aiAdopted = [];
    this.setData({
      wbOpen: p._id, saleOpen: '',
      wbRows: rows, wbPcs: rows.some(function (x) { return !x.coil; }),
      wbNo: '', wbTruck: truck, wbDate: '',
      // 还没传的车排在前面（多车单默认落到第一辆没传的），传过的也留着——重传时选得到
      wbTruckPick: (p.wbMissing && p.wbMissing.length ? p.wbMissing : []).concat(
        (p.wbTrucks || []).filter(function (t) { return (p.wbMissing || []).indexOf(t) < 0; })),
      wbTruckIdx: 0, maxDate: today(), wbWeigh: '', wbWeighText: '', wbWeighWarn: false,
      wbFile: '', wbTip: '', wbWarn: '', wbBusy: false,
      ocr: {}, ocrSt: '', ocrCnt: {}, ocrThumb: ''
    });
    this.sumWb();
  },

  onWbDate(e) { this.setData({ wbDate: String(e.detail.value || '') }, () => this._ocrWbEdit('shipDate', this.data.wbDate)); },
  onWbTruckPick(e) {
    const i = Number(e.detail.value) || 0;
    this.setData({ wbTruckIdx: i, wbTruck: this.data.wbTruckPick[i] || '' }, () => this._ocrWbEdit('truck', this.data.wbTruck));
  },

  sumWb() {
    const rows = this.data.wbRows || [];
    const w = rows.reduce(function (a, r) { return a + (Number(r.wText) || 0); }, 0);
    // 跟计划吨数比一比：实发跟计划本来就可能不一样，不拦，但差得多要让人看见
    const planW = rows.reduce(function (a, r) { return a + Number(r.planW || 0); }, 0);
    let warn = '';
    if (planW > 0 && w > 0) {
      const d = w - planW, pct = Math.abs(d) / planW * 100;
      if (pct > 5) {
        warn = '实发比计划' + (d > 0 ? '多 ' : '少 ') + Math.abs(d).toFixed(3) + ' 吨（'
             + (d > 0 ? '+' : '−') + pct.toFixed(1) + '%）'   // 走查 T10 / W5
             + (pct > 15 ? '，差得不小，确认是照盖章单填的' : '');
      }
    }
    // 规格②：再加一档「超单车上限」，独立于百分比——比计划多 3% 不算事，
    // 但一车装到 41 吨是上路要被拦的事。**只提示不拦**（口径见 DESIGN-SYSTEM §12.y：
    // 车已经走了，这是记录不是放行；拦了库管只能改数字来"通过"，反而假）。
    const over = w > TRUCK_CAP + 0.0005 ? ('这车实发 ' + w.toFixed(3) + ' 吨，超过单车上限 ' + TRUCK_CAP + ' 吨') : '';
    this.setData({ wbW: w.toFixed(3), wbWarn: warn, wbOver: over });
    this.cmpWeigh();   // 实发变了，和磅单的对比也要跟着重算
  },

  onWbW(e) {
    live.touch();   // 正在填，别让 30 秒轮询把没保存的冲掉（走查 G1/G2/G3/J2）
    const i = Number(e.currentTarget.dataset.i);
    const rows = this.data.wbRows.slice();
    if (!rows[i]) return;
    rows[i].wText = e.detail.value;
    rows[i].chg = Math.abs((Number(e.detail.value) || 0) - Number(rows[i].planW || 0)) > 0.0005;
    this.setData({ wbRows: rows }, () => this._ocrWbEdit('rows.' + i + '.weight', e.detail.value));
    this.sumWb();
  },

  onWbPc(e) {
    live.touch();   // 正在填，别让 30 秒轮询把没保存的冲掉（走查 G1/G2/G3/J2）
    const i = Number(e.currentTarget.dataset.i);
    const rows = this.data.wbRows.slice();
    if (!rows[i]) return;
    rows[i].pcText = e.detail.value;
    this.setData({ wbRows: rows }, () => this._ocrWbEdit('rows.' + i + '.pieces', e.detail.value));
  },

  onWbField(e) {
    live.touch();   // 正在填，别让 30 秒轮询把没保存的冲掉（走查 G1/G2/G3/J2）
    const f = e.currentTarget.dataset.f;
    const d = {}; d[f] = e.detail.value;
    this.setData(d, f === 'wbWeigh' ? () => this.cmpWeigh() : () => { if (f === 'wbNo') this._ocrWbEdit('billNo', e.detail.value); else if (f === 'wbTruck') this._ocrWbEdit('truck', e.detail.value); });
  },

  // 规格②：磅单净重和这张盖章单的实发合计比一比。**只提示不拦**——
  // 两个数本来就可能差几十公斤（水分、皮重口径），差得多才值得回头核一眼。
  cmpWeigh() {
    const wv = Number(this.data.wbWeigh);
    const sum = Number(this.data.wbW) || 0;
    if (!(wv > 0) || !(sum > 0)) { this.setData({ wbWeighText: '', wbWeighWarn: false }); return; }
    const df = wv - sum;
    const pct = Math.abs(df) / sum * 100;
    const big = pct > 0.5;
    this.setData({
      wbWeighText: '过磅 ' + wv.toFixed(3) + ' 吨　比盖章单合计'
        + (df >= 0 ? '多 ' : '少 ') + Math.abs(df).toFixed(3) + ' 吨'
        + (big ? '，核一下盖章单' : ''),
      wbWeighWarn: big
    });
  },

  // 规格②：库管撤销确认（＝解锁凭证）。已开结算的不给撤，顺序倒不过来。
  undoConfirm(e) {
    // 2026-09-23 隔离返修：从「闻喜库申请重传」那一行点进来的带着车号，只批这一辆；出库单上直接点的不带车号＝只解锁，不批任何申请
    const { id, truck } = e.currentTarget.dataset;
    if (!id || this.data.busyId) return;
    modal({
      title: '撤销确认',
      content: '撤销后这车凭证解锁，闻喜库可重新上传；实发吨数不动，要改数仍走改单申请。',
      editable: true,
      placeholderText: '重拍哪张',
      confirmText: '撤销', danger: true,
      success: m => {
        if (!m.confirm) return;
        const note = String((m.content === undefined ? '' : m.content) || '').trim();
        this.setData({ busyId: id });
        wx.showLoading({ title: '处理中', mask: true });
        submitFlow('reviewRetake', truck ? { id: id, truck: truck, agree: true, note: note } : { id: id, agree: true, note: note })
          .then(() => { wx.hideLoading(); this.setData({ busyId: '' }); dropCache(); this.load(); this.okSign('已撤销确认'); })
          .catch(err => { wx.hideLoading(); this.setData({ busyId: '' }); alert('没能撤销', err); });
      }
    });
  },
  agreeRetake(e) { this.undoConfirm(e); },
  refuseRetake(e) {
    const { id, truck } = e.currentTarget.dataset;
    if (!id || this.data.busyId) return;
    modal({
      title: '不同意重传',
      content: '写一句为什么，闻喜库会原样看到这句话。',
      editable: true,
      placeholderText: '不同意原因',
      confirmText: '提交',
      success: m => {
        if (!m.confirm) return;
        const note = String((m.content === undefined ? '' : m.content) || '').trim();
        if (note.length < 2) { wx.showToast({ title: '请写原因', icon: 'none' }); return; }
        this.setData({ busyId: id });
        wx.showLoading({ title: '处理中', mask: true });
        // 2026-09-20 补回执：成功原来**悄无声息**（只 load 一下），那一行从列表上消失了，
        // 而他不知道是提交成功了、还是页面自己刷没了。同页 undoConfirm 那支有 okSign，这里跟上。
        submitFlow('reviewRetake', { id: id, truck: truck, agree: false, note: note })
          .then(() => { wx.hideLoading(); this.setData({ busyId: '' }); dropCache(); this.load(); this.okSign('已回复闻喜库'); })
          .catch(err => { wx.hideLoading(); this.setData({ busyId: '' }); alert('没能提交', err); });
      }
    });
  },

  scanWb(src) {
    wx.chooseMedia({
      count: 1, mediaType: ['image'], sizeType: ['original', 'compressed'],
      sourceType: src === 'album' ? ['album'] : (src === 'camera' ? ['camera'] : ['camera', 'album']),
      success: res => {
        const f = res.tempFiles[0];
        this.setData({ wbBusy: true, wbTip: '', ocrSt: 'run', ocrTitle: '识别中', ocrThumb: f.tempFilePath });
        wx.showLoading({ title: '上传中', mask: true });
        AI.upPath('outbill/', 'jpg').then(cp => wx.cloud.uploadFile({ cloudPath: cp, filePath: f.tempFilePath }))   // 2026-10-23 C035 遗留：带本人段，服务端 ocrOutBill 核上传人
          .then(r => {
            this.setData({ wbFile: r.fileID });
            wx.showLoading({ title: '识别中', mask: true });
            return wx.cloud.callFunction({ name: 'settle', data: { action: 'ocrOutBill', fileID: r.fileID } });
          })
          .then(r => {
            wx.hideLoading();
            this.setData({ wbBusy: false });
            const rr = (r && r.result) || {};
            if (!rr.ok) { this.setData({ wbTip: rr.msg || '', ocrSt: 'fail', ocrTitle: '没认出来' }); return; }
            const prev = OW.snap(this.data);
            this.fillFromOcr(rr.bill || {});
            this._ocrWb(rr.bill || {}, prev);
            // 问044-⑦：后台留一份识别底（云端 docConfirm 只认已有识别记录）；本页无确认层，不弹
            const bb = rr.bill || {};
            const rule = { billNo: bb.billNo || '', shipDate: bb.shipDate || '', truck: bb.truck || '',
              rows: (bb.rows || []).map(x => ({ spec: x.spec, pieces: x.pieces, weight: x.weight })), total: bb.total };
            this._aiRule = rule; this._aiAdopted = [];
            AI.shadow('outBill', this.data.wbFile, rule, () => {});
          })
          .catch(err => {
            wx.hideLoading();
            this.setData({ wbBusy: false, ocrSt: 'fail', ocrTitle: '没认出来', wbTip: '识别失败：' + String((err && err.errMsg) || err) + '。可以直接手工填。' });
          });
      },
      fail: () => {}
    });
  },

  // ---- 问044 拍照识别（出库单）：入口与标记。识别逻辑（ocrOutBill）不动 ----
  onWbPick(e) { this.scanWb(e.detail && e.detail.src); },
  ocrRetake() { this.scanWb('camera'); },
  ocrManual() { this.setData({ ocrSt: '' }); },
  ocrPreview(e) { wx.previewImage({ current: e.detail.src, urls: [e.detail.src] }); },
  // 识别回填后：打标，重拍时人已改的格还回去
  _ocrWb(b, prev) {
    const d = this.data;
    const r = OW.build(b, (d.o && d.o.saleSettled) ? [] : d.wbRows, d.ocr, prev, OPTS);
    const c = r.cnt, got = c.ai + c.low + c.edit;
    const patch = Object.assign({ ocr: r.ocr, ocrCnt: c }, r.back);
    if (!got && !r.names.length) { patch.ocrSt = 'fail'; patch.ocrTitle = '没认出来'; }
    else if (!got || c.miss > got) { patch.ocrSt = 'fail'; patch.ocrTitle = '只认出' + r.names.join('、'); }
    else { patch.ocrSt = 'done'; patch.ocrTitle = '已回填'; }
    this.setData(patch, () => { if (r.back.wbRows) this.sumWb(); });
  },
  _ocrWbEdit(path, val) {
    const o = this.data.ocr;
    if (!o || !o[OM.fk(path)]) return;
    const ocr = OM.edit(o, path, val);
    this.setData({ ocr, ocrCnt: OM.counts(ocr) });
  },
  onOcrTap(e) {
    const path = OW.pathOf(e && e.currentTarget && e.currentTarget.dataset);
    const o = this.data.ocr;
    if (!path || !o || !o[OM.fk(path)]) return;
    const ocr = OM.tap(o, path);
    if (ocr !== o) this.setData({ ocr, ocrCnt: OM.counts(ocr) });
  },

  // 识别结果落到表里。认不出的项一律不覆盖原值——宁可留空让人填，不能瞎猜。
  fillFromOcr: LZ(() => require.async('../pickup-tool/lazy-planexport.js'), 'fillFromOcr'),

  doUploadWb(e) {
    const p = this.data.list[Number(e.currentTarget.dataset.i)];
    if (!p || this.data.wbBusy) return;
    const rows = [];
    const bad = [];
    (this.data.wbRows || []).forEach(function (x) {
      const w = Number(x.wText);
      if (!(w > 0)) { bad.push(x.disp); return; }
      rows.push({ spec: x.spec, weight: w, pieces: x.coil ? 0 : (Number(x.pcText) || 0) });   // 问139：盘螺不设件数
    });
    if (bad.length) { wx.showToast({ title: bad[0] + ' 未填吨数', icon: 'none' }); return; }
    if (!this.data.wbFile) {
      wx.showToast({ title: '先把库房出库单拍上来', icon: 'none' });
      return;
    }
    if (p.wbMulti && !String(this.data.wbTruck || '').trim()) {
      wx.showToast({ title: '这单有 ' + p.wbTrucks.length + ' 辆车，先填这张是哪辆的', icon: 'none' });
      return;
    }
    modal({
      title: '上传库房出库单',
      content: p.wbMulti
        ? ('这是 ' + this.data.wbTruck + ' 的盖章单，实发 ' + this.data.wbW + ' 吨。' + p.wbTrucks.length + ' 辆传齐后再核吨数。')
        : ('实发合计 ' + this.data.wbW + ' 吨。按此订正库房出库单，库存和毛利一并重算。'),   // 走查 E15
      confirmText: '确认无误',
      success: m => {
        if (!m.confirm) return;
        this.setData({ wbBusy: true });
        wx.showLoading({ title: '上传中', mask: true });
        submitFlow('uploadWarehouseBill', {
          id: p.orderId, files: [this.data.wbFile],
          billNo: this.data.wbNo, shipDate: this.data.wbDate, truck: this.data.wbTruck,
          ocr: this._ocr || [], rows: rows
        }).then(r => {
          // 问044-⑦：确认上传成功后留痕（走过识别才记；终值为人最终提交的值，不拦）
          if (this._aiRule) { AI.confirmDoc('outBill', this.data.wbFile, Object.assign({}, this._aiRule, { billNo: this.data.wbNo, shipDate: this.data.wbDate, truck: this.data.wbTruck, rows: rows }), this._aiAdopted, OM.unconfirmed(this.data.ocr)); this._aiRule = null; }
          wx.hideLoading();
          this.setData({ wbBusy: false, wbOpen: '', ocr: {}, ocrSt: '', ocrCnt: {}, ocrThumb: '' });
          dropCache();
          const fix = (r && r.wFix) || [];
          const miss = (r && r.missing) || [];
          // 多车单：没传齐就如实说还差谁，别报「可以开单了」——那句只有齐了才成立
          modal({
            title: '已上传', showCancel: false,
            content: r && r.partial
              ? (miss.length
                  ? ((r.truck || '这辆') + ' 的盖章单已存档。还差 ' + miss.join('、') + ' 这 ' + miss.length + ' 辆，传齐才能开销售结算单。')
                  : ((r.trucks || []).length + ' 辆车的盖章单都齐了。业务经理现在可以开销售结算单了。'))
              : ('实发 ' + (r && r.totalWeight) + ' 吨已核定。'
                 + (fix.length ? '订正：' + fix.join('、') + '。' : '')
                 + '业务经理现在可以开销售结算单了。')
          });
          this.load();
        }).catch(err => {
          wx.hideLoading();
          this.setData({ wbBusy: false });
          // ★ 2026-09-20：这一支原来把数据库原话直接甩给他看 ——
          // 「document.get:fail document with _id ... does not exist」。
          // 他看不懂，只会**一遍遍再传**，而这一种错**再传一百次也不会成**：单据在库里已经没了。
          // 其余的错仍走 alert('上传失败', err)：**那个格式本身是好的**（他能截图发管理员），别一起改掉。
          const em = String((err && err.errMsg) || (err && err.message) || err || '');
          if (em.indexOf('does not exist') >= 0 || em.indexOf('not exist') >= 0) {
            // 说清「谁能办这件事」要按他的岗位分：
            // **封账关闭只有领导/运维点得动**（服务端也拦，见 d131 ②）——
            // 对库管说「你去封账关闭」等于指一条他走不通的路（§0.4：指路不算干完活）。
            modal({
              title: '这张单在系统里已经没有了',
              content: this.data.canWaive
                ? ('再传多少次都不会成。到「我的 → 封账关闭」把这一笔关掉，它就不再出现在待办里；'
                   + '账上的数一个不动。单号：' + (p.code || p.schemeCode || p.orderId || '—'))
                : ('再传多少次都不会成，不用再试了。把这句话和单号发给运维，由他处理。单号：'
                   + (p.code || p.schemeCode || p.orderId || '—')),
              showCancel: false, confirmText: '知道了', warn: true
            });
            return;
          }
          alert('上传失败', err);
        });
      }
    });
  },

  exportSale(e) {
    const p = this.pick(e); if (!p) return;
    if (this.data.saleOpen === p._id) { this.setData({ saleOpen: '' }); return; }
    // 每次展开都从计划值重新起（上一张单改过的数不许带到这一张来）
    const rows = (p.saleRows || []).map(function (r) {
      return Object.assign({}, r, { wText: r.planW.toFixed(3),
        pText: r.planP > 0 ? String(r.planP) : '', wChg: false, pChg: false });
    });
    // 2026-10-04 用户定第 2 条：分公司 / 科室领导不导财务对账表，「财务对账单」不出（服务端 export 同样拒）
    let finX = false;
    try { finX = !!require('../../utils/orgunits.js').scopeTag(require('../../utils/user.js').peekMe()); } catch (e) { finX = true; }
    this.setData({ finX: finX, saleOpen: p._id, saleRows: this.calcSale(rows) });
  },
  onSaleW(e) {
    live.touch();   // 正在填，别让 30 秒轮询把没保存的冲掉（走查 G1/G2/G3/J2）
    const i = Number(e.currentTarget.dataset.i);
    const rows = (this.data.saleRows || []).slice();
    if (!rows[i]) return;
    const v = String(e.detail.value || '');
    rows[i] = Object.assign({}, rows[i], {
      wText: v, wChg: Math.abs((Number(v) || 0) - rows[i].planW) > 0.0005
    });
    this.setData({ saleRows: this.calcSale(rows) });
  },
  onSaleP(e) {
    live.touch();   // 正在填，别让 30 秒轮询把没保存的冲掉（走查 G1/G2/G3/J2）
    const i = Number(e.currentTarget.dataset.i);
    const rows = (this.data.saleRows || []).slice();
    if (!rows[i]) return;
    const v = String(e.detail.value || '');
    rows[i] = Object.assign({}, rows[i], {
      pText: v, pChg: Math.abs((Number(v) || 0) - rows[i].planP) > 0.0005
    });
    this.setData({ saleRows: this.calcSale(rows) });
  },
  // 2026-09-23 待办 3.3：合计、确认文案、开单后提醒、导出分派抽进 utils/salebill.js（详情页就地开单共用，只搬不改）
  calcSale(rows) {
    const r = SB.calc(rows);
    this.setData({ saleW: r.saleW, saleAmt: r.saleAmt, saleChg: r.saleChg });
    return r.rows;
  },
  resetSale() {
    const rows = (this.data.saleRows || []).map(function (r) {
      return Object.assign({}, r, { wText: r.planW.toFixed(3),
        pText: r.planP > 0 ? String(r.planP) : '', wChg: false, pChg: false });
    });
    this.setData({ saleRows: this.calcSale(rows) });
  },
  // 导出即结算（2026-08-30 用户定）：**先把账定死，再出纸**。
  // 顺序反过来就会有纸账两张皮——先出了纸、写账那步失败，客户手里的单子跟系统对不上。
  doSale(e) {
    if (this.data.salePdfBusy) return;
    const fmt = SB.normFmt(e.currentTarget.dataset.f);
    const p = (this.data.list || []).filter(x => x._id === this.data.saleOpen)[0]
           || (this.data.doneList || []).filter(x => x._id === this.data.saleOpen)[0];
    if (!p) return;
    // 已开过单的，只重导不重开：issueSaleBill 对已开单一律拒「本单已开过销售结算单」，
    // 以前「已开单」列表里的「销售单 ›」四个按钮全是死的。
    if (p.saleSettled) {
      this.setData({ saleOpen: '' });
      return SB.exportAs(fmt, p.orderId, this);
    }
    const rows = this.data.saleRows || [];
    const bad = SB.badCount(rows);
    if (bad) { wx.showToast({ title: '还有 ' + bad + ' 行吨数或单价没填', icon: 'none' }); return; }
    this.setData({ salePdfBusy: true });
    modal({
      title: '开销售结算单',
      content: SB.confirmText(rows, this.data.saleW, this.data.saleAmt),
      confirmText: '开单导出',   // showModal 按钮最多 4 个字，超了真机整个弹窗不出、不报错（2026-09-09 第 28 条）
      success: m => {
        if (!m.confirm) { this.setData({ salePdfBusy: false }); return; }
        this.setData({ salePdfBusy: true });
        wx.showLoading({ title: '开单中', mask: true });
        askNotice().then(() => LGU.lossSubmit('issueSaleBill', SB.payload(p.orderId, rows))).then(res => {
          wx.hideLoading();
          this.setData({ salePdfBusy: false, saleOpen: '' });
          this.load();
          if (res && (res.lossPending || res.lossCancelled)) return;   // 2026-10-16 G08：亏损单送领导确认——没开成单，不导出
          SB.afterIssue(res, modal);
          return SB.exportAs(fmt, p.orderId, this);
        }).catch(err => {
          wx.hideLoading();
          this.setData({ salePdfBusy: false });
          alert('开单失败', err);
        });
      },
      fail: () => this.setData({ salePdfBusy: false })
    });
  },
  // 图版 PDF 已抽进 utils/salebillpdf.js —— 流水页也要用，两处各写一份早晚分叉
  salePdf(orderId) { return makeSaleBillPdf(this, orderId); },
  // 已开过单的，直接导建投格式出库单（服务端会核 saleSettleStatus，没开单的导不出来）
  exportJt(e) {
    const p = this.pick(e); if (!p) return;
    exportXls({ type: 'jtoutbill', orderId: p.orderId });
  },
  pick(e) {
    const i = Number(e.currentTarget.dataset.i);
    const from = e.currentTarget.dataset.list === 'done' ? this.data.doneList : this.data.list;
    return from[i];
  }
}; };
