'use strict';

const LAB = { ask: '每次问', never: '本类以后不再问', always: '永远问', once: '仅本次允许', all: '此后同类都允许' };
const CLS = {
  arrival: { mode: 'three', fixed: 'always', lock: ['never'] },   // 到货表：固定永远问
  recon:   { mode: 'three' },                                       // 对账单
  notice:  { mode: 'three' },                                       // 站内通知
  plan:    { mode: 'two' }                                          // 提货计划导出
};
const TIER_OF_KIND = { arrival: 'arrival', unitrecon: 'recon', pickup: 'plan', notice: 'notice' };

const clsOf = k => (CLS[k] ? k : '');
const defOf = c => (CLS[c].mode === 'two' ? 'once' : (CLS[c].fixed || 'ask'));

function read(store, id) {
  let o = null;
  try { o = store && id ? store.get('aiTier:' + id) : null; } catch (e) { o = null; }
  if (typeof o === 'string') { try { o = JSON.parse(o); } catch (e) { o = null; } }
  return o && typeof o === 'object' ? o : {};
}

function current(store, id, cls) {
  const c = clsOf(cls); if (!c) return 'ask';
  if (CLS[c].fixed) return CLS[c].fixed;
  const v = read(store, id)[c], ok = CLS[c].mode === 'two' ? ['once', 'all'] : ['ask', 'never', 'always'];
  return ok.indexOf(v) >= 0 ? v : defOf(c);
}

function pick(store, id, cls, tier) {
  const c = clsOf(cls); if (!c || !id) return false;
  const K = CLS[c];
  if (K.fixed) return false;
  const ok = K.mode === 'two' ? ['once', 'all'] : ['ask', 'never', 'always'];
  if (ok.indexOf(tier) < 0 || (K.lock || []).indexOf(tier) >= 0) return false;
  const o = read(store, id); o[c] = tier;
  try { store.set('aiTier:' + id, JSON.stringify(o)); } catch (e) { return false; }
  return true;
}

function skipNow(store, id, cls) {
  const c = clsOf(cls); if (!c || !id || CLS[c].fixed) return false;
  const t = current(store, id, c);
  return t === 'never' || t === 'all';
}

function view(store, id, cls, over) {
  const c = clsOf(cls); if (!c) return null;
  const K = CLS[c], cur = over && !K.fixed && (K.lock || []).indexOf(over) < 0 && (K.mode === 'two' ? ['once', 'all'] : ['ask', 'never', 'always']).indexOf(over) >= 0 ? over : current(store, id, c);
  const keys = K.mode === 'two' ? ['once', 'all'] : ['ask', 'never', 'always'];
  return { cls: c, two: K.mode === 'two', fixed: !!K.fixed,
    items: keys.map(k => ({ k: k, label: LAB[k], on: k === cur, off: (K.lock || []).indexOf(k) >= 0 })) };
}

function chosen(tv) { const o = tv && (tv.items || []).filter(x => x.on)[0]; return o ? o.k : ''; }

function decorate(cfm, store, id) {
  if (!cfm || typeof cfm !== 'object') return cfm || null;
  const c = TIER_OF_KIND[cfm.kind] || '';
  if (!c) return cfm;
  return Object.assign({}, cfm, { tv: view(store, id, c), auto: skipNow(store, id, c), hd: c === 'plan' ? 'AI 要导出提货计划' : (c === 'notice' ? '发站内通知' : '') });
}

module.exports = { LAB, CLS, TIER_OF_KIND, current, pick, skipNow, view, chosen, decorate };
