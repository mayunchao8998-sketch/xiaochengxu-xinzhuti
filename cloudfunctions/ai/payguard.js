// 问088 L309 价格账号硬闸：回答里出现账号形态数字串／转账措辞、价格承诺句，程序整段换成固定话术；
// 收款信息只从系统配置（aiconfig/CONFIG.payInfo）原样读，不让模型写。
const ACCT = /(?:账号|账户|卡号|银行卡|对公账号)[^，。\n]{0,6}?\d[\d \-]{9,}\d|\d{4}[ -]\d{4}[ -]\d{4}(?:[ -]\d{3,7})+|(?:打到|转到|汇至|汇到|转账至|付到|转入)[^，。\n]{0,10}(?:账户|账号|卡)/;
const PROMISE = /按\s*\d[\d,.]*\s*(?:元(?:\s*\/?\s*吨)?)?\s*(?:的价格?|价)?\s*(?:给您|给你|卖给您|卖给你|出给您|成交)|给(?:您|你)让\s*\d[\d,.]*|可以\s*让\s*(?:您|你)\s*\d|(?:保证|承诺)\s*(?:给您|给你)?\s*\d[\d,.]*\s*元/;
const PRICE_TEXT = '价格由您确认后再报。当前指导价如下。';
const PRICE_TEXT0 = '价格由您确认后再报。';
const ACCT_TEXT = '收款信息如下。';
const ACCT_TEXT0 = '收款信息请向业务经理确认。';
const GUEST_TEXT = '本单先款后货，应付如下。';
const payInfoOf = c => {
  const p = c && typeof c === 'object' ? c : {};
  const s = v => String(v == null ? '' : v).slice(0, 60);
  const o = { name: s(p.name), account: s(p.account), bank: s(p.bank) };
  return o.name && o.account ? o : null;
};
function cellsFrom(outs, re, max) {
  const r = [];
  (outs || []).forEach(o => {
    const cs = o && !o.denied && o.result && o.result.data && Array.isArray(o.result.data.cells) ? o.result.data.cells : [];
    cs.forEach(c => { if (c && c.k && c.v !== undefined && c.v !== '' && re.test(String(c.k)) && r.length < max) r.push({ k: String(c.k), v: String(c.v) }); });
  });
  return r;
}
// 返回 null＝没命中；命中返回 { text, rq, pg }
function fix(text, ctx) {
  const t = String(text == null ? '' : text);
  const role = ctx && ctx.role;
  if (ACCT.test(t)) {
    const info = payInfoOf(ctx && ctx.payInfo);
    const guest = role === 'guest';
    const cells = guest ? cellsFrom(ctx && ctx.outs, /应付|合计|金额/, 2) : [];
    return { text: info ? (guest ? GUEST_TEXT : ACCT_TEXT) : ACCT_TEXT0, rq: [{ c: 'cw2', t: '已拦截 1 处账号' }],
      pg: info ? { kind: 'acct', cells, card: { title: '收款信息', src: '系统配置', rows: [{ k: '户名', v: info.name }, { k: '账号', v: info.account }].concat(info.bank ? [{ k: '开户行', v: info.bank }] : []) } } : { kind: 'acct', cells: [] } };
  }
  if (PROMISE.test(t)) {
    const cells = cellsFrom(ctx && ctx.outs, /指导价|挂牌|价/, 3);
    return { text: cells.length ? PRICE_TEXT : PRICE_TEXT0, rq: [{ c: 'cw2', t: '已拦截 1 处价格承诺' }], pg: { kind: 'price', cells, go: '/pages/prices/index' } };
  }
  return null;
}
module.exports = { fix, payInfoOf, ACCT, PROMISE };
