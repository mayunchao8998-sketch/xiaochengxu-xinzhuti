// 用 vm 直接加载设备真本，require 里把 wx-server-sdk 换成假桩
const fs = require('fs'), path = require('path'), vm = require('vm'), Module = require('module');
// ROOT 必须是**本 lab 所在的那个项目**，不许写死某个目录名。
// 2026-08-30 发现：这里原来硬写着「小程序-新主体」，而 drill.js 加载前端用的是在用的
// 「小程序」——云函数测新主体、前端测在用的，两边混着跑。刚改完在用项目、还没同步过去时，
// 演练结果是**旧代码**的，改了什么都验不出来（当天就靠 d16 抓到：新加的字段全是 undefined）。
// 用 __dirname 往上一级，lab 在哪个项目里就测哪个项目，跟目录叫什么名字无关。
const ROOT = path.join(__dirname, '..');
// 2026-10-18 问088 L128：AI 每分钟令牌桶在演练里默认放到不会触发（演练一秒内连问几十次）；专测它的 d2764 自己先设 AI_RATE_CAP
if (process.env.AI_RATE_CAP === undefined) process.env.AI_RATE_CAP = '100000';
// 2026-10-30 外部寄存总开关（线上默认关）：老演练测的是打开后的行为，这里默认开；专测关闭的 d3971 自己先设 '0'
if (process.env.EXT_CONSIGN_OPEN === undefined) process.env.EXT_CONSIGN_OPEN = '1';
// 2026-10-10：wx-server-sdk 桩钉死到**本仓** lab/stubs。克隆里 lab/node_modules 常是指向主仓的软链，
// 其 wx-server-sdk/index.js 按真实路径 require('../../stubs/...') 会落到主仓那份旧桩（没有 db.RegExp，d780 报「db.RegExp is not a function」）。
// 这里把按名字解析到的那个模块缓存直接换成本仓桩，其余按名字 require('wx-server-sdk') 的演练拿到的也是同一份。
// 2026-10-10 B路（老演练基线红 C 类，引入提交 4f522f53）：上面那段只换了「按名字解析出的缓存项」，管不到**先于 load.js 就 require('wx-server-sdk') 的演练**
// （d16/d26/d44/d60/d62/d484/d503 都是先 require sdk 拿桩往里种数据、后 require('./load')）：它们拿到的是 lab/node_modules 软链指向主仓的旧桩，
// 云函数里却用本仓桩，两份库不是一份，种进去的 users 云函数查不到。
// 修法：①装模块解析钩子，此后任何 require('wx-server-sdk')（含云函数、子模块）都落到 lab/stubs/wx-server-sdk.js，不依赖 node_modules 的样子；
// ②若演练在 load.js 之前已拿到另一份（同名 stubs/wx-server-sdk.js 的缓存项），云函数一侧复用它，保证种数据的和被测的是同一份库。
const LOCAL_STUB = path.join(__dirname, 'stubs', 'wx-server-sdk.js');
let stub = require('./stubs/wx-server-sdk.js');
for (const k of Object.keys(require.cache)) {
  if (k !== LOCAL_STUB && /[\\/]stubs[\\/]wx-server-sdk\.js$/.test(k) && require.cache[k] && require.cache[k].loaded) { stub = require.cache[k].exports; break; }
}
if (!Module._resolveFilename.__wxSdkPinned) {
  const _orig = Module._resolveFilename;
  Module._resolveFilename = function (request, parent, isMain, options) {
    if (request === 'wx-server-sdk') return LOCAL_STUB;
    return _orig.call(this, request, parent, isMain, options);
  };
  Module._resolveFilename.__wxSdkPinned = true;
}
try { const sp = require.resolve('wx-server-sdk'); require.cache[sp] = { id: sp, filename: sp, loaded: true, exports: stub, children: [], paths: [] }; } catch (e) { /* 没装就算了 */ }

