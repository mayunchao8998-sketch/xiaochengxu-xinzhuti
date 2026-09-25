// 每日定时导出闻喜库出入库流水表，邮件发给用户，不经过任何人工操作。
// 触发方式：config.json 里配的 timer 触发器（无 openid 上下文，不能走 export 云函数的
// 用户鉴权那条路），所以只借用 export/index.js 导出的 buildFlowSheet 拿工作表对象，
// 自己另起一份最小化的打包+发邮件逻辑，不碰 export 云函数原有的权限校验/上传分支。
const cloud = require('wx-server-sdk');
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const XLSX = require('xlsx-js-style');
const nodemailer = require('nodemailer');
const { buildFlowSheet, buildCustStockBook } = require('./exportCore.js');
const crypto = require('crypto');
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
// 2026-09-25 审核 5g-3：截至时刻只由「这一刻的绝对时间」按北京时间（UTC+8）显式算，不看云函数容器时区、也不看触发器按哪个时区配——
// 同一个时刻不管从哪儿触发，截至时刻都一样。返回 { tag: 'YYYYMMDD-HHMM', at: 'YYYY-MM-DDTHH:MM:SS+08:00' }
function cutoffOf(ms) {
  const bj = new Date(Number(ms) + 8 * 3600 * 1000);
  return { tag: bj.toISOString().slice(0, 16).replace(/[-:]/g, '').replace('T', '-'), at: bj.toISOString().slice(0, 19) + '+08:00' };
}
function todayCN() {
  const x = new Date(Date.now() + 8 * 3600 * 1000);
  return x.getUTCFullYear() + '-' + pad(x.getUTCMonth() + 1) + '-' + pad(x.getUTCDate());
}


// ── 附件上传到云存储 + 拿临时下载链接（09-10 第 4 条：03 文件夹断更修复）──
// 2026-09-24 同步线 S6 4-2 / 4-3：路径改成每批独立目录 exports/YYYYMM/{exportId}/文件名（写完不动，同一天重导是另一个 exportId、另一个目录，不覆盖）；
// 上传失败不再吞成 null 了事——回 { failed:true }，调用方据此不写 manifest、不推水位
async function uploadAndGetUrl(buf, cloudPath) {
  try {
    const upRes = await cloud.uploadFile({ cloudPath: cloudPath, fileContent: buf });
    if (!upRes || !upRes.fileID) return { failed: true, cloudPath: cloudPath };
    const urlRes = await cloud.getTempFileURL({ fileList: [upRes.fileID] }).catch(function () { return null; });
    const u = urlRes && urlRes.fileList && urlRes.fileList[0] && urlRes.fileList[0].tempFileURL;
    return { fileID: upRes.fileID, url: u || null, cloudPath: cloudPath };
  } catch (e) {
    console.error('上传云存储失败 ' + cloudPath + '：', e && e.stack);
    return { failed: true, cloudPath: cloudPath };
  }
}
function sha256(buf) { return crypto.createHash('sha256').update(buf).digest('hex'); }
// 流水表的行数、吨数（入库、出库分开）：Mac 端读完文件自己算一遍，对不上就报红
function flowCounts(ws) {
  const aoa = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' });
  const c = { rowCountIn: 0, rowCountOut: 0, sumWeightIn: 0, sumWeightOut: 0 };
  aoa.forEach(function (r) {
    if (typeof r[0] !== 'number') return;   // 只数明细行（序号是数字），标题、合计、墓碑不算
    const inn = String(r[2]) === '入库';
    c[inn ? 'rowCountIn' : 'rowCountOut']++;
    c[inn ? 'sumWeightIn' : 'sumWeightOut'] = Number((c[inn ? 'sumWeightIn' : 'sumWeightOut'] + Number(r[14] || 0)).toFixed(3));
  });
  return c;
}

