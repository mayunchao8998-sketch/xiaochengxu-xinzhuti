// 问088 L427／L430：内部行情详情页的服务端——行情三要素（站名、标题、页龄）和「抓不到就拍截图」。
// 只读／写 market_quotes（参考行情），不碰 prices 指导价、不进采购价与看板；岗位同 marketquote.ROLES。
// L427：页龄＝现在－抓取时刻（页面显示时才算，库里只存抓取时刻）；没有抓取时刻就写「页龄未知」，不写「最新」；「较上期」读写入时存的 prevPrice，没有写「—」。
// L430：抓不到（含格式不符）明说；截图识别走 OCR 文字按行读，程序解析，不调模型；识别结果先给人核，点「采用」才写库，
//   写库只认比库里同规格更新的拍摄时刻，旧的不覆盖新的。
'use strict';
const MQ = require('./marketquote.js');

const PRICE_MIN = 500, PRICE_MAX = 20000, SPEC_MAX = 40, ROWS_MAX = 100, SHOT_BACK_MS = 7 * 24 * 3600 * 1000;
const SPEC_OK = /[一-龥A-Za-z]/;

function ageOf(fetchedAt, now) {
  const t = Number(fetchedAt);
  if (!(t > 0) || t > now + 60000) return { ms: null, text: '' };
  const ms = Math.max(0, now - t), m = Math.floor(ms / 60000);
  return { ms: ms, text: m < 60 ? m + ' 分钟' : (m < 1440 ? Math.floor(m / 60) + ' 小时' : Math.floor(m / 1440) + ' 天') };
}
function viewRow(x, now) {
  const age = ageOf(x.fetchedAt, now), price = Number(x.price), prev = Number(x.prevPrice);
  return {
    spec: x.spec, price: price, prev: prev > 0 ? prev : null, delta: prev > 0 ? Math.round((price - prev) * 100) / 100 : null,
    site: String(x.source || ''), title: String(x.title || ''), via: x.via === 'shot' ? 'shot' : '',
    fetchedAt: Number(x.fetchedAt) > 0 ? Number(x.fetchedAt) : null, fetchedAtText: x.fetchedAtText || '', ageText: age.text, ageUnknown: age.ms === null
  };
}
// deps：{ db, now, env, get }；e：{ fresh? }。fresh 才会去抓（冷却照 marketquote），否则只读缓存
async function list(me, e, deps) {
  const d = deps || {}, now = typeof d.now === 'number' ? d.now : Date.now();
  if (!me || MQ.ROLES.indexOf(me.role) < 0) return { refused: true };
  const cfg = MQ.config(d.env);
  let fetch = { state: cfg.state === 'ok' ? 'idle' : cfg.state };
  if (cfg.state === 'ok' && e && (e.fresh === true || e.fresh === 'true')) {
    const r = await MQ.refresh({ db: d.db, now: now, env: d.env, get: d.get });
    fetch = r.ok ? { state: 'ok' } : (r.cooling ? { state: 'cooling' } : { state: 'fail', why: r.why || '', dynamic: r.why === '格式不符' });
  }
  if (cfg.state === 'ok') fetch.site = cfg.source;
  let rows = [];
  try { rows = (await MQ.readCache(d.db)).map(x => viewRow(x, now)); }
  catch (err) { console.error('[marketref] 读缓存失败', String((err && err.message) || err).slice(0, 80)); fetch = { state: 'fail', why: '读不出', site: fetch.site }; }
  return { rows: rows, fetch: fetch, now: now };
}

// ---------- L430 截图识别：OCR 行 → 候选行情 ----------
const DATE_RE = /20\d{2}\s*[-\/年]\s*\d{1,2}|20\d{2}\.\d{1,2}\.\d{1,2}/;
const ROW_RE = /^(.+?)[\s:：,，|]+(\d{3,5}(?:\.\d{1,2})?)\s*(?:元\s*\/\s*吨|元)?(?:\s*[+\-↑↓▲▼]\s*\d{1,4}(?:\.\d+)?)?$/;
function parseShot(lines) {
  const rows = [], seen = {};
  (Array.isArray(lines) ? lines : []).forEach(raw => {
    const ln = String(raw === undefined || raw === null ? '' : raw).replace(/[\u0000-\u001f\u007f<>]/g, ' ').replace(/(\d),(\d{3})(?!\d)/g, '$1$2').replace(/\s+/g, ' ').trim();
    if (!ln || DATE_RE.test(ln) || rows.length >= ROWS_MAX) return;
    const m = ROW_RE.exec(ln);
    if (!m) return;
    const spec = m[1].trim(), price = Number(m[2]);
    if (!(price >= PRICE_MIN && price <= PRICE_MAX) || spec.length < 2 || spec.length > SPEC_MAX || !SPEC_OK.test(spec) || seen[spec]) return;
    seen[spec] = 1;
    rows.push({ spec: spec, price: Math.round(price * 100) / 100 });
  });
  return rows;
}
// 拍摄时刻：上传路径末段是毫秒时间戳（actUpTicket 发的）；取不到或不在近 7 天内就用现在
function shotAtOf(fileID, now) {
  const m = /\/(\d{12,14})\.[a-z]+$/i.exec(String(fileID || ''));
  const t = m ? Number(m[1]) : 0;
  return t > now - SHOT_BACK_MS && t <= now + 60000 ? t : now;
}
// 采用：客户端传回的行重新校验（规格、价格范围、去重、条数），只写比库里更新的
async function adopt(me, e, deps) {
  const d = deps || {}, now = typeof d.now === 'number' ? d.now : Date.now();
  if (!me || MQ.ROLES.indexOf(me.role) < 0) return { refused: true };
  const seen = {}, rows = [];
  (Array.isArray(e && e.rows) ? e.rows : []).slice(0, ROWS_MAX + 20).forEach(r => {
    const spec = String((r && r.spec) || '').replace(/[\u0000-\u001f\u007f<>]/g, ' ').trim(), price = Number(r && r.price);
    if (!spec || spec.length > SPEC_MAX || !SPEC_OK.test(spec) || !(price >= PRICE_MIN && price <= PRICE_MAX) || seen[spec] || rows.length >= ROWS_MAX) return;
    seen[spec] = 1; rows.push({ spec: spec, price: Math.round(price * 100) / 100 });
  });
  if (!rows.length) return { adopted: 0, skipped: 0, bad: true };
  const t = Number(e.shotAt), shotAt = t > now - SHOT_BACK_MS && t <= now + 60000 ? t : now;
  const cfg = MQ.config(d.env);
  let adopted = 0, skipped = 0;
  for (let i = 0; i < rows.length; i++) {
    const id = require('crypto').createHash('sha1').update(String(rows[i].spec)).digest('hex').slice(0, 20);
    const ref = d.db.collection('market_quotes').doc('q_' + id);
    let old = null;
    try { const g = await ref.get(); old = g && g.data; } catch (err) { old = null; }
    if (old && Number(old.fetchedAt) >= shotAt) { skipped++; continue; }
    await ref.set({ data: { spec: rows[i].spec, price: rows[i].price, source: cfg.state === 'ok' ? cfg.source : '截图', via: 'shot', title: '行情截图', prevPrice: old && Number(old.price) > 0 ? Number(old.price) : null, fetchedAt: shotAt, fetchedAtText: MQ.bjText(shotAt), truncated: false, batch: 's' + now } });
    adopted++;
  }
  return { adopted: adopted, skipped: skipped };
}
module.exports = { ageOf, viewRow, list, parseShot, shotAtOf, adopt, PRICE_MIN, PRICE_MAX };
