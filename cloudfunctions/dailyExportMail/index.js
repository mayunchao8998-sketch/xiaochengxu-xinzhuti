// 每日定时导出闻喜库出入库流水表，邮件发给用户，不经过任何人工操作。
// 触发方式：config.json 里配的 timer 触发器（无 openid 上下文，不能走 export 云函数的
// 用户鉴权那条路），所以只借用 export/index.js 导出的 buildFlowSheet 拿工作表对象，
// 自己另起一份最小化的打包+发邮件逻辑，不碰 export 云函数原有的权限校验/上传分支。
const cloud = require('wx-server-sdk');
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const XLSX = require('xlsx-js-style');
const nodemailer = require('nodemailer');
const { buildFlowSheet } = require('./exportCore.js');
const { buildEvidenceZip } = require('./evidence.js');
const { buildDailyReport } = require('./report.js');
const { buildPriceBook } = require('./prices.js');
const { buildPickupBook } = require('./pickupList.js');
const { buildArrivalBook } = require('./arrivalList.js');

const WH = '闻喜库';

function pad(n) { return String(n).padStart(2, '0'); }
// 云函数跑在 UTC，统一 +8 小时按北京时间取"今天"，跟小程序里显示的时间对齐（与 export 一致）。
function prevDayCN(ymd) {
  const t = Date.parse(String(ymd) + 'T00:00:00Z') - 86400000;
  return new Date(t).toISOString().slice(0, 10);
}
function todayCN() {
  const x = new Date(Date.now() + 8 * 3600 * 1000);
  return x.getUTCFullYear() + '-' + pad(x.getUTCMonth() + 1) + '-' + pad(x.getUTCDate());
}


// ── 附件上传到云存储 + 拿临时下载链接（09-10 第 4 条：03 文件夹断更修复）──
// 上传到 exports/YYYY-MM/<文件名>，拿 getTempFileURL（有效期 2 小时，够自动核账下载）
async function uploadAndGetUrl(buf, fileName, date) {
  const ym = date.slice(0, 7).replace('-', '');  // "202609"
  const cloudPath = 'exports/' + ym + '/' + fileName;
  try {
    const upRes = await cloud.uploadFile({
      cloudPath: cloudPath,
      fileContent: buf
    });
    if (!upRes || !upRes.fileID) return null;
    const urlRes = await cloud.getTempFileURL({ fileList: [upRes.fileID] });
    if (urlRes && urlRes.fileList && urlRes.fileList[0] && urlRes.fileList[0].tempFileURL) {
      return { fileID: upRes.fileID, url: urlRes.fileList[0].tempFileURL, cloudPath: cloudPath };
    }
    return { fileID: upRes.fileID, url: null, cloudPath: cloudPath };
  } catch (e) {
    console.error('上传云存储失败 ' + fileName + '：', e && e.stack);
    return null;
  }
}