exports.main = async (event) => {
  // 只许定时触发器调（2026-09-17 上线前检查）：触发器调用没有 OPENID；
  // 有 OPENID 说明是小程序端直接 callFunction，不查库、不发信。
  if (cloud.getWXContext().OPENID) return { ok: false, msg: '仅限定时任务触发' };
  // 2026-09-24 r89 d296：记下本批开始取数的时刻——下一批的 changesSince 从这里算起（取数之后才发生的改动也算进下一批，不漏）
  const startedAtMs = Date.now();
  const notes = [];
  const end = todayCN();
  // 往前取 90 天，不是「本月 1 日至今」。原来那个写法一跨月就出事：9 月 2 日导出来的表
  // 只有 9-01~9-02 两天，而桌面大表是全量的，对账第五节逐项比下来全是假红
  // （2026-09-02 实测）。90 天足够覆盖在库货的完整进出，又不至于让附件太大。
  const st = new Date(Date.now() + 8 * 3600 * 1000 - 90 * 86400 * 1000);
  const start = st.getUTCFullYear() + '-' + pad(st.getUTCMonth() + 1) + '-' + pad(st.getUTCDate());
  // 2026-09-24 同步线 S6 4-4：截至时刻，北京时间带时区
  const cut = cutoffOf(startedAtMs);
  const cutoffTag = cut.tag, cutoffAt = cut.at;

  // ══ 一、生成（所有文件先在内存里生成好）══
  const ws = await buildFlowSheet(start, end, '定时任务');
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, '出入库流水表');
  const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
  const fileName = WH + '-出入库流水表-' + end.replace(/-/g, '') + '.xlsx';
  const files = [Object.assign({ kind: 'flow', name: fileName, buf: buf }, flowCounts(ws))];

  // ---- base64 内嵌：让自动核账任务直接从邮件正文解码文件（2026-09-03 改） ----
  // 邮件附件照发（手机上直接看），同时把文件 base64 编码嵌在正文里。
  // 自动核账那边读邮件正文、按标记提取 base64、解码写回 Mac，daily_sync 照跑。
  const B64_LIMIT = 6 * 1024 * 1024; // 单文件超 6MB 不内嵌（附件照发）
  const inlineFiles = []; // { type, name, b64 }
  function tryInline(type, buffer, name) {
    if (buffer.length <= B64_LIMIT) inlineFiles.push({ type: type, name: name, b64: buffer.toString('base64') });
    else console.log(name + ' 超 ' + B64_LIMIT + ' 字节，不内嵌（附件照发）');
  }
  tryInline('flow', buf, fileName);

  // 小程序里传的凭证原件（盖章出库单、实物照片）进的是云存储，桌面归档看不见，
  // 每天对账就一直报缺凭证。这里把「上次之后新出现的」打个包一起发。
  // 整段吞异常：凭证有任何问题都不能让流水表这批导不出去。
  let evidenceNote = '';
  let evCommit = null;
  try {
    const ev = await buildEvidenceZip(start);
    if (ev) evCommit = ev.commit;
    if (ev) {
      const zipName = WH + '-凭证-' + end.replace(/-/g, '') + '.zip';
      files.push({ kind: 'evidence', name: zipName, buf: ev.buf, rowCount: ev.count });
      tryInline('evidence', ev.buf, zipName);
      evidenceNote = '\n\n另附 ' + zipName + '：' + ev.count + ' 份新凭证。\n'
        + ev.names.map(function (n) { return '  ' + n; }).join('\n')
        + (ev.skipped.length ? ('\n本次没发（超量或下载失败，明天会再试）：\n'
            + ev.skipped.map(function (n) { return '  ' + n; }).join('\n')) : '');
    }
  } catch (e) {
    console.error('凭证打包失败，本次只发流水表：', e && e.stack);
    evidenceNote = '\n\n（凭证打包这一步出错了，本次只有流水表，详情见云函数日志。）';
    notes.push('凭证打包失败');
  }

  // 指导价：小程序是正本，桌面大表那张「指导价」页原来要人工再录一遍，两边从 8-28 起就断了。
  // 随对账邮件一起发出来，桌面 sync_prices_from_mp.py 按天拉齐，不用再回头问人要报价单。
  let priceNote = '';
  try {
    const pb = await buildPriceBook();
    if (pb && pb.count) {
      const pName = WH + '-指导价-' + end.replace(/-/g, '') + '.xlsx';
      files.push({ kind: 'price', name: pName, buf: pb.buf, rowCount: pb.count });
      tryInline('price', pb.buf, pName);
      priceNote = '\n\n另附 ' + pName + '：' + pb.count + ' 行，最新一期 ' + pb.last + '。';
    }
  } catch (e) {
    console.error('指导价导出失败，本次不附：', e && e.stack);
    priceNote = '\n\n（指导价那张表这次没导出来，详情见云函数日志。）';
    notes.push('指导价没导出');
  }

  // 提货单 + 凭证清单（2026-09-06 方案甲）：轻量表落 Mac、按 SJTH 单号对应大表；照片本体留微信云、不搬 Mac。
  let pickupNote = '';
  try {
    const pk = await buildPickupBook(start, end);
    if (pk && pk.count) {
      const pkName = WH + '-提货单与凭证清单-' + end.replace(/-/g, '') + '.xlsx';
      files.push({ kind: 'pickup', name: pkName, buf: pk.buf, rowCount: pk.lines });
      tryInline('pickup', pk.buf, pkName);
      pickupNote = '\n\n另附 ' + pkName + '：' + pk.count + ' 张提货单、' + pk.lines
        + ' 行明细：「提货明细」逐单逐行，「凭证清单」记每车传了几张照片。';
    }
  } catch (e) {
    console.error('提货单/凭证清单导出失败，本次不附：', e && e.stack);
    pickupNote = '\n\n（提货单与凭证清单这次没导出来，详情见云函数日志。）';
    notes.push('提货单与凭证清单没导出');
  }

  // 到货通知单（2026-09-05）：当天导入建龙发货表建的入库单，按 DH 号一号一张，落 Mac、对大表。
  let arrivalNote = '';
  try {
    const ar = await buildArrivalBook(start, end);
    if (ar && ar.count) {
      const arName = WH + '-到货通知单-' + end.replace(/-/g, '') + '.xlsx';
      files.push({ kind: 'arrival', name: arName, buf: ar.buf, rowCount: ar.count });
      tryInline('arrival', ar.buf, arName);
      arrivalNote = '\n\n另附 ' + arName + '：' + ar.count + ' 张到货通知单，按到货通知单号一号一页；'
        + '发闻喜库的正本仍由库管在小程序里导出转发。';
    }
  } catch (e) {
    console.error('到货通知单导出失败，本次不附：', e && e.stack);
    arrivalNote = '\n\n（到货通知单这次没导出来，详情见云函数日志。）';
    notes.push('到货通知单没导出');
  }

  // 2026-09-24 同步线 S6 3-5：客户存货五列（按货主公司 × 规格，同一截至时刻）——只进批次目录给 Mac 端，不进邮件附件
  try {
    const cs = await buildCustStockBook(cutoffAt);
    if (cs) files.push({ kind: 'custstock', name: WH + '-客户存货-' + end.replace(/-/g, '') + '.xlsx', buf: cs.buf, rowCount: cs.count, mailSkip: true });
  } catch (e) { console.error('客户存货表导出失败：', e && e.stack); notes.push('客户存货表没导出'); }

  // ══ 二、批次号：exp-截至时刻-r修订号-内容哈希前 8 位（唯一）；prevExportId 连链 ══
  files.forEach(function (f) { f.sha256 = sha256(f.buf); });
  const contentHash = sha256(Buffer.from(files.map(function (f) { return f.sha256; }).join('|')));
  const _db = cloud.database();
  const hist = await _db.collection('exports').where({ type: 'batchManifest' }).orderBy('generatedAtMs', 'desc').limit(50).get().catch(function () { return { data: [] }; });
  const prevOk = (hist.data || []).filter(function (x) { return x.status === 'ok'; })[0] || null;
  const sameCut = (hist.data || []).filter(function (x) { return x.cutoffTag === cutoffTag; });
  const dup = sameCut.filter(function (x) { return x.status === 'ok' && x.contentHash === contentHash; })[0] || null;
  const revision = sameCut.length + 1;
  const exportId = dup ? dup.exportId : 'exp-' + cutoffTag + '-r' + revision + '-' + contentHash.slice(0, 8);
  const dir = 'exports/' + end.slice(0, 7).replace('-', '') + '/' + exportId + '/';

  // ══ 三、上传：所有数据文件先传完；中途任一个失败 → 不写 manifest、不推水位、status failed ══
  let status = 'ok';
  const uploadResults = [];
  if (dup) notes.push('同一截至时刻、内容和上一批完全相同，没有重复上传（' + dup.exportId + '）');
  else {
    for (const f of files) {
      const up = await uploadAndGetUrl(f.buf, dir + f.name);
      if (up.failed) { status = 'failed'; notes.push('上传失败：' + f.name); break; }
      f.path = up.cloudPath; f.fileID = up.fileID;
      uploadResults.push({ name: f.name, url: up.url, cloudPath: up.cloudPath, fileID: up.fileID, mailSkip: f.mailSkip });
    }
  }

  // ══ 四、manifest 最后写（整批的提交标记）══
  // changesSince：自上一个成功批次以来，90 天快照之外被改动的单据（补录、跨期改单、作废）——Mac 端直接列进待核
  const changesSince = [];
  if (!dup && status === 'ok') {
    try {
      const since = prevOk ? Number(prevOk.startedAtMs || prevOk.generatedAtMs || 0) : 0;   // 2026-09-24 r89 d296：从上一批开始取数算起（原按写完记录那一刻，取数到写完之间的作废会漏）
      const cmd = _db.command;
      const ch = await _db.collection('orders').where(cmd.or([{ date: cmd.lt(start) }, { voided: true }]))
        .field({ date: true, rev: true, voided: true, voidTime: true, lastEdit: true, createTime: true }).orderBy('date', 'desc').limit(1000).get().catch(function () { return { data: [] }; });
      (ch.data || []).forEach(function (o) {
        const ms = function (t) { return t ? (new Date(t).getTime() || 0) : 0; };
        const kind = o.voided === true && ms(o.voidTime) >= since ? '作废'
          : (ms(o.lastEdit && o.lastEdit.at) >= since ? '跨期改单' : (ms(o.createTime) >= since && String(o.date || '') < start ? '补录' : ''));
        if (kind) changesSince.push({ bizType: 'order', bizId: String(o._id), rev: Number(o.rev || 0), kind: kind });
      });
    } catch (e) { notes.push('changesSince 没算出来'); }
    const manifest = { schema: 1, exportId: exportId, revision: revision, contentHash: contentHash, cutoffAt: cutoffAt, generatedAt: new Date().toISOString(),
      trigger: event && event.Type === 'Timer' ? 'cron' : 'manual', bizDateMin: start, bizDateMax: end,
      files: files.map(function (f) { return { kind: f.kind, name: f.name, path: f.path, sha256: f.sha256, rowCount: f.rowCount === undefined ? null : f.rowCount,
        rowCountIn: f.rowCountIn, rowCountOut: f.rowCountOut, sumWeightIn: f.sumWeightIn, sumWeightOut: f.sumWeightOut }; }),
      photos: {}, status: 'ok', prevExportId: prevOk ? prevOk.exportId : '', changesSince: changesSince, notes: notes.slice() };
    const mu = await uploadAndGetUrl(Buffer.from(JSON.stringify(manifest, null, 1)), dir + 'manifest.json');
    if (mu.failed) { status = 'failed'; notes.push('manifest 没写上'); }
  }
  if (!dup) await _db.collection('exports').add({ data: { type: 'batchManifest', exportId: exportId, cutoffTag: cutoffTag, revision: revision, contentHash: contentHash,
    status: status, startedAtMs: startedAtMs, generatedAtMs: Date.now(), prevExportId: prevOk ? prevOk.exportId : '', notes: notes.slice() } }).catch(function (e) { console.error('批次记录没写上', e && e.message); });

  // ══ 五、水位跟「上传 + manifest 成功」走，在发信之前（发信失败不影响水位；上传失败不推，明天从同一个水位重来）══
  if (status === 'ok' && !dup && evCommit) { try { await evCommit(); } catch (e) { console.error('凭证水位写入失败（明天会重复发这批）', e && e.message); notes.push('凭证水位没写上'); } }

  // ══ 六、发信（最后；没配邮件只记一句，发信失败不抛）══
  // SMTP 账号密码从环境变量读，云函数代码里不写任何密钥——去云开发控制台
  // 「云函数 → dailyExportMail → 环境变量」配置，Claude 不经手这几个值。
  const host = process.env.SMTP_HOST;
  const port = Number(process.env.SMTP_PORT || 465);
  const secure = String(process.env.SMTP_SECURE || 'true') === 'true';
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;
  const to = process.env.MAIL_TO || '';   // 不再兜底到写死的个人邮箱：没配就和 SMTP 没配一样跳过
  // 2026-09-17 马超：不再固定抄送自动核账邮箱（信里有全量成本和客户），只发 MAIL_TO
  const toAll = String(to).split(',').map(function (x) { return x.trim(); }).filter(Boolean).join(',');
  let report = null, mailed = false;
  if (!to) notes.push('没配邮件（MAIL_TO），本次没发信');
  else if (!host || !user || !pass) notes.push('SMTP 环境变量没配全，本次没发信');
  else {
    const attachments = files.filter(function (f) { return !f.mailSkip; }).map(function (f) { return { filename: f.name, content: f.buf }; });
    // 构造 [AUTODOWNLOAD] 块——base64 内嵌，每个文件用 [FILE:type:name]...[/FILE] 包裹
    let downloadBlock = '';
    if (inlineFiles.length) downloadBlock = '\n\n[AUTODOWNLOAD]\n' + inlineFiles.map(function (f) { return '[FILE:' + f.type + ':' + f.name + ']\n' + f.b64 + '\n[/FILE]'; }).join('\n') + '\n[/AUTODOWNLOAD]';
    // 「改过」提醒（2026-09-18）：单据在小程序里被改过之后，之前导出的表就不是最新的了。
    // 这封信里点一句，收信的人才知道**该重导哪个月**，不用整年重来。
    let editedNote = '';
    try {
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
    const ul = uploadResults.filter(function (r) { return !r.mailSkip; });
    if (ul.length) downloadLinks = '\n\n── 附件下载链接（2 小时有效）──\n' + ul.map(function (r) {
      return r.url ? '[下载] ' + r.name + ' ' + r.url : '[云存储] ' + r.name + ' （临时链接获取失败，fileID: ' + r.fileID + '）';
    }).join('\n');
    try {
      const transporter = nodemailer.createTransport({ host, port, secure, auth: { user, pass } });
      // 走查 M5（2026-09-18 定稿）：**正文里一处本机路径、内部目录名都不留**。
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
      mailed = true;
      report = await sendBossReport(transporter, user, to, end);
    } catch (e) {
      // 2026-09-24 S6 4-6：发信失败云函数不抛——文件、manifest、水位都已经落了，只记一句
      console.error('发信失败（文件和 manifest 已上传、水位已推进）：', e && e.stack);
      notes.push('发信失败：' + String((e && e.message) || e).slice(0, 60));
    }
  }

  return { ok: true, exportId: exportId, status: status, notes: notes, fileName: fileName, to: to, mailed: mailed,
    evidence: files.filter(function (f) { return f.kind === 'evidence'; }).length, uploaded: uploadResults.length, inlineFiles: inlineFiles.length, report: report };
};

