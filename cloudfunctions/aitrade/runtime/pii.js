// 生成文件，禁止手改：正本 miniprogram/utils/pii.js，由 tools/build_aitrade_runtime.py 生成。正本 sha256 7ea136b0ff1f6c2e07a3ea3aacd8694e72ff761bdd9efda8bd896b011cc7a218
// 隐私打码（2026-09-24 从 utils/fmt.js 搬出，设计第六批 ②，审核定）：小程序和云函数用同一份——
// cloudfunctions/api/pii.js 是它的逐字镜像（preflight【十二】核）。服务端下发操作记录前就跑 maskText，前端显示再兜一遍
// 2026-09-24 口径审查（审核定 8）：不是 11 位手机号的也打码——4 位以上只露后 4 位，更短全星；已经打过码的（带 *）原样。云函数 api maskPhoneS 同一规则
function maskPhone(p) {
  const s = String(p == null ? '' : p).replace(/\s/g, '');
  if (s.indexOf('*') >= 0) return s;
  if (/^1\d{10}$/.test(s)) return s.slice(0, 3) + '****' + s.slice(7);
  if (s.length >= 4) return '*'.repeat(s.length - 4) + s.slice(-4);
  return '*'.repeat(s.length);
}
// 2026-09-23 隐私返修（设计查出，审核派）：不足 15 位原来原样返回——填错、只填了半截的号码明文露出来。
// 够 15 位照旧（前 6 后 4）；4～14 位只露最后 2 位；3 位及以下全打星；空的回空。云函数 api maskIdS 同一规则
function maskId(id) {
  const s = String(id == null ? '' : id).replace(/\s/g, '');
  if (s.length >= 15) return s.slice(0, 6) + '********' + s.slice(-4);
  if (s.length <= 3) return '*'.repeat(s.length);
  return '*'.repeat(s.length - 2) + s.slice(-2);
}
// 一段文字里出现的手机号、身份证号统一打码（老操作记录兜底用）
// 2026-09-24 I8 返修 9 + 隔离返修 7 + 口径审查 3（审核定）：原来只认 18 位——老证 15 位、半截号、带空格的号照样明文。现在：
//   · 带「身份证 / 证件号 / 证号」字样后面跟的一串（4～18 位，可带空格）：≥15 位露前 6 后 4，更短只露后 2 位；
//   · 带「电话 / 座机 / 手机 / 联系」字样后面跟的座机（0 打头，可带 - 或空格）：只露后 4 位；
//   · 不带字样的：只认手机号（1 打头 11 位，前 3 后 4）和按身份证结构校验通过的 18 位号（idLike）；以 0 开头的批号、单号、15～18 位纯数字串一律不动；
//   · 打码只把数字换成 *，空格、- 这些原样留着，不插入原文没有的字符（隔离返修 3）
function maskKeep(s, head, tail) {
  let n = 0; const total = (String(s).match(/[0-9Xx]/g) || []).length;
  return String(s).replace(/[0-9Xx]/g, function (c) { n++; return (n <= head || n > total - tail) ? c : '*'; });
}
// 口径审查 2（审核定）：不带字样的 18 位串，按身份证结构认（6 位地区 + 合法出生日期 + 末位校验码，GB 11643），认得出才打——单号不误伤
function idLike(s) {
  s = String(s).toUpperCase();
  if (!/^[1-9]\d{5}(19|20)\d{2}(0[1-9]|1[0-2])(0[1-9]|[12]\d|3[01])\d{3}[\dX]$/.test(s)) return false;
  const y = +s.slice(6, 10), mo = +s.slice(10, 12), d = +s.slice(12, 14), dt = new Date(y, mo - 1, d);
  if (dt.getFullYear() !== y || dt.getMonth() !== mo - 1 || dt.getDate() !== d) return false;
  const W = [7, 9, 10, 5, 8, 4, 2, 1, 6, 3, 7, 9, 10, 5, 8, 4, 2], C = '10X98765432';
  let sum = 0; for (let i = 0; i < 17; i++) sum += (+s[i]) * W[i];
  return C[sum % 11] === s[17];
}
// §98 复核 4（审核定）：老 15 位身份证按结构认（6 位地区码 + 合法 yymmdd + 3 位顺序码），认得出才打
function idLike15(s) {
  s = String(s);
  if (!/^[1-8]\d{5}\d{2}(0[1-9]|1[0-2])(0[1-9]|[12]\d|3[01])\d{3}$/.test(s)) return false;
  const y = 1900 + +s.slice(6, 8), mo = +s.slice(8, 10), d = +s.slice(10, 12), dt = new Date(y, mo - 1, d);
  return dt.getFullYear() === y && dt.getMonth() === mo - 1 && dt.getDate() === d;
}
// 设计第六批 ①（审核定）：一句话里只要有证件字样（证件号、身份证、驾驶证、idNo…），这句里 14～19 位的数字串（可带 X）一律打码，
// 不看校验位——输错一位的真号、测试环境 000000 号段也打。句子按 。；;！!？?、换行切
const ID_WORD = /证件|身份证|驾驶证|证号|idNo|id\s*no/i;
function maskIdSentences(s) {
  return String(s).split(/([。；;！!？?\n])/).map(function (seg) {
    if (!ID_WORD.test(seg)) return seg;
    // 设计 §100 复查 1：不足 15 位的半截号只露后 2 位（原来一律前 6 后 4，14 位露出 10 位）
    return seg.replace(/(^|[^\dXx*])(\d{13,18}[\dXx])(?![\dXx])/g, function (m, p, id) { return p + (id.length >= 15 ? maskKeep(id, 6, 4) : maskKeep(id, 0, 2)); });
  }).join('');
}
// 设计 §101 复查 72（审核）：「A → B」改单说明里箭头后面的号没带字样，原来漏打。一句话里有电话字样（电话、手机、座机、联系），
// 这句里的手机号、座机号（0 打头、可带 - / 空格）一律打，不管前面挨不挨着字样；已打过码的（带 *）不动
const PHONE_WORD = /电话|手机|座机|联系|司机|driverPhone/i;   // 隔离返修 6：字样表加「司机」
function maskPhoneSentences(s) {
  return String(s).split(/([。；;！!？?\n])/).map(function (seg) {
    if (!PHONE_WORD.test(seg)) return seg;
    return seg
      .replace(/(^|[^\d*])(0\d{2,3}[- ]?\d{3,4}[- ]?\d{3,4})(?![\d*])/g, function (m, p, c) { return p + maskKeep(c, 0, 4); })
      .replace(/(^|[^\d*])(1\d{2}[ -]?\d{4}[ -]?\d{4})(?![\d*])/g, function (m, p, c) { return p + maskKeep(c, 3, 4); });
  }).join('');
}
// 隔离返修 6（审核定 + 设计实测三种）：全角数字先归半角；+86 / 86 前缀先剥掉再认手机号；不带字样的手机号也认中间带 - / 空格的写法
function normDigits(s) {
  // 隔离复测 §103：全角「－」、全角空格也先归一
  return String(s).replace(/[０-９]/g, function (ch) { return String.fromCharCode(ch.charCodeAt(0) - 0xFEE0); }).replace(/－/g, '-').replace(/　/g, ' ')
    // 不用后行断言（iOS 老版本微信的 JS 引擎不认 (?<!…)，整个文件会起不来）——前面那个 (^|[^\d]) 已保证 86 前面不是数字
    .replace(/(^|[^\d])(?:\+\s?86|86)[\s-]?(1\d{2}[- ]?\d{4}[- ]?\d{4})(?![\d*])/g, '$1$2');
}
function maskText(t) {
  return maskPhoneSentences(maskIdSentences(normDigits(String(t || ''))))
    .replace(/(身份证号?|身份号码?|证件号(?:码)?|证号)([:：\s]*)([0-9Xx](?:[0-9Xx ]{2,20}[0-9Xx])?)(?![0-9Xx*])/g, function (m, a, b, c, off, all) {
      // 审核 C：打两遍结果不变——这串号后面（隔着空格）已经接着 * 的，是上一遍打过码的，原样留着
      if (/^[0-9Xx ]*\*/.test(all.slice(off + m.length))) return m;   /* 后面紧跟 * 的是上一步已打过码的，不再打第二遍 */
      const n = (c.match(/[0-9Xx]/g) || []).length;
      return a + b + (n >= 15 ? maskKeep(c, 6, 4) : (n <= 3 ? c.replace(/[0-9Xx]/g, '*') : maskKeep(c, 0, 2)));
    })
    .replace(/(电话|座机|手机|联系方式|联系电话|联系)([:：\s]*)(0\d{2,3}[- ]?\d{3,4}[- ]?\d{3,4})(?!\d)/g, function (m, a, b, c) { return a + b + maskKeep(c, 0, 4); })
    .replace(/(电话|手机|联系方式|联系电话|联系)([:：\s]*)(1\d{2}[ -]\d{4}[ -]\d{4})(?!\d)/g, function (m, a, b, c) { return a + b + maskKeep(c, 3, 4); })   // 审核 C 顺手：带字样、中间有空格 / - 的手机号
    .replace(/(^|[^\d*])(\d{17}[\dXx])(?![\dXx])/g, function (m, p, id) { return idLike(id) ? p + id.slice(0, 6) + '********' + id.slice(-4) : m; })
    .replace(/(^|[^\d*])(\d{15})(?![\dXx])/g, function (m, p, id) { return idLike15(id) ? p + id.slice(0, 6) + '*****' + id.slice(-4) : m; })
    .replace(/(^|[^\d*])(1\d{2})\d{4}(\d{4})(?!\d)/g, '$1$2****$3')
    .replace(/(^|[^\d*])(1\d{2}[-. _]\d{4}[-. _]\d{4})(?![\d*])/g, function (m, p, c) { return p + maskKeep(c, 3, 4); })   // 138-1234-5678 / 138 1234 5678 / 138.1234.5678 / 138_1234_5678
    // 隔离复测 §103：不带字样、中间有空格的证件号——去掉空格后按身份证结构认得出才打（格式原样，只把数字换 *）
    .replace(/(^|[^\dXx*])(\d[\d ]{16,24}[\dXx])(?![\dXx*])/g, function (m, p, c) { const z = c.replace(/ /g, ''); return (/ /.test(c) && z.length === 18 && idLike(z)) ? p + maskKeep(c, 6, 4) : m; });
}

