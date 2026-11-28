// -*- coding: utf-8 -*-
'use strict';
// 问1188-03：集采账的账期与应收事实（工具侧统一格式）。
//  口径（问1297-06 B1，11-22 用户令：出库除山晋国贸外集采、本部都可先货后款或先款后货）：集采、本部两本账都有应收台账，山晋（自营）先款后货不报应收。旧注：只有集采账有应收台账（api 的 ar_entries／ar_terms，每家客户的账期条款在台账里）；山晋（自营）先款后货，不读、不报应收；本部也有应收，但本部应收取数工具还没做（问1295-06 缺工具清单），不编数。
//  数不在 AI 自己算：以本人身份调 api 的 qArList（岗位、单位、业务经理只看自己客户都由 api 判），这里只换成给模型用的短表。
//  返回 data.arBook＝'集采'：答后兜底据此放行「应收、账期、逾期」这几个词，别的账一律照旧拦。
const JC = '集采分公司', BB = '物资贸易总部';
const UNIT_OF = { '集采': JC, '本部': BB };
const bookName = b => (/^本部|物资贸易总部|总部/.test(String(b || '')) ? '本部' : '集采');
const w3 = f => (Math.round(Number(f || 0)) / 1000000).toFixed(3);   // 分→万元，3 位
async function jcReceivables(env, party, book) {
  const bn = bookName(book), UNIT = UNIT_OF[bn];
  if (!env || typeof env.apiCall !== 'function') return { text: '现在读不到' + bn + '应收，请稍后再问。', table: [], refused: true };
  let r; try { r = await env.apiCall({ action: 'qArList', ownerUnit: UNIT, keyword: party || '' }); } catch (e) { r = null; }
  const d = r && (r.result || r);
  if (!d || !d.ok || !d.data) return { text: '这本' + bn + '应收账你看不了。', table: [], refused: true };
  const s = d.data.summary || {};
  const rows = (d.data.rows || []).filter(x => !party || String(x.customerName || '').indexOf(party) >= 0 || String(x.customerKey || '') === party);
  const table = rows.slice(0, 10).map(x => ({ 客户: x.customerName || x.customerKey, 应收余额万元: w3(x.balanceFen), 其中逾期万元: w3(x.overdueFen), 最长逾期天: Number(x.maxOverdueDays || 0), 账期条款: x.termsText || '未设账期', 近30天出库万元: w3(x.recentShipFen), 近30天回款万元: w3(x.recentPayFen) }));
  const head = party && rows.length === 1 ? rows[0] : null;
  const text = head
    ? bn + '账 ' + table[0].客户 + '：应收余额 ' + table[0].应收余额万元 + ' 万元，其中逾期 ' + table[0].其中逾期万元 + ' 万元；账期条款：' + table[0].账期条款 + '。'
    : bn + '账：' + (rows.length ? '应收余额合计 ' + w3(party ? rows.reduce((a, x) => a + Number(x.balanceFen || 0), 0) : s.balanceFen) + ' 万元，其中逾期 ' + w3(party ? rows.reduce((a, x) => a + Number(x.overdueFen || 0), 0) : s.overdueFen) + ' 万元，有应收的客户 ' + (party ? rows.filter(x => Number(x.balanceFen) > 0).length : Number(s.owingCustomers || 0)) + ' 家；账期按每家客户的条款。' : '没有找到对应的客户。');
  return { text, table, more: rows.length > 10 ? { total: rows.length, shown: 10 } : undefined, data: { arBook: bn } };
}
// 本轮有没有读过集采应收台账（工具结果带 data.arBook）：答后各道兜底据此对这一轮放行「应收、账期、逾期」几个词
const isArBook = outs => (outs || []).some(o => o && !o.denied && o.result && o.result.data && (o.result.data.arBook === '集采' || o.result.data.arBook === '本部'));
module.exports = { jcReceivables, isArBook, JC };
