// 每日把小程序里新传的凭证原件一并打包发邮件，让它们能落到桌面 厂边库/ 归档里。
//
// 为什么要有这个：库管在小程序里传的照片进的是微信云存储，桌面上不会自动出现，
// 每天对账就一直报「缺凭证」。云存储没有「列目录」的接口，能捞回来的只有
// **数据库里记了 fileID 的那些**——orders.photos（实物凭证）和
// orders.warehouseBill.files（库房盖章出库单）。指导价那类目前建档时没存 fileID，
// 这里捞不到，要另外改（见 README 说明）。
//
// 三条底线：
// 1. 这一段整个包在 try/catch 里，凭证出任何问题都不许拖垮流水表那封主邮件。
// 2. 只发「上次之后新出现的」，靠 counters 里一条水位记录，不新建集合。
// 3. 压缩包里带完整相对路径，桌面那边 unzip 时不覆盖已有文件。
const cloud = require('wx-server-sdk');
const JSZip = require('jszip');
const OU = require('./orgunits');

const ORDERS = 'orders';
const COUNTERS = 'counters';
const MARK_ID = 'dailyEvidenceMark';

const MAX_FILES = 40;
const MAX_BYTES = 20 * 1024 * 1024;   // 邮件附件总量上限，超了就留到明天再发