// ---- 第二封：发给领导的经营日报（2026-09-24 S6：原样挪进一个函数，只在第一封发出去后调；整段吞异常）----
// 跟对账那封分开发：领导要的是「今天进了多少出了多少赚了多少、有什么要办的」，
// 不需要流水表 xlsx 和凭证 zip；对账那封要附件，收件人也不是同一个人。
// 收件人分两档（2026-09-02 用户定：「给领导的邮件内容再让我审一次再说」）：
//   · REPORT_TO 没配 → 只发给马自己，标题打「待审」。
//   · 配了 → 发给那个地址，抄送马。
async function sendBossReport(transporter, user, to, end) {
  const bossTo = process.env.REPORT_TO || '';
  try {
    // 日报统计前一天（马超 2026-09-17）：每天 9:30 发，当天才过了半个上午，统计昨天整天
    const rep = await buildDailyReport(prevDayCN(end));
    // 发给领导要同时满足两条：配了 REPORT_TO，且数字自检全过。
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
      text: head + (toBoss ? rep.text : rep.selfText),
      html: toBoss ? rep.html : undefined,
    });
    return { to: toBoss ? bossTo : to, draft: !toBoss, checksOk: rep.ok, day: end, out: rep.brief.out, inn: rep.brief.inn, alerts: rep.brief.alerts.length };
  } catch (e) {
    console.error('经营日报发送失败（对账邮件已正常发出）：', e && e.stack);
    return { error: String((e && e.message) || e) };
  }
}
// 2026-09-25 审核 5g-3：纯函数给 lab 核
exports._t = Object.assign(exports._t || {}, { cutoffOf: cutoffOf });