// 2026-09-27 T4：opts.drop——去掉源码里的某几行再加载（老演练测 65 落地后要复用的正式导出排版，去掉 T4 写死拒那一行）；找不到原文就当场抛，不静默
function load(rel, opts){
  const file = path.join(ROOT, rel);
  let src = fs.readFileSync(file, 'utf8');
  for (const d of ((opts && opts.drop) || [])) { if (src.indexOf(d) < 0) throw new Error('load drop 找不到原文：' + d); src = src.split(d).join(''); }
  for (const r of ((opts && opts.replace) || [])) { if (src.indexOf(r.from) < 0) throw new Error('load replace 找不到原文：' + r.from); src = src.split(r.from).join(r.to); }  // 反证用：把某段原文换成另一段（找不到就抛）
  const m = new Module(file, null);
  m.filename = file;
  // 云函数目录下没有 node_modules，往上找也找不到；把 lab 自己的加进搜索路径，
  // 这样 xlsx-js-style 这类真要用的包能 require 到真的，而不是退化成空桩。
  m.paths = Module._nodeModulePaths(path.dirname(file)).concat([__dirname + '/node_modules']);
  // 云函数引的三方包在 lab 里没装，而且发号/建单这些逻辑根本用不着它们（只在导入导出时用）。
  // xlsx-js-style 例外：drill 要靠它抓生成的提货申请单，能 require 到就用真的。
  const STUBS = { xlsx: {}, 'adm-zip': function () {}, jszip: {}, exceljs: {},
                  'iconv-lite': { decode: (x) => String(x) }, pdfjs: {} };
  const req = (id) => {
    if (id === 'wx-server-sdk') return stub;
    if (Object.prototype.hasOwnProperty.call(STUBS, id)) {
      try { return m.require(id); } catch (e) {
        // 2026-08-31 被这行静默兜底骗了一次：lab 里没装 xlsx，require 失败后
        // 悄悄换成空对象 {}，于是 XLSX.read 是 undefined，真本抛出「文件解析失败」——
        // 我差点把这个假结论当成建龙结算单读不了的真因报给用户。
        // 空桩该留（多数演练用不着这些包），但必须喊出来，别让它冒充真的跑通了。
        if (!load._warned) load._warned = {};
        if (!load._warned[id]) {
          load._warned[id] = 1;
          console.warn('⚠️  lab 里没有 ' + id + '，已用空桩顶替。凡是走这个包的结论都不作数——'
            + '要真测就先 npm install ' + id + '，或把这一步挪到容器里跑。');
        }
        return STUBS[id];
      }
    }
    return m.require(id);
  };
  req.resolve = (id) => Module._resolveFilename(id, m);
  const fn = vm.runInThisContext(Module.wrap(src), { filename: file });
  fn.call(m.exports, m.exports, req, m, file, path.dirname(file));
  m.loaded = true;
  // 云函数入口每次调用前补一遍「默认已核验手机号」（见下方 _verifyDefault）
  if (typeof m.exports.main === 'function' && !m.exports.main.__wrapped) {
    const orig = m.exports.main;
    // 2026-09-27 第 74 条：settle 的必带编号清单叫 SETTLE_REQ_MUST（四个写动作），同样按新前端补编号
    const _rm = /\nconst (?:SETTLE_)?REQ_MUST = \[([^\]]*)\]/.exec(fs.readFileSync(file, 'utf8'));
    const _reqMust = _rm ? (_rm[1].match(/'(\w+)'/g) || []).map(function (x) { return x.slice(1, -1); }) : null;   // 2026-09-25 5as 50d
    // 2026-10-04 C21：源码里紧跟着 REQ_MUST.splice(REQ_MUST.indexOf('x'), 1) 摘掉的（数组那行同列闻喜库接口名、按零差异不动），这里同样摘掉
    if (_reqMust) { const _sp = /REQ_MUST\.splice\(REQ_MUST\.indexOf\('(\w+)'\), 1\)/g, _src = fs.readFileSync(file, 'utf8'); let _x; while ((_x = _sp.exec(_src))) { const _i = _reqMust.indexOf(_x[1]); if (_i >= 0) _reqMust.splice(_i, 1); } }
    // 2026-11-01 问395 H3：源码里 `REQ_MUST.push('x', 'y');` 单独加的动作（如 submitPlan）也算必带编号，演练按新前端补 reqId（真前端写动作一律带；要测裸发就显式写 reqId: undefined）
    if (_reqMust && _rm && /\nconst REQ_MUST = /.test(_rm[0])) { const _pu = /\nREQ_MUST\.push\(((?:'\w+',? ?)+)\)/g, _src2 = fs.readFileSync(file, 'utf8'); let _y; while ((_y = _pu.exec(_src2))) (_y[1].match(/'(\w+)'/g) || []).forEach(function (x) { _reqMust.push(x.slice(1, -1)); }); }
    // 2026-09-24 E8 §十五：演练默认按新前端调（带 _fv:2）；要模拟旧前端就在事件里显式写 _fv（哪怕 undefined）
    m.exports.main = function (ev) {
      _fixtureDefaults();
      const args = Array.prototype.slice.call(arguments);
      if (ev && typeof ev === 'object' && !Object.prototype.hasOwnProperty.call(ev, '_fv') && !ev.Type) args[0] = Object.assign({}, ev, { _fv: 2 });
      // 2026-09-25 审核 5as 50d：新前端钱、库存类写动作（api 里 REQ_MUST）一律带 reqId——演练默认按新前端调，事件里没写 reqId 键就补一个随机编号；
      // 要测裸发就在事件里显式写 reqId（哪怕 undefined），这里不动。清单直接从 api 源码读，不另抄一份
      if (_reqMust && args[0] && typeof args[0] === 'object' && _reqMust.indexOf(args[0].action) >= 0 && !Object.prototype.hasOwnProperty.call(args[0], 'reqId') && Number(args[0]._fv) >= 2)
        args[0] = Object.assign({}, args[0], { reqId: 'r' + require('crypto').randomBytes(16).toString('hex') });
      // 2026-09-27 第 64 条：新前端提计划、记预付先开业务意图（服务端发、落 bizIntents）——演练默认按新前端调，事件里没写 intentId 键就当场开一个本人的；
      // 要测「新前端没带意图」「旧前端」就在事件里显式写 intentId（哪怕 undefined）或 _fv: undefined，这里不动
      const a9 = args[0];
      if (a9 && typeof a9 === 'object' && (a9.action === 'submitPlan' || a9.action === 'addFundBatch') && Number(a9._fv) >= 2 && !Object.prototype.hasOwnProperty.call(a9, 'intentId')) {
        // 同一个编号再交（断网重试）沿用同一个意图——真前端也是同一次提交带同一个意图
        const rk = Object.prototype.hasOwnProperty.call(a9, 'reqId') && a9.reqId ? String(a9.reqId) : '';
        const ro = a9.renewOf ? String(a9.renewOf) : '';   // 「再交一次」原样重发，带的也是原来那个意图
        const iid = (rk && _intentByReq[rk]) || (ro && _intentByReq[ro]) || ('IT' + require('crypto').randomBytes(16).toString('hex'));
        if (rk) _intentByReq[rk] = iid;
        const st0 = stub.__STORE;
        if (!(st0.__missing || []).includes('bizIntents')) {
          if (!(st0.bizIntents || []).some(function (x) { return x && x._id === iid; })) (st0.bizIntents = st0.bizIntents || []).push({ _id: iid, kind: a9.action === 'addFundBatch' ? 'fund' : 'plan', openid: String(st0.__openid || ''), state: 'open', activeReqId: '', at: new Date(), atMs: Date.now() });
          args[0] = Object.assign({}, a9, { intentId: iid }, Object.prototype.hasOwnProperty.call(a9, 'reqId') ? {} : { reqId: 'r' + require('crypto').randomBytes(16).toString('hex') });   // 带意图必须带编号
        }
      }
      // 2026-09-24 F12 取消过渡期：新前端抢先类一律带所见版本 seenRev（页面读单时拿到的 rev）。演练默认按新前端调——事件里没写 seenRev 就补上库里当时的 rev；
      // 要模拟旧前端 / 过期页面就在事件里显式写 seenRev（哪怕 undefined），这里不动。拒绝那一面由 d248、d276 逐动作核
      const a0 = args[0];
      // 2026-09-25 审核 5f F6：export 生成客户存货通知单也带 seenRev（事件按 type 分，不是 action）
      const rc = a0 && typeof a0 === 'object' && !Object.prototype.hasOwnProperty.call(a0, 'seenRev') && (_REV_DOC[a0.action] || (!a0.action && a0.type === 'custstocknotice' ? ['customer_stock_jobs', 'jobId'] : null));
      if (rc && (a0.action !== 'reviewRequest' || a0.pass)) {
        // 2026-09-24 5b 并进 F12：markPlanExported 的 id 也可能是出库单（按单导出）——计划里找不到再到 orders 找
        const id = String(a0[rc[1]] || ''), d = (stub.__STORE[rc[0]] || []).find(function (x) { return x && String(x._id) === id; }) || (rc[2] ? (stub.__STORE[rc[2]] || []).find(function (x) { return x && String(x._id) === id; }) : null);
        // 同一 reqId 重交是同一次提交，真前端带回的是第一次的 seenRev——这里也沿用第一次补的，不读库里已变的新版本
        const k = a0.reqId ? String(a0.reqId) : '';
        if (k && Object.prototype.hasOwnProperty.call(_revByReq, k)) args[0] = Object.assign({}, a0, { seenRev: _revByReq[k] });
        else if (d) { args[0] = Object.assign({}, a0, { seenRev: Number(d.rev || 0) }); if (k) _revByReq[k] = Number(d.rev || 0); }
      }
      // 2026-09-25 审核 5f（隔离）：服务端核闻喜库照片必须在 wenxi/<单号>/ 下——演练默认按真前端传（wxtask 就传在那儿），事件里假文件名补成本单路径；
      // 单上已有的文件原样留着（重拍时没选的组原样交回）；要测乱路径就在事件里显式写 _rawFiles: true，这里不动
      const a1 = args[0];
      if (a1 && typeof a1 === 'object' && a1.action === 'uploadWenxiBill' && !a1._rawFiles) {
        const cs = String(a1.id || '').indexOf('cs_') === 0;
        const did = String(a1.id || '').replace(/^cs_/, '');
        const doc = ((stub.__STORE[cs ? 'customer_stock_jobs' : 'orders'] || []).find(function (x) { return x && String(x._id) === did; })) || null;
        if (doc && doc.code) {
          const had = {};
          (doc.wenxiBills || []).forEach(function (b) { ['bill', 'stamp', 'head', 'tail'].forEach(function (k) { ((b && b[k]) || []).forEach(function (f) { had[String(f)] = 1; }); }); });
          const fix = function (f) { f = String(f); return had[f] || f.indexOf('/wenxi/' + doc.code + '/') > 0 ? f : 'cloud://lab/wenxi/' + doc.code + '/' + f.replace(/^cloud:\/\/[^/]*\//, ''); };
          const n = Object.assign({}, a1);
          ['bill', 'stamp', 'head', 'tail'].forEach(function (k) { if (Array.isArray(n[k])) n[k] = n[k].map(fix); });
          args[0] = n;
        }
      }
      // 2026-10-04 文件类 R0 d730/d731：服务端只认本页上传目录下的文件（settle 的 SETTLE_FILE_DIRS；api 的车辆照片 carphoto/、轨迹 track/）。
      //   库房出库单 uploadWarehouseBill 10-04 审核令恢复原样（闻喜库相关），这里也不补它的路径
      //   老演练里的假文件名（'x'、'cloud://lab/q.xlsx'、'a.jpg'）按真前端补成对应目录；下载时再映射回原名，演练自己挂的 FILES 表照常命中。
      //   要测乱路径就在事件里显式写 _rawFiles: true，这里不动（d730、d731）
      const a2 = args[0];
      if (a2 && typeof a2 === 'object' && !a2._rawFiles) {
        // 2026-10-23 C035 遗留：settle 的严格动作（SETTLE_OWNER_STRICT）要求「目录 + 本人段 + /」，老演练补路径时带上当前调用人的本人段
        const SD = m.exports.SETTLE_FILE_DIRS;
        const sAct = String(a2.action || 'parse');
        const ownSeg = (m.exports.SETTLE_OWNER_STRICT || []).indexOf(sAct) >= 0 && m.exports.settleOwnerSeg ? m.exports.settleOwnerSeg((stub.getWXContext() || {}).OPENID) + '/' : '';
        const dirOk = function (f, dirs) { const p = _envPath(f); return !!p && dirs.some(function (d) { return p.indexOf(d + ownSeg) === 0; }); };
        const fix = function (f, dirs) { if (!f || dirOk(f, dirs)) return f; const nf = _envHost() + dirs[0] + ownSeg + _labSafe(String(f || 'f').replace(/^cloud:\/\/[^/]*\/?/, '')); _fileShim[nf] = f; return nf; };
        if (SD && Object.prototype.hasOwnProperty.call(SD, sAct) && SD[sAct].length && a2.fileID !== undefined) {
          args[0] = Object.assign({}, a2, { fileID: fix(a2.fileID, SD[sAct]) });
          if (!stub.downloadFile.__shim) { const d0 = stub.downloadFile; stub.downloadFile = async function (o) { const id = o && o.fileID; return d0.call(this, Object.assign({}, o, { fileID: Object.prototype.hasOwnProperty.call(_fileShim, id) ? _fileShim[id] : id })); }; stub.downloadFile.__shim = true; }
        }
        const upDirs = !SD && (a2.action === 'carMedia' && (a2.op === undefined || a2.op === 'set' || a2.op === 'addTracks') ? (a2.op === 'addTracks' ? ['track/'] : ['carphoto/']) : null);
        if (upDirs && Array.isArray(a2.files)) args[0] = Object.assign({}, a2, { files: a2.files.map(function (f) { return fix(f, upDirs); }) });
        else if (upDirs && typeof a2.fileID === 'string') args[0] = Object.assign({}, a2, { fileID: fix(a2.fileID, upDirs) });
      }
      return orig.apply(this, args);
    };
    m.exports.main.__wrapped = true;
  }
  return m.exports;
}
// 2026-09-17 起服务端要求手机号经微信核验（phoneVerified）。老演练造的人都没这个字段，
// 一律视为已核验——它们测的是业务流程，不是实名；要测「没核验」就显式写 phoneVerified:false。
function _verifyDefault() {
  if (!stub.__STORE) return;
  const us = stub.__STORE.users;
  if (Array.isArray(us)) us.forEach(function (u) { if (u && u.phoneVerified === undefined) u.phoneVerified = true; });
}
// 2026-09-23 起内部岗位必须有公司和所属单位，客户必须有公司。绝大多数旧演练并不测试
// 资料补全流程，因此仅在字段完全未定义时补测试默认值；显式写空字符串仍代表“资料缺失”。
function _orgDefault() {
  if (!stub.__STORE) return;
  const us = stub.__STORE.users;
  if (!Array.isArray(us)) return;
  us.forEach(function (u) {
    if (!u) return;
    if (['sales', 'purchase', 'keeper', 'boss'].indexOf(u.role) >= 0) {
      if (u.company === undefined) u.company = '山西建投物资贸易有限公司';
      // 2026-09-23 待办 1.7：领导默认「公司领导」（看全部）——按单位隔开之后，默认给分公司单位会让所有老演练里的领导
      // 突然变成只看本单位，演练测的就不是原来那件事了。要测分公司领导的，样本里显式写 orgUnit。
      if (u.orgUnit === undefined) u.orgUnit = u.role === 'boss' ? '公司领导' : '贸易分公司';   // 问237 回归修：「物资贸易总部」自 10-31 起是寄存单位（本部账、去钱），不能再当老演练的默认单位；贸易分公司＝自营口径（FULL 单位）
    } else if (u.role === 'guest') {
      if (u.company === undefined) u.company = '测试客户公司-' + String(u._id || u._openid || '客户');
      // 2026-10-03 乙（全员选单位）：客户现在也要有所属单位，否则被补资料门锁住、后面的断言全落空。老演练不测补资料，只在字段完全未定义时补默认单位；显式写空仍代表「资料缺失」
      if (u.orgUnit === undefined) u.orgUnit = '物资贸易总部';
    }
  });
}
// 2026-09-24 F12：抢先类动作 → [集合, 事件里单号的字段]（同 api revGate 调用处）
const _REV_DOC = { markPlanExported: ['plans', 'id', 'orders'], reviewPlan: ['plans', 'id'], cancelMyPlan: ['plans', 'planId'],
  reviewRequest: ['requests', 'id'], exportCustStock: ['customer_stock_jobs', 'id'], fixCustZone: ['customer_stock_jobs', 'id'],
  // 2026-09-24 第 5 批 F5 / F6：库管处理改单、现场已停用、导出新版也是抢先类（演练断言第 5 批「过期」「抢先」）
  reviewCustChange: ['customer_stock_jobs', 'id'], stopNotice: ['customer_stock_jobs', 'id'], exportNoticeV2: ['customer_stock_jobs', 'id'],
  // 2026-09-24 5a 并进 F12（审核）：客户存货撤单、标异常、解除异常
  cancelCustStock: ['customer_stock_jobs', 'id'], markCustException: ['customer_stock_jobs', 'id'], clearCustException: ['customer_stock_jobs', 'id'] };
const _revByReq = {};
const _intentByReq = {};   // 2026-09-27 64：同编号沿用同一个意图
const _fileShim = {};      // 2026-10-04 文件类 R0 d730：补了目录的假文件名 → 演练原名（下载时映射回去）
// 2026-10-04 文件类 R2 d730：服务端只认本环境 fileID（cloud://<getWXContext().ENV>.<桶>/路径）——演练补路径用同一个环境号（S.__env 可注入）
function _envId() { return String((stub.getWXContext() || {}).ENV || ''); }
function _envHost() { return 'cloud://' + _envId() + '.lab-1/'; }
function _envPath(f) { const mm = /^cloud:\/\/([A-Za-z0-9-]+)\.[A-Za-z0-9-]+\/([^?#%\\]+)$/.exec(typeof f === 'string' ? f : ''); return mm && mm[1] === _envId() && mm[2].indexOf('..') < 0 ? mm[2] : ''; }
function _labSafe(t) { return String(t).replace(/\.\./g, '_').replace(/[?#%\\]/g, '_'); }
// 2026-09-27 第 83 条：上线默认不建 switches/writeOpen＝多车申请、合并通知单、补账三项全关。老演练测的是开着时的流程，
// 没写这条的一律补成三项全开；要测关着 / 读不到的，演练里写 S.__writeOpenManual = true，这里不动（d349～d356）
function _writeOpenDefault() {
  const S0 = stub.__STORE;
  if (!S0 || S0.__writeOpenManual) return;
  const sw = Array.isArray(S0.switches) ? S0.switches : (S0.switches = []);
  if (!sw.some(function (x) { return x && x._id === 'writeOpen'; })) sw.push({ _id: 'writeOpen', multiCar: true, mergeNotice: true, repairLedger: true, custOut: true, retake: true, rev: 1 });   // 2026-09-27 T5：老演练默认两把新开关也开
}
function _fixtureDefaults() { _verifyDefault(); _orgDefault(); _writeOpenDefault(); }
// 2026-09-27 T4：export 云函数里正式周报 / 批次 Excel 写死拒那一行（老演练测 65 路径时去掉）
const FORMAL_OFF = "    if ((type === 'report' || type === 'batchpnl') && !formalOpen) return { ok: false, msg: '正式报告暂停导出' };\n";
// 2026-10-03 甲⑤：api / ai 的定时清扫现在要认来源；老演练里 as('') + Type:'Timer' 就是平台触发器，所以全局默认 SOURCE='wx_trigger'（只对无 OPENID 的请求有意义）。
//   伪造类用例（d520）和 aitrade 专项自己显式设 __source，不吃这个默认。
stub.__STORE.__source = 'wx_trigger';
module.exports = { load, stub, ROOT, FORMAL_OFF, S: stub.__STORE, envHost: _envHost, as(o){ _fixtureDefaults(); stub.__setOpenid(o); } };