function pad(n) { return String(n).padStart(2, '0'); }
function cnDate(d) {
  const x = new Date(d.getTime() + 8 * 3600 * 1000);
  return x.getUTCFullYear() + '-' + pad(x.getUTCMonth() + 1) + '-' + pad(x.getUTCDate());
}
function compact(s) { return String(s || '').replace(/-/g, ''); }
// 文件名里不能出现的字符一律清掉（长度由调用方 .slice 控制）
function safeSeg(s) {
  return String(s || '').replace(/[\\\/:*?"<>|\r\n\t]/g, '').trim();
}
// 客户简称：剥法律后缀和行业词，保留地名前缀（跟 exportCore 的 partyShort 同一口径）
var PARTY_TAIL = ['有限责任公司', '股份有限公司', '集团有限公司', '有限公司', '分公司', '集团',
                  '建筑材料', '供应链管理', '供应链', '建材', '商贸', '贸易', '实业',
                  '物资', '钢铁', '工程', '科技', '建设'];
function partyShort(s) {
  var t = String(s || '').trim();
  if (!t) return '';
  for (var i = 0; i < 4; i++) {
    var cut = false;
    for (var k = 0; k < PARTY_TAIL.length; k++) {
      var w = PARTY_TAIL[k];
      if (t.length > w.length && t.slice(-w.length) === w) { t = t.slice(0, -w.length); cut = true; break; }
    }
    if (!cut) break;
  }
  return t.slice(0, 10);
}
// cloud://...xxx.jpg -> jpg；认不出就当 jpg，宁可后缀错也别做出个没后缀的文件
function extOf(fileID) {
  const m = String(fileID || '').match(/\.([A-Za-z0-9]{1,5})(?:\?|$)/);
  return m ? m[1].toLowerCase() : 'jpg';
}
function tsOf(v) {
  if (!v) return 0;
  const t = new Date(v).getTime();
  return isNaN(t) ? 0 : t;
}

// 水位：上次发到哪个时刻。还没有水位（头一回跑）退回 3 天前。
// 2026-09-28 V4 存疑 5（第十二轮；Codex 云测试）：读报错不再当没有水位退回 3 天前（会把发过的凭证重发一遍），照抛——外层记「凭证打包失败」，本次只发流水表
async function readMark(db) {
  const fallback = Date.now() - 3 * 24 * 3600 * 1000;
  let r;
  try {
    r = await db.collection(COUNTERS).where({ _id: MARK_ID }).get();
  } catch (e) {
    if (e && e.errCode === -502005) return fallback;
    throw e;
  }
  const d = (r && r.data && r.data[0]) || null;
  const at = tsOf(d && d.at);
  return at > 0 ? at : fallback;
}
// 2026-09-28 V4 存疑 5（第十二轮；Codex 云测试）：写失败不吞，照抛给调用方记「凭证水位没写上」（原来吞了，那句提示永远出不来）
async function writeMark(db, at) {
  // data 里**不能带 _id**：doc(id).set() 时云端报 -501007「不能更新_id的值」，
  // 水位就一直没推进，每天把同一批凭证重发一遍（2026-09-02 云端测试日志里抓到的）。
  await db.collection(COUNTERS).doc(MARK_ID).set({ data: { at: new Date(at) } });
}

// 名字太长只截主体、后缀留着（2026-09-11：旧版把「.jpg」一起截没了，桌面落下一堆没后缀、没单号的文件）
function keepExt(name, max) {
  const i = name.lastIndexOf('.');
  if (name.length <= max || i < 0) return name.slice(0, max);
  const ext = name.slice(i);
  return name.slice(0, max - ext.length) + ext;
}
// 把一张待发的凭证描述成 { fileID, path }，path 是它在桌面 厂边库/ 下的相对位置。
function planFor(order, since) {
  const out = [];
  // 问1004-28（审核裁）：凭证包与经营数字同口径只含自营；集采、本部单的凭证不进 MAIL_TO 那封信
  if (OU.isConsignUnit(order.stockOwner)) return [];
  const day = String(order.date || '').slice(0, 10);
  const ym = day.slice(0, 7) || cnDate(new Date()).slice(0, 7);

  // 单号：**必须是完整单号，否则文件名等于没写单号**（2026-09-02 栽的）。
  // 提货单号那一栏是人手填的，库里真出现过只填「SJTH」「SJTH-」的，命名照抄，
  // 归档出来一个叫「出库单-山西立昂钢铁-20260831-SJTH.jpg」的文件——
  // 对账脚本按单号找凭证，永远找不到它，于是天天报「一张盖章出库单都没有」。
  // 形状不合格就退回本方单号（它是系统发的，一定合格）。
  const CODE_RE = /^(SJTH|XS)-\d{6}-\d{3}$/;
  const codeOf = function (raw) {
    const t = String(raw || '').trim();
    return CODE_RE.test(t) ? t : String(order.code || order._id || '');
  };

  // 一、库房盖章出库单：归档口径最明确的一类，直接进 09-我方销售结算单/
  //
  // **一车一张，全部打包**（2026-09-02 改）。以前只读单头那一个 `warehouseBill`，
  // 一单三车也只归一张——归档目录里永远缺两张，自动核账天天报「缺盖章件」，
  // 而根子是系统压根没存下另外两张。现在遍历 `warehouseBills`，每辆车一份，
  // 文件名带各自的车牌，天然不重名。老单只有单头那一份，wbBillsOf 会把它当第一辆车带出来。
  const wbList = (Array.isArray(order.warehouseBills) && order.warehouseBills.length)
    ? order.warehouseBills
    : (order.warehouseBill && order.warehouseBill.at ? [order.warehouseBill] : []);
  wbList.forEach(function (wb) {
    if (!(wb && Array.isArray(wb.files) && wb.files.length)) return;
    const at = tsOf(wb.at);
    if (at > since) {
      const ship = compact(wb.shipDate || day);
      const ticket = safeSeg(codeOf(order.ticketNo || wb.billNo));
      // 车牌单头可能是「晋A12345 等 2 车」，取第一个真车牌，别把「等」「车」写进文件名
      const truck = safeSeg(String(wb.truck || order.truck || '').split(/[\s,，、]+/)[0] || '');
      const who = partyShort(order.party);
      wb.files.forEach(function (fid, i) {
        const tail = wb.files.length > 1 ? '-' + (i + 1) : '';
        const name = ['出库单', who, ship, ticket, truck].filter(Boolean).join('-') + tail + '.' + extOf(fid);
        out.push({ fileID: fid, path: '09-我方销售结算单/' + ym + '/' + keepExt(name, 80), at: at });
      });
    }
  });

  // 二、实物凭证照片：入库、直发、补录都可能有，归到哪个正式目录不好一概而论，
  // 所以统一落 99-临时/小程序凭证/，由人看过再挪。宁可放临时区，也不猜错归档位置。
  if (Array.isArray(order.photos) && order.photos.length) {
    const at = tsOf(order.verifyTime) || tsOf(order.createTime) || tsOf(order.date);
    if (at > since) {
      const ticket = safeSeg(codeOf(order.ticketNo));
      const truck = safeSeg(String(order.truck || '').split(/[\s,，、]+/)[0] || '');
      order.photos.forEach(function (fid, i) {
        const tail = order.photos.length > 1 ? '-' + (i + 1) : '';
        const name = ['凭证', compact(day), ticket, truck].filter(Boolean).join('-') + tail + '.' + extOf(fid);
        out.push({ fileID: fid, path: '99-临时/小程序凭证/' + ym + '/' + keepExt(name, 80), at: at });
      });
    }
  }
  return out;
}

// 返回 { buf, count, names, skipped } 或 null（没有新凭证）。任何异常都往上抛给调用方吞掉。
async function buildEvidenceZip(startDate) {
  const db = cloud.database();
  const _ = db.command;
  const since = await readMark(db);
  const now = Date.now();

  // 取数窗口比水位再往前放一周：单据 date 是业务日期，凭证可能隔几天才补传上来。
  const from = cnDate(new Date(Math.min(since, now) - 7 * 24 * 3600 * 1000));
  const lo = from < startDate ? from : startDate;

  const orders = [];
  for (let skip = 0; ; skip += 1000) {
    if (skip >= 20000) {   // 2026-10-03 A2-4：原来到 2000 张静默截断，后面的单凭证不核；改每页 1000、到两万张明确失败（外层记「凭证打包失败」，水位不前移）
      const p1 = await db.collection(ORDERS).where({ voided: _.neq(true), date: _.gte(lo) }).orderBy('date', 'asc').orderBy('_id', 'asc').skip(skip).limit(1).get();
      if (((p1 && p1.data) || []).length) throw new Error('凭证窗口超过 20000 张单没读全');
      break;
    }
    const r = await db.collection(ORDERS)
      .where({ voided: _.neq(true), date: _.gte(lo) })
      // 2026-09-26 审核 5el ⑤ 77b：skip 翻页一律带 orderBy('_id') 兜底排序（不排序两页之间顺序不定，会漏会重）
      .orderBy('date', 'asc').orderBy('_id', 'asc').skip(skip).limit(1000).get();
    const arr = (r && r.data) || [];
    orders.push.apply(orders, arr);
    if (arr.length < 1000) break;
  }

  let plan = [];
  orders.forEach(function (o) { plan = plan.concat(planFor(o, since)); });
  if (!plan.length) return null;

  plan.sort(function (a, b) { return a.at - b.at; });

  const zip = new JSZip();
  const names = [];
  const skipped = [];
  let bytes = 0, count = 0, high = since;
  // 第一张没发成的凭证时间：水位不许越过它，否则它（以及同一时刻之后下载失败的）永远不会再发
  let firstMiss = Infinity;
  const miss = function (item, why) { skipped.push(item.path + why); if (item.at < firstMiss) firstMiss = item.at; };

  for (const item of plan) {
    if (count >= MAX_FILES || bytes >= MAX_BYTES) { miss(item, ''); continue; }
    let content;
    try {
      const d = await cloud.downloadFile({ fileID: item.fileID });
      content = d && d.fileContent;
    } catch (e) {
      miss(item, '（下载失败：' + (e && e.message) + '）');
      continue;
    }
    if (!content || !content.length) { skipped.push(item.path + '（空文件）'); continue; }
    if (bytes + content.length > MAX_BYTES) { miss(item, ''); continue; }
    zip.file(item.path, content);
    bytes += content.length;
    count += 1;
    names.push(item.path);
    if (item.at > high) high = item.at;
  }

  // 2026-10-04 C8/C9 补核（d740）：一张都没进包、却有下载失败 / 超量的——原来回 null，正文、notes、manifest 都不提，像「没有新凭证」；改成照抛，外层记「凭证打包失败」，水位不动
  if (!count && firstMiss !== Infinity) throw new Error('凭证 ' + skipped.length + ' 张一张都没取到');
  if (!count) return null;

  const buf = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
  // 水位推到「真发出去的最后一张」，但不越过第一张没发成的（宁可明天重复发几张，不漏）。
  // 由调用方在批次文件和 manifest 都上传成功之后再 commit（2026-09-24 S6 4-5：原来跟着邮件发出，改成跟上传走）：上传失败时水位不动，明天整包重来。
  const mark = Math.min(high, firstMiss === Infinity ? high : firstMiss - 1);
  return { buf: buf, count: count, names: names, skipped: skipped, bytes: bytes,
    commit: function () { return mark > since ? writeMark(db, mark) : Promise.resolve(); } };
}

exports.buildEvidenceZip = buildEvidenceZip;
