// 问088 L148：评测汇总看调用指标——冗余调用多＝分页或上限有问题，参数错多＝工具说明要改。
// statsOf(run)：一次作答里模型自己的调用数、重复调用数（同工具同参数第二次起算）、参数错数（工具结果是错误、或说日期认不出）。
// aggregate(rows)：汇总成 summary.calls，并点名重复、参数错最多的题。
const canon = v => Array.isArray(v) ? '[' + v.map(canon).join(',') + ']' : (v && typeof v === 'object') ? '{' + Object.keys(v).sort().map(k => JSON.stringify(k) + ':' + canon(v[k])).join(',') + '}' : JSON.stringify(v === undefined ? null : v);
const PARAM_ERR = /^\{"ok":false,"error":"查询失败|"error":"|认不出，或这一天不存在|参数/;
function statsOf(run) {
  const calls = (run && Array.isArray(run.calls)) ? run.calls : [];
  const seen = new Set(); let repeat = 0;
  calls.forEach(c => { const k = String(c && c.name) + '|' + canon((c && c.args) || {}); if (seen.has(k)) repeat++; else seen.add(k); });
  const outs = (run && Array.isArray(run.toolOut)) ? run.toolOut : [];
  const paramErr = outs.filter(t => PARAM_ERR.test(String(t || '').slice(0, 400))).length;
  // 问088 L232：强制先查的重试数（run.forcedRetries）与分工具 token（calls[i].tokens 或 run.toolTokens{工具:token}）
  const perTool = {};
  calls.forEach(c => { if (c && c.name) perTool[c.name] = (perTool[c.name] || 0) + (Number(c.tokens) || 0); });
  Object.keys((run && run.toolTokens) || {}).forEach(n => { perTool[n] = (perTool[n] || 0) + (Number(run.toolTokens[n]) || 0); });
  return { calls: calls.length, repeat, paramErr, forcedRetry: Number(run && run.forcedRetries) || 0, perTool };
}
function aggregate(rows) {
  const rs = (rows || []).filter(r => r && r.cs);
  const sum = k => rs.reduce((a, r) => a + (r.cs[k] || 0), 0);
  const top = k => rs.filter(r => r.cs[k] > 0).sort((a, b) => b.cs[k] - a.cs[k]).slice(0, 5).map(r => r.id + '#' + r.n + '×' + r.cs[k]);
  const toolTok = {}; rs.forEach(r => Object.keys(r.cs.perTool || {}).forEach(n => { toolTok[n] = (toolTok[n] || 0) + r.cs.perTool[n]; }));
  return { total: sum('calls'), repeat: sum('repeat'), paramErr: sum('paramErr'), repeatTop: top('repeat'), paramErrTop: top('paramErr'), forcedRetry: sum('forcedRetry'), forcedRetryTop: top('forcedRetry'), toolTokens: toolTok };
}
module.exports = { statsOf, aggregate };