// 2026-09-24 口径审查 6（审核定）：改单对比只对电话、证件号这两类字段打码（服务端 api 按字段也打了），别的字段原样——单号、吨数不许误打
function piiField(label) { return /电话|手机|证件|身份证/.test(String(label || '')); }

// ═══ 2026-09-24 个人信息出口统一（审核定；设计《清单-个人信息出口-20260924》§七）═══════════════════
// 单据上的司机电话、证件号按岗位给：库管、闻喜库、运维、这一单的业务经理拿全号；领导、物采、客户（和不是这单的业务经理）拿打码版。
// 详情、流水、导出、AI 走同一个判定 canFullPii；出口统一过 piiScrub。客户存货没有业务经理归属（kind 'custstock'）：业务经理也打码
function _ids(me) { return [me && me._openid, me && me.uid, me && me.oldOpenid].concat((me && Array.isArray(me.retiredOpenids)) ? me.retiredOpenids : []).filter(Boolean).map(String); }   // 2026-09-26 审核 5cu 53b ①：换绑退役的旧微信（retiredOpenids）也算本人，旧单仍是他的；解除记的 revokedOpenids 不认
function canFullPii(me, doc, kind) {
  const r = me && me.role;
  if (r === 'keeper' || r === 'wenxi' || r === 'admin') return true;
  // 2026-09-26 审核 5dy 53e V1：业务经理先认服务端下发的 mine（同 permtable own 档）
  if (r === 'sales') return kind !== 'custstock' && !!doc && (typeof doc.mine === 'boolean' ? doc.mine : (!!doc.salesOpenid && _ids(me).indexOf(String(doc.salesOpenid)) >= 0));
  return false;
}
const PHONE_KEYS = ['driverPhone', 'phone', 'contactorPhone'], ID_KEYS = ['driverIdNo', 'idNo'];   // 存疑定夺：客户联系人电话同一个 canFullPii
function _scrubRow(x) {
  if (!x || typeof x !== 'object') return x;
  const y = Object.assign({}, x);
  PHONE_KEYS.forEach(function (k) { if (y[k]) y[k] = maskPhone(y[k]); });
  ID_KEYS.forEach(function (k) { if (y[k]) y[k] = maskId(y[k]); });
  // 隔离返修 4：看不了全号的，行上的备注、单头的地址 / 项目名这类人写的字也跑 maskText
  ['note', 'remark', 'address', 'projectName', 'projectAddress'].forEach(function (k) { if (typeof y[k] === 'string' && y[k]) y[k] = maskText(y[k]); });
  if (Array.isArray(y.rows)) y.rows = y.rows.map(function (r) { return r && typeof r === 'object' ? _scrubRow(r) : r; });
  return y;
}
// 下发前统一过这一道：看不了全号的把司机电话、证件号（单头、items[]、trucks[]、申请的 changes / snap）打码；
// 操作记录 note、状态原因、驳回原因这类人写的文字一律跑 maskText（能看全号的岗位也只在 opts.rawNotes 时给原文）
function piiScrub(me, doc, opts) {
  if (!doc || typeof doc !== 'object') return doc;
  opts = opts || {};
  const full = canFullPii(me, doc, opts.kind);
  let d = Object.assign({}, doc);
  delete d.reqId; delete d.lastReqId; delete d.doneReqId; delete d.reqTrail; delete d.doneReqs;   // 2026-09-25 审核 5bb 58：提交编号记账字段不下发
  // 2026-09-24 返修 21（审核 5e-21）：交接记录下发只留称呼、时刻、情形、原因，不带 openid（from / to / fromIds）
  if (Array.isArray(d.handover)) d.handover = d.handover.map(function (x) { return x && typeof x === 'object' ? { fromName: x.fromName || '', toName: x.toName || '', at: x.at || null, kind: x.kind || '', reason: x.reason || '', by: x.by || '' } : x; });
  delete d.decider;
  delete d.approvedHead; delete d.changeBossBy;   // 2026-09-25 审核 5aj 49j：客户存货「领导批过的单头」（全号）、批过改单的领导 openid，只给服务端判定用——出口兜一层   // 2026-09-24 F11 二次返修（审核）：业务单上的提交键不下发给任何人
  // 2026-09-25 审核 5br 58f ①：状态历史每一条带的提交编号 reqId、下一岗位 nextRole 只给服务端（F11 ⑥ 找当时状态用），不下发
  if (Array.isArray(d.stHist)) d.stHist = d.stHist.map(function (h) { if (!h || typeof h !== 'object') return h; const y = Object.assign({}, h); delete y.reqId; delete y.nextRole; return y; });
  if (!full) {
    delete d.excByOpenid; delete d.cancelByOpenid;   // 2026-09-24 返修 9：谁标的异常、谁撤的单——openid 不给领导（名字照给）
    d = _scrubRow(d);
    ['items', 'trucks', 'rows', 'actualRows'].forEach(function (k) { if (Array.isArray(d[k])) d[k] = d[k].map(function (it) { const z = _scrubRow(it); if (z && Array.isArray(z.rows)) z.rows = z.rows.map(_scrubRow); return z; }); });
    if (d.carInfo && typeof d.carInfo === 'object') d.carInfo = _scrubRow(d.carInfo);   // qPlans 卡上的「单头那组车 / 司机」预填
    if (d.changes && typeof d.changes === 'object') {
      const c = Object.assign({}, d.changes);
      if (c.fields) c.fields = _scrubRow(c.fields);
      if (Array.isArray(c.items)) c.items = c.items.map(_scrubRow);
      // 隔离返修 2：计划改单申请——changes.plan.trucks[]（连同 .rows）、changes.plan.head
      if (c.plan && typeof c.plan === 'object') {
        const p = Object.assign({}, c.plan);
        if (Array.isArray(p.trucks)) p.trucks = p.trucks.map(_scrubRow);
        if (p.head) p.head = _scrubRow(p.head);
        if (Array.isArray(p.rows)) p.rows = p.rows.map(_scrubRow);
        c.plan = p;
      }
      d.changes = c;
    }
    // 2026-09-24 第 1-2 批 D10 2-12：闻喜库上传的「异常说明」（wenxiBills[].note）——库管原文，看不了全号的（领导）打码
    if (Array.isArray(d.wenxiBills)) d.wenxiBills = d.wenxiBills.map(function (b) { return b && b.note ? Object.assign({}, b, { note: maskText(b.note) }) : b; });
    if (d.snap && typeof d.snap === 'object') { d.snap = _scrubRow(d.snap); if (Array.isArray(d.snap.items)) d.snap.items = d.snap.items.map(_scrubRow); }
    // 2026-09-25 审核 5z 49c：客户存货改单记录——每一版的单头（司机电话、备注）和对照（电话、备注那几格）也打码
    if (Array.isArray(d.versions)) d.versions = d.versions.map(function (v) {
      if (!v || typeof v !== 'object') return v;
      const w = Object.assign({}, v);
      if (w.head && typeof w.head === 'object') w.head = _scrubRow(w.head);
      if (Array.isArray(w.diff)) w.diff = w.diff.map(function (x) {
        if (!x || typeof x !== 'object') return x;
        const f = String(x.field || ''), m = function (t) { return typeof t !== 'string' ? t : (f === 'driverPhone' ? maskPhone(t) : (f === 'driverIdNo' ? maskId(t) : maskText(t))); };
        return Object.assign({}, x, { from: m(x.from), to: m(x.to) });
      });
      return w;
    });
  }
  if (!(full && opts.rawNotes)) {
    if (Array.isArray(d.logs)) d.logs = d.logs.map(function (l) { return l && l.note ? Object.assign({}, l, { note: maskText(l.note) }) : l; });
    // 2026-09-24 返修 2 / 9（审核 5a-2、5b-9）：客户存货撤单原因、标异常的类型和说明（cancelReason / excType / excNote，审核单里写作 exKind / exNote）同样是人写的字
    ['stReason', 'reviewNote', 'rejectNote', 'reason', 'remark', 'note', 'cancelReason', 'excType', 'excNote'].forEach(function (k) { if (typeof d[k] === 'string' && d[k]) d[k] = maskText(d[k]); });
    if (Array.isArray(d.stHist)) d.stHist = d.stHist.map(function (h) { return h && h.reason ? Object.assign({}, h, { reason: maskText(h.reason) }) : h; });
    // 隔离返修 1：stateView 算出来的状态行（st.reason、st.hist[].reason）也是人写的原因
    if (d.st && typeof d.st === 'object') {
      const st = Object.assign({}, d.st);
      if (typeof st.reason === 'string' && st.reason) st.reason = maskText(st.reason);
      if (Array.isArray(st.hist)) st.hist = st.hist.map(function (h) { return h && h.reason ? Object.assign({}, h, { reason: maskText(h.reason) }) : h; });
      d.st = st;
    }
    // 隔离返修 3：撤回申请原因
    if (d.wdReq && typeof d.wdReq === 'object' && d.wdReq.reason) d.wdReq = Object.assign({}, d.wdReq, { reason: maskText(d.wdReq.reason) });
    // 2026-09-25 审核 5z 49c：客户存货改单的原因、退回原因（每一版的 reason / returnNote、在等的、被退回的）也是人写的字，受 rawNotes 控制
    if (Array.isArray(d.versions)) d.versions = d.versions.map(function (v) {
      if (!v || typeof v !== 'object') return v;
      const w = Object.assign({}, v);
      ['reason', 'returnNote'].forEach(function (k) { if (typeof w[k] === 'string' && w[k]) w[k] = maskText(w[k]); });
      return w;
    });
    ['changePending', 'changeReturned'].forEach(function (k) {
      const c = d[k];
      if (c && typeof c === 'object') { const z = Object.assign({}, c); ['reason', 'note'].forEach(function (f) { if (typeof z[f] === 'string' && z[f]) z[f] = maskText(z[f]); }); d[k] = z; }
    });
  }
  return d;
}

// 改单对比的一格：字段是电话就按电话打、是证件号就按证件号打（值本身不带字样，maskText 认不出；「A → B」两边都过它）
function piiVal(label, v) {
  const l = String(label || ''), s = String(v == null ? '' : v);
  if (/证件|身份证/.test(l)) return maskId(s);
  if (/电话|手机/.test(l)) return maskPhone(s);
  return s;
}
module.exports = { piiVal: piiVal, canFullPii: canFullPii, piiScrub: piiScrub, maskPhone: maskPhone, maskId: maskId, maskKeep: maskKeep, idLike: idLike, idLike15: idLike15, maskText: maskText, piiField: piiField };