exports.main = async (event) => {
  // 只许定时触发器调（2026-09-17 上线前检查）：触发器调用没有 OPENID；
  // 有 OPENID 说明是小程序端直接 callFunction，不查库、不发信。
  if (cloud.getWXContext().OPENID) return { ok: false, msg: '仅限定时任务触发' };
  const end = todayCN();
  // 往前取 90 天，不是「本月 1 日至今」。原来那个写法一跨月就出事：9 月 2 日导出来的表
  // 只有 9-01~9-02 两天，而桌面大表是全量的，对账第五节逐项比下来全是假红
  // （2026-09-02 实测）。90 天足够覆盖在库货的完整进出，又不至于让附件太大。
  const st = new Date(Date.now() + 8 * 3600 * 1000 - 90 * 86400 * 1000);
  const start = st.getUTCFullYear() + '-' + pad(st.getUTCMonth() + 1) + '-' + pad(st.getUTCDate());

  const ws = await buildFlowSheet(start, end, '定时任务');
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, '出入库流水表');
  const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
  const fileName = WH + '-出入库流水表-' + end.replace(/-/g, '') + '.xlsx';

  // SMTP 账号密码从环境变量读，云函数代码里不写任何密钥——去云开发控制台
  // 「云函数 → dailyExportMail → 环境变量」配置，Claude 不经手这几个值。
  const host = process.env.SMTP_HOST;
  const port = Number(process.env.SMTP_PORT || 465);
  const secure = String(process.env.SMTP_SECURE || 'true') === 'true';
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;
  const to = process.env.MAIL_TO || '';   // 不再兜底到写死的个人邮箱：没配就和 SMTP 没配一样跳过
  // 2026-09-17 马超：不再固定抄送自动核账邮箱（信里有全量成本和客户），只发 MAIL_TO
  const toList = String(to).split(',').map(function (x) { return x.trim(); }).filter(Boolean);
  const toAll = toList.join(',');

  if (!to) {
    console.error('MAIL_TO 环境变量没配，本次没发邮件');
    return { ok: false, msg: 'MAIL_TO 环境变量未配置，去云开发控制台补上' };
  }
  if (!host || !user || !pass) {
    console.error('SMTP 环境变量没配全，本次没发邮件：', { host: !!host, user: !!user, pass: !!pass });
    return { ok: false, msg: 'SMTP 环境变量未配置（SMTP_HOST/SMTP_USER/SMTP_PASS），去云开发控制台补上' };
  }

  // ---- base64 内嵌：让自动核账任务直接从邮件正文解码文件（2026-09-03 改） ----
  // 邮件附件照发（手机上直接看），同时把文件 base64 编码嵌在正文里。
  // 自动核账那边读邮件正文、按标记提取 base64、解码写回 Mac，daily_sync 照跑。
  // 不再走云存储+临时链接（tcb.qcloud.la 从外部工具全部不可达，2026-09-03 实测）。
  const B64_LIMIT = 6 * 1024 * 1024; // 单文件超 6MB 不内嵌（附件照发）
  const inlineFiles = []; // { type, name, b64 }

  function tryInline(type, buffer, name) {
    if (buffer.length <= B64_LIMIT) {
      inlineFiles.push({ type: type, name: name, b64: buffer.toString('base64') });
    } else {
      console.log(name + ' 超 ' + B64_LIMIT + ' 字节，不内嵌（附件照发）');
    }
  }

  // 流水表一定有，先内嵌
  tryInline('flow', buf, fileName);

  // 小程序里传的凭证原件（盖章出库单、实物照片）进的是云存储，桌面归档看不见，
  // 每天对账就一直报缺凭证。这里把「上次之后新出现的」打个包一起发。
  // 整段吞异常：凭证有任何问题都不能让流水表这封主邮件发不出去。
  const attachments = [{ filename: fileName, content: buf }];
  let evidenceNote = '';
  let evCommit = null;
  try {
    const ev = await buildEvidenceZip(start);
    if (ev) evCommit = ev.commit;
    if (ev) {
      const zipName = WH + '-凭证-' + end.replace(/-/g, '') + '.zip';
      attachments.push({ filename: zipName, content: ev.buf });
      tryInline('evidence', ev.buf, zipName);
      evidenceNote = '\n\n另附 ' + zipName + '：' + ev.count + ' 份新凭证。\n'
        + ev.names.map(function (n) { return '  ' + n; }).join('\n')
        + (ev.skipped.length ? ('\n本次没发（超量或下载失败，明天会再试）：\n'
            + ev.skipped.map(function (n) { return '  ' + n; }).join('\n')) : '');
    }
  } catch (e) {
    console.error('凭证打包失败，本次只发流水表：', e && e.stack);
    evidenceNote = '\n\n（凭证打包这一步出错了，本次只有流水表，详情见云函数日志。）';
  }

  // 指导价：小程序是正本，桌面大表那张「指导价」页原来要人工再录一遍，两边从 8-28 起就断了。
  // 随对账邮件一起发出来，桌面 sync_prices_from_mp.py 按天拉齐，不用再回头问人要报价单。
  // 同样吞异常：指导价出问题不能让流水表这封主邮件发不出去。
  let priceNote = '';
  try {
    const pb = await buildPriceBook();
    if (pb && pb.count) {
      const pName = WH + '-指导价-' + end.replace(/-/g, '') + '.xlsx';
      attachments.push({ filename: pName, content: pb.buf });
      tryInline('price', pb.buf, pName);
      priceNote = '\n\n另附 ' + pName + '：' + pb.count + ' 行，最新一期 ' + pb.last
        + '。';
    }
  } catch (e) {
    console.error('指导价导出失败，本次不附：', e && e.stack);
    priceNote = '\n\n（指导价那张表这次没导出来，详情见云函数日志。）';
  }

  // 提货单 + 凭证清单（2026-09-06 方案甲）：轻量表落 Mac、按 SJTH 单号对应大表；照片本体留微信云、不搬 Mac。
  let pickupNote = '';
  try {
    const pk = await buildPickupBook(start, end);
    if (pk && pk.count) {
      const pkName = WH + '-提货单与凭证清单-' + end.replace(/-/g, '') + '.xlsx';
      attachments.push({ filename: pkName, content: pk.buf });
      tryInline('pickup', pk.buf, pkName);
      pickupNote = '\n\n另附 ' + pkName + '：' + pk.count + ' 张提货单、' + pk.lines
        + ' 行明细：「提货明细」逐单逐行，「凭证清单」记每车传了几张照片。';
    }
  } catch (e) {
    console.error('提货单/凭证清单导出失败，本次不附：', e && e.stack);
    pickupNote = '\n\n（提货单与凭证清单这次没导出来，详情见云函数日志。）';
  }

  // 到货通知单（2026-09-05）：当天导入建龙发货表建的入库单，按 DH 号一号一张，落 Mac、对大表。
  let arrivalNote = '';
  try {
    const ar = await buildArrivalBook(start, end);
    if (ar && ar.count) {
      const arName = WH + '-到货通知单-' + end.replace(/-/g, '') + '.xlsx';
      attachments.push({ filename: arName, content: ar.buf });
      tryInline('arrival', ar.buf, arName);
      arrivalNote = '\n\n另附 ' + arName + '：' + ar.count + ' 张到货通知单，按到货通知单号一号一页；'
        + '发闻喜库的正本仍由库管在小程序里导出转发。';
    }
  } catch (e) {
    console.error('到货通知单导出失败，本次不附：', e && e.stack);
    arrivalNote = '\n\n（到货通知单这次没导出来，详情见云函数日志。）';
  }

  // 构造 [AUTODOWNLOAD] 块——base64 内嵌，每个文件用 [FILE:type:name]...[/FILE] 包裹
  let downloadBlock = '';
  if (inlineFiles.length) {
    var parts = [];
    for (var i = 0; i < inlineFiles.length; i++) {
      var f = inlineFiles[i];
      parts.push('[FILE:' + f.type + ':' + f.name + ']\n' + f.b64 + '\n[/FILE]');
    }
    downloadBlock = '\n\n[AUTODOWNLOAD]\n' + parts.join('\n') + '\n[/AUTODOWNLOAD]';
  }

  // ── 附件上传云存储，拿下载链接写进邮件（09-10 第 4 条）──
  // 03 文件夹 9 月 5 日后断更的根因：附件要马超手动存，他没存。
  // 现在每个附件传云存储，链接写进正文，自动核账任务 curl 下载。
  const uploadResults = [];
  for (var ai = 0; ai < attachments.length; ai++) {
    var att = attachments[ai];
    var upRes = await uploadAndGetUrl(att.content, att.filename, end).catch(function () { return null; });
    if (upRes) uploadResults.push({ name: att.filename, url: upRes.url, cloudPath: upRes.cloudPath, fileID: upRes.fileID });
  }
  // 「改过」提醒（2026-09-18）：单据在小程序里被改过之后，之前导出的表就不是最新的了。
  // 这封信里点一句，收信的人才知道**该重导哪个月**，不用整年重来。
  // 只报事实、不动任何人的表（改别人电脑上的 Excel 太危险，方案见交接清单「大表同步」）。
  let editedNote = '';
  try {
    const _db = cloud.database();
    const _cmd = _db.command;
    const ed = await _db.collection('orders')
      .where({ voided: _cmd.neq(true), editCount: _cmd.gt(0) })
      .field({ date: true, code: true, editCount: true, lastEdit: true })
      .orderBy('date', 'desc').limit(200).get();
    const recent = (ed.data || []).filter(function (o) {
      const t = o.lastEdit && o.lastEdit.at ? new Date(o.lastEdit.at) : null;
      return t && (Date.now() - t.getTime()) <= 7 * 86400000;   // 最近 7 天改过的
    });
    if (recent.length) {
      const byM = {};
      recent.forEach(function (o) { const m = String(o.date || '').slice(0, 7); byM[m] = (byM[m] || 0) + 1; });
      const ms = Object.keys(byM).sort().reverse().map(function (m) { return m + ' 共 ' + byM[m] + ' 张'; });
      editedNote = '\n\n── 近 7 天有单据被改过 ──\n'
        + recent.length + ' 张单经审批后改过（' + ms.join('，') + '）。'
        + '这几个月的流水表、收发存和对账表需要重新导一份，旧的那份数已经不对了。';
    }
  } catch (e) { console.error('改过提醒统计失败（不影响发信）', e && e.message); }

  let downloadLinks = '';
  if (uploadResults.length) {
    var lines = uploadResults.map(function (r) {
      return r.url
        ? '[下载] ' + r.name + ' ' + r.url
        : '[云存储] ' + r.name + ' （临时链接获取失败，fileID: ' + r.fileID + '）';
    });
    downloadLinks = '\n\n── 附件下载链接（2 小时有效）──\n' + lines.join('\n');
  }

  const transporter = nodemailer.createTransport({ host, port, secure, auth: { user, pass } });
  // 走查 M5（2026-09-18 定稿）：**正文里一处本机路径、内部目录名都不留**。
  // 原来是「多人收件不发、单人挪到末尾」，那是把风险寄托在「今天恰好只有一个收件人」上；
  // 这封信每天自动发，收件人随时可能变多。排障线索一律只留「详情见云函数日志」。
  // 下面这道正则是兜底：以后谁又把路径写回正文，这里再拦一次。
  const localRe = /[^\n]*(sync_prices_from_mp\.py|库存台账|不往 Mac 搬|落 Mac|大表|云端地址|\/Users\/)[^\n]*/g;
  const strip = function (t) { return String(t || '').replace(localRe, '').replace(/[ \t]+\n/g, '\n'); };
  await transporter.sendMail({
    from: user,
    to: toAll,
    subject: '闻喜库出入库流水表 ' + end,
    text: '附件是今天自动导出的出入库流水表（' + start + ' 至 ' + end + '），供每日对账用。'
      + strip(evidenceNote) + strip(priceNote) + strip(pickupNote) + strip(arrivalNote) + strip(editedNote)
      + downloadLinks + downloadBlock,
    attachments: attachments,
  });
  // 主邮件发出去了才推进凭证水位（发信失败时这批凭证明天整包重来）
  if (evCommit) { try { await evCommit(); } catch (e) { console.error('凭证水位写入失败（明天会重复发这批）', e && e.message); } }

  // ---- 第二封：发给领导的经营日报 ----
  // 跟对账那封分开发：领导要的是「今天进了多少出了多少赚了多少、有什么要办的」，
  // 不需要流水表 xlsx 和凭证 zip；对账那封要附件，收件人也不是同一个人。
  // 整段吞异常：日报出问题绝不能连累对账那封主邮件（它已经发出去了）。
  // 收件人分两档（2026-09-02 用户定：「给领导的邮件内容再让我审一次再说」）：
  //   · REPORT_TO 没配 → 只发给马自己，标题打「待审」。他看过、点头之后再去云开发控制台
  //     配上领导邮箱，一个环境变量就切成正式发送，代码一个字不用改。
  //   · 配了 → 发给那个地址，抄送马。
  // 默认不往外发。宁可他每天多收一封，也不能没人审过就往领导信箱里塞数。
  const bossTo = process.env.REPORT_TO || '';
  let report = null;
  try {
    // 日报统计前一天（马超 2026-09-17）：每天 9:30 发，当天才过了半个上午，统计昨天整天
    const rep = await buildDailyReport(prevDayCN(end));
    // 发给领导要同时满足两条：配了 REPORT_TO，且数字自检全过。
    // 自检没过就只发给马、标题写明白——宁可领导今天没收到，也不发一封数对不上的信出去。
    // （2026-09-02 用户定：「给发的时候一定要自检数字」；同日又定：自检明细不给领导看，
    //   所以它从信里挪走，改成一道发不发得出去的闸。）
    const toBoss = !!bossTo && rep.ok;
    const why = !bossTo ? '【待审·未发给领导】' : (rep.ok ? '' : '【数字自检未通过·未发给领导】');
    const head = !bossTo
      ? '这封是日报草稿，只发给你，没有发给领导。内容确认没问题之后，去云开发控制台给'
        + ' dailyExportMail 配一个环境变量 REPORT_TO=领导邮箱，从明天起就自动发过去（抄送你）。\n'
        + '——————————————\n\n'
      : (rep.ok ? '' :
        '今天的数字自检没通过，这封**没有**发给领导，只发给你。下面最后一段列了哪几项不对，'
        + '处理完可以手动补发。\n——————————————\n\n');
    await transporter.sendMail({
      from: user,
      to: toBoss ? bossTo : to,
      cc: toBoss ? to : undefined,   // 正式发送时抄送马，他要能看到领导收到的是什么
      subject: why + rep.subject,
      // 领导那版不带自检；发给马的一律带上，他得看见哪一项不对
      text: head + (toBoss ? rep.text : rep.selfText),
      // HTML 版只给领导那封（手机上一眼看得清）。纯文本仍一起发：
      // 客户端不认 HTML 时退回文本，不会变成空白信。
      // 给马那封是要核数的，纯文本更好扫，不套版。
      html: toBoss ? rep.html : undefined,
    });
    report = { to: toBoss ? bossTo : to, draft: !toBoss, checksOk: rep.ok, day: end,
               out: rep.brief.out, inn: rep.brief.inn, alerts: rep.brief.alerts.length };
  } catch (e) {
    console.error('经营日报发送失败（对账邮件已正常发出）：', e && e.stack);
    report = { error: String((e && e.message) || e) };
  }

  return { ok: true, fileName, to, evidence: attachments.length - 1, uploaded: uploadResults.length,
           inlineFiles: inlineFiles.length, report: report };
};
