// AI 云函数的前端口子（2026-09-17）。
// 规矩：AI 只提建议——这里的任何调用失败都静默降级（返回 null / false），绝不弹错、绝不卡页面；
// 需要人确认的结果（校对、预填）由页面展示，采纳后仍走原有写接口。
// 「发出去不等」的调用（车牌核对、AI 校对、审批风险）用 fire()，页面稍后再读缓存。
const { isCoil } = require('./speckey.js');   // 问139：盘螺不设件数，影子核对不比件数
const TIMEOUT = 58000;   // 问166：云函数 timeout 60 秒、服务端预算 40 秒；原 45 秒墙钟在冷启动＋两次模型调用后会比服务端先放弃，服务端 ok:true 前端却显示失败
let _cfg = null, _cfgAt = 0;

const BOOK_ACTIONS = { qLedgerDraft: 1, recap: 1 };   // 问1192-03：这两口跟所选账本，服务端按账收窄（点名集采／本部先拒）
function withBook(action, data) {
  if (!BOOK_ACTIONS[action] || (data && data.book !== undefined)) return data;
  let bk = 'self'; try { bk = require('./curbook.js').get() || 'self'; } catch (e) { bk = 'self'; }
  return Object.assign({}, data || {}, { book: bk });
}
function raw(action, data) {
  try { data = require('./curbook.js').withBook(action, data); } catch (e) { /* 取不到所选账就按自营，不带 book */ }   // 问1231-01：跟账的 AI 读动作补 book
  data = withBook(action, data);
  return new Promise(resolve => {
    let doneFlag = false;
    const timer = setTimeout(() => { if (!doneFlag) { doneFlag = true; resolve({ ok: false, fallback: true, msg: 'timeout' }); } }, TIMEOUT);
    wx.cloud.callFunction({ name: 'ai', data: Object.assign({ action: action }, data || {}) })
      .then(r => { if (doneFlag) return; doneFlag = true; clearTimeout(timer); resolve((r && r.result) || { ok: false }); })
      .catch(() => { if (doneFlag) return; doneFlag = true; clearTimeout(timer); resolve({ ok: false, fallback: true }); });
  });
}
// 需要结果的调用：成功给 data，失败给 null
function ask(action, data) { return raw(action, data).then(r => (r && r.ok ? r.data : null)); }
// 同上但带失败原因（助手页要区分「不支持 / 用完 / 关闭 / 暂不可用」）
function askFull(action, data) { return raw(action, data); }
// 发出去不等
function fire(action, data) { try { raw(action, data); } catch (e) { /* 静默 */ } }

// 开关：60 秒缓存；读不到按「关」处理（页面整块不渲染）
function config(force) {
  if (!force && _cfg && Date.now() - _cfgAt < 60000) return Promise.resolve(_cfg);
  return ask('aiConfig').then(c => { _cfg = c || { on: false }; _cfgAt = Date.now(); return _cfg; });
}
function on() {
  return config().then(c => {
    const v = !!(c && c.on);
    // 记一份到本地：页签条重建时首帧要同步知道「问AI」显不显示，等异步回来底栏会跳一下
    try { wx.setStorageSync('ai_on', v ? 1 : 0); } catch (e) {}
    return v;
  });
}
// 2026-10-10 待办 E18：暂不可用：开着但此刻用不了（额度用完 / 模型没回应）；服务端只给是否，不给原因。关着的不算（关着入口整个不出现）
function down() { return !!(_cfg && _cfg.on && _cfg.tempDown); }
// 同步读上一次的开关（只给首帧占位用；真值仍以 on() 为准）
function onCached() {
  if (_cfg) return !!_cfg.on;
  try { return wx.getStorageSync('ai_on') === 1; } catch (e) { return false; }
}

// 生成时间：「9 月 17 日 06:00 生成」
function genLabel(t) {
  const d = t ? new Date(t) : null;
  if (!d || isNaN(d.getTime())) return '';
  const b = new Date(d.getTime() + 8 * 3600000);
  const p = n => (n < 10 ? '0' : '') + n;
  return (b.getUTCMonth() + 1) + ' 月 ' + b.getUTCDate() + ' 日 ' + p(b.getUTCHours()) + ':' + p(b.getUTCMinutes()) + ' 生成';
}
// 生成时间是不是「不在今天」（自然日，按北京时区）——隔夜的 AI 研判要提示「（非今日）」，别当今天的看
function isStale(t) {
  const d = t ? new Date(t) : null;
  if (!d || isNaN(d.getTime())) return false;
  const bj = ms => new Date(ms + 8 * 3600000).toISOString().slice(0, 10);
  return bj(d.getTime()) !== bj(Date.now());
}
const NOTE = 'AI 建议，需人工确认';

