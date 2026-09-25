// 用 vm 直接加载设备真本，require 里把 wx-server-sdk 换成假桩
const fs = require('fs'), path = require('path'), vm = require('vm'), Module = require('module');
// ROOT 必须是**本 lab 所在的那个项目**，不许写死某个目录名。
// 2026-08-30 发现：这里原来硬写着「小程序-新主体」，而 drill.js 加载前端用的是在用的
// 「小程序」——云函数测新主体、前端测在用的，两边混着跑。刚改完在用项目、还没同步过去时，
// 演练结果是**旧代码**的，改了什么都验不出来（当天就靠 d16 抓到：新加的字段全是 undefined）。
// 用 __dirname 往上一级，lab 在哪个项目里就测哪个项目，跟目录叫什么名字无关。
const ROOT = path.join(__dirname, '..');
const stub = require('wx-server-sdk');

function load(rel){
  const file = path.join(ROOT, rel);
  const src = fs.readFileSync(file, 'utf8');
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
    // 2026-09-24 E8 §十五：演练默认按新前端调（带 _fv:2）；要模拟旧前端就在事件里显式写 _fv（哪怕 undefined）
    m.exports.main = function (ev) {
      _fixtureDefaults();
      const args = Array.prototype.slice.call(arguments);
      if (ev && typeof ev === 'object' && !Object.prototype.hasOwnProperty.call(ev, '_fv') && !ev.Type) args[0] = Object.assign({}, ev, { _fv: 2 });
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
      if (u.orgUnit === undefined) u.orgUnit = u.role === 'boss' ? '公司领导' : '物资贸易总部';
    } else if (u.role === 'guest' && u.company === undefined) {
      u.company = '测试客户公司-' + String(u._id || u._openid || '客户');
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
function _fixtureDefaults() { _verifyDefault(); _orgDefault(); }
module.exports = { load, stub, ROOT, S: stub.__STORE, as(o){ _fixtureDefaults(); stub.__setOpenid(o); } };
