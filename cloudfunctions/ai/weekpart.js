// 问088 L166：周报研判设最长时间，到点交已有部分。开关 aiconfig/CONFIG.weekPart（默认关）。
// 四段按顺序做；每段开做前看一眼剩余时间，不够就不开做；到点没做的段标「未完成」，可单独补做。
const SEGS = [['价格研判', 'priceHistory'], ['库存研判', 'stock'], ['客户研判', 'sales'], ['回款研判', 'fnCash']];
const MAX_SEC = 285;   // 云函数 300 秒限制前留 15 秒收尾
const nameOf = q => { const m = String(q || '').trim().match(/^补做(价格|库存|客户|回款)研判$/); return m ? m[1] + '研判' : ''; };
// run(segFns, { now, maxSec }) -> { parts:[{n, state:'ok'|'miss', text}], cells:[{k,v}], chip? , partial }
// segFns：[{ n:'价格研判', f: async () => text }]；f 抛错或超出剩余时间＝未完成
async function run(segFns, o) {
  o = o || {};
  const now = o.now || Date.now, maxMs = (o.maxSec > 0 ? o.maxSec : MAX_SEC) * 1000, t0 = now();
  const parts = [];
  for (const s of segFns) {
    if (now() - t0 >= maxMs) { parts.push({ n: s.n, state: 'miss', text: '' }); continue; }
    // 问205-61：只在开做前看时间不够——某一段自己卡住会拖过云函数 300 秒，整份什么都交不出。这里把这一段也限在剩余时间内，超时＝这段未完成，已做好的段照交
    let timer = null;
    try {
      const rest = Math.max(1, maxMs - (now() - t0));
      const text = await Promise.race([s.f(), new Promise((_, rej) => { timer = setTimeout(() => rej(new Error('timeout')), rest); })]);
      parts.push({ n: s.n, state: 'ok', text: String(text || '') });
    } catch (e) { parts.push({ n: s.n, state: 'miss', text: '' }); }
    finally { if (timer) clearTimeout(timer); }
  }
  const sec = Math.max(0, Math.round((now() - t0) / 1000));
  const okN = parts.filter(p => p.state === 'ok').length, missP = parts.filter(p => p.state === 'miss');
  return {
    parts: parts.map(p => ({ n: p.n, state: p.state })),
    texts: parts.filter(p => p.state === 'ok').map(p => p.n + '：' + p.text),
    cells: [{ k: '已完成（段）', v: String(okN) }, { k: '未完成（段）', v: String(missP.length) }, { k: '用时（秒）', v: String(sec) }],
    chip: missP.length ? { t: '补做' + missP[0].n, q: '补做' + missP[0].n } : undefined,
    partial: missP.length > 0
  };
}
module.exports = { SEGS, MAX_SEC, nameOf, run };