// 车牌 / 凭证核对结果 → 状态胶囊 + 提示条文字（只提示，不代表系统做了任何处理）
const QA_TEXT = { blur: '可能模糊', small: '分辨率低', nostamp: '疑似没盖章', notext: '看不清文字' };
function plateView(c) {
  if (!c) return null;
  if (c.checking) return { state: 'checking', text: '核对中', note: '' };
  const qa = c.qa || [];
  const plate = c.status === 'match' ? '车牌一致' : (c.status === 'mismatch' ? '车牌不符' : '车牌待人工看');
  const stamp = qa.some(q => q.code === 'nostamp') ? '疑似没盖章' : '已盖章';
  const clear = qa.some(q => q.code === 'blur' || q.code === 'small' || q.code === 'notext') ? '可能模糊' : '清晰';
  const state = c.status === 'mismatch' ? 'bad' : ((c.status !== 'match' || qa.length) ? 'manual' : 'ok');
  const notes = [];
  if (c.status !== 'match' && c.reason) notes.push(c.reason);
  qa.forEach(q => notes.push(({ stamp: '出库单', bill: '提货单' })[q.kind] + (QA_TEXT[q.code] || '')));
  return { state, text: plate + '　' + stamp + '　' + clear, note: notes.join('；') };
}
// 按单号批量读核对结果，返回 { 单号_车牌: view }
function plateChecks(orderIds) {
  if (!orderIds || !orderIds.length) return Promise.resolve({});
  return ask('qChecks', { orderIds }).then(list => {
    const m = {};
    (list || []).forEach(x => { m[x.orderId + '_' + x.truck] = plateView(x); });
    return m;
  });
}

// 每日批量（按岗位裁剪）：读不到返回 null；带上生成时间文字
function daily() {
  return on().then(ok => (ok ? ask('qDaily') : null)).then(d => (d ? Object.assign({ genText: genLabel(d.at), stale: isStale(d.at) }, d) : null));
}
// ---------- 价格走势预判卡（问090）：服务端给 bandCard（三组＋动作），这里只排版，不改一个数 ----------
const MINUS = '\u2212';
function grp3(str) { return str.replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
const fmt = (n, d) => { const v = Number(n); if (!isFinite(v)) return '—'; const x = Math.abs(v).toFixed(d).split('.'); return (v < 0 && Number(Math.abs(v).toFixed(d)) !== 0 ? MINUS : '') + grp3(x[0]) + (x[1] ? '.' + x[1] : ''); };
const fmtS = (n, d) => { const v = Number(n); if (!isFinite(v)) return '—'; return (v > 0 && Number(v.toFixed(d)) !== 0 ? '+' : '') + fmt(v, d); };   // 带正负号
const money = n => String(Math.round(Number(n) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');

// ---------- AI 校对（规则识别先出、后台比对、有分歧才请人看）----------
// 字段路径与云函数 doc.flatten 一致：rows.0.weight 这样
function getPath(o, path) { return String(path).split('.').reduce((x, k) => (x == null ? undefined : x[k]), o); }
function setPath(o, path, v) {
  const c = JSON.parse(JSON.stringify(o || {}));
  const ks = String(path).split('.');
  let x = c;
  ks.slice(0, -1).forEach(k => { if (x[k] == null) x[k] = {}; x = x[k]; });
  const old = x[ks[ks.length - 1]];
  x[ks[ks.length - 1]] = typeof old === 'number' && v !== '' && isFinite(Number(v)) ? Number(v) : v;
  return c;
}
const COL = { e4: '厂内400E', e5: '厂内500E', ty: '太原', stock: '库存' };
// 规则结果 → 确认层要列的字段
function shadowFields(kind, rule) {
  const f = [];
  const add = (key, label) => { const v = getPath(rule, key); f.push({ key, label, value: v === undefined || v === null ? '' : String(v) }); };
  const rows = (rule && rule.rows) || [];
  if (kind === 'outBill') {
    add('billNo', '出库单号'); add('shipDate', '发货日期'); add('truck', '车牌');
    rows.forEach((r, i) => { add('rows.' + i + '.weight', r.spec + ' 吨数'); if (!isCoil(r.spec)) add('rows.' + i + '.pieces', r.spec + ' 件数'); });
  } else if (kind === 'price') {
    add('sheetDate', '生效日期');
    rows.forEach((r, i) => add('rows.' + i + '.mill', (r.label || ('Φ' + r.diameter)) + ' 挂牌价'));
  } else if (kind === 'mill') {
    add('sheetDate', '库存日期');
    rows.forEach((r, i) => (r.multi ? ['e4', 'e5', 'ty'] : ['stock']).forEach(c => add('rows.' + i + '.' + c, (r.name || '') + ' ' + COL[c])));
  } else if (kind === 'saleInvoice') {
    add('no', '发票号码'); add('date', '开票日期'); add('inc', '价税合计'); add('buyer', '购买方');
  } else if (kind === 'inBill') {
    add('truck', '车牌号'); add('ticketNo', '发货单号'); add('party', '供货方');
    rows.forEach((r, i) => { if (!isCoil(r.spec)) add('rows.' + i + '.pieces', r.spec + ' 件数'); add('rows.' + i + '.weight', r.spec + ' 理论重量'); add('rows.' + i + '.heat', r.spec + ' 炉批号'); });
  } else if (kind === 'inInvoice') {
    add('no', '发票号码'); add('date', '开票日期'); add('inc', '价税合计'); add('tax', '税额');
  } else if (kind === 'saleQuote') {
    add('party', '采购方');
    rows.forEach((r, i) => add('rows.' + i + '.price', (r.cat === '螺纹钢' || !r.cat ? 'Φ' + r.dia : r.cat + 'Φ' + r.dia) + ' 单价'));
  }
  return f;
}
// 把确认层回来的值写回规则结果
function applyValues(rule, values) {
  let r = rule;
  Object.keys(values || {}).forEach(k => { if (String(getPath(rule, k)) !== String(values[k])) r = setPath(r, k, values[k]); });
  return r;
}
// 发起后台校对并盯结果：有「弹层里列着、AI 给了值」的分歧时回调 cb(diffs)；
// 只有一边有的行、弹层不列的字段（品类、直径…）不算——否则弹出来一个没有「采纳」的空层
function shadow(kind, fileID, rule, cb) {
  on().then(ok => {
    if (!ok || !fileID || !rule) return;
    fire('docShadow', { kind, fileID, rule });
    let n = 0;
    const tick = () => {
      n++;
      ask('qDoc', { kind, fileID }).then(d => {
        if (d && d.status === 'done') {
          const keys = shadowFields(kind, rule).map(f => f.key);
          const use = (d.diffs || []).filter(x => keys.indexOf(x.field) >= 0 && x.ai !== null && x.ai !== undefined && x.ai !== '');
          if (use.length) cb(use);
          return;
        }
        if ((d && d.status === 'failed') || n >= 20) return;
        setTimeout(tick, 3000);
      });
    };
    setTimeout(tick, 2000);
  });
}
// 人按了最终保存：规则、AI、最终值三方比对记一笔（不等）
// 问044：unconfirmed＝提交时仍未确认的数字字段名（照实记，不拦）；edited 由云端拿识别值与终值比，前端不报
function confirmDoc(kind, fileID, final, adopted, unconfirmed) {
  if (!fileID) return;
  on().then(ok => { if (ok) fire('docConfirm', { kind, fileID, final, adopted: adopted || [], unconfirmed: unconfirmed || [] }); });
}
// 问044 拍照识别：没有规则解析器的单据（入库单、进项发票），AI 结果就是主结果。
// 发出 docShadow 等它返回（失败或额度满立即回 fail），再读 qDoc 取识别值；cancel() 之后不再回调。
// cb(err, { ai, low, note })；err 为空串表示成功
function recognize(kind, fileID, cb, extra) {
  let dead = false;
  const finish = (err, r) => { if (dead) return; dead = true; cb(err, r || null); };
  on().then(ok => {
    if (dead) return;
    if (!ok) return finish('识别暂不可用');
    askFull('docShadow', extra ? Object.assign({ kind, fileID }, extra) : { kind, fileID }).then(r => {
      if (dead) return;
      if (!r || !r.ok) return finish((r && r.msg) || '识别暂不可用');
      if (!r.data || r.data.status !== 'done') return finish('没认出来');
      ask('qDoc', { kind, fileID }).then(d => {
        if (dead) return;
        if (!d || d.status !== 'done' || !d.ai) return finish('没认出来');
        finish('', { ai: d.ai, low: d.low || [], note: d.note || '', meta: { shotAt: d.shotAt, docDate: d.docDate, place: d.place } });
      });
    });
  });
  return { cancel() { dead = true; } };
}

// 2026-10-18 C035：上传前先向 ai 要带本人段的 cloudPath（<目录><本人段>/<毫秒>.<后缀>）；AI 没开或没要到，退回原路径（只是 AI 校对读不了这个文件，原识别流程不受影响）
function upPath(dir, ext) {
  const legacy = dir + Date.now() + '.' + ext;
  return on().then(ok => (ok ? ask('upTicket', { dir: dir, ext: ext }) : null)).then(d => (d && d.cloudPath) || legacy).catch(() => legacy);
}

module.exports = { upPath, onCached, down, ask, askFull, fire, config, on, genLabel, isStale, NOTE, plateView, plateChecks, daily, fmt, fmtS, money,
  shadowFields, applyValues, shadow, confirmDoc, recognize };
