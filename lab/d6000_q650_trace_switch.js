// -*- coding: utf-8 -*-
// d6000 · 问650 · ai_traces 总开关与一行内容
//   1 traceOn 默认关（aiconfig 没写）：问一问，回答照出，ai_traces 零写入（一行都没有）
//   2 traceOn 明说 false：同样零写入
//   3 traceOn=true：一问一行，_id＝同一次 ailogs 的 logId，字段齐（25 个）
//   4 行里有取到的数（facts 含工具返回文本、nums）、工具（name 无路径）、最终回答 final＝发给用户的 text
//   5 不存 openid 明文、姓名；uk 是 12 位十六进制
// 反证：①撤掉「traceOn 必须为真」判断 → 1、2 红；②撤掉 final 取值 → 4 红
// 跑法：export UNITSTOCK_LEGACY_NEW=1; perl -e 'alarm 300; exec @ARGV' node lab/d6000_q650_trace_switch.js
const H = require('./_q650');
const FIELDS = ['_id', 'day', 'ts', 'uk', 'role', 'book', 'co', 'sid', 'turn', 'q', 'prior', 'tools', 'facts', 'final', 'final_src', 'err', 'fups', 'ms', 'tokens', 'model', 'guardVer', 'intent', 'routed', 'guard', 'flags', 'act', 'v'];
(async () => {
  H.reset({});
  let r = await H.ask('最近出了多少货');
  H.ok(r && r.ok && /102/.test(JSON.stringify(r.data)) && H.logs().length === 1 && H.traces().length === 0, '1 默认关：回答照出，ailogs 有 1 条，ai_traces 零写入（' + H.traces().length + '）');
  H.reset({ traceOn: false });
  r = await H.ask('最近出了多少货');
  H.ok(r && r.ok && H.logs().length === 1 && H.traces().length === 0, '2 traceOn=false：零写入');
  H.reset({ traceOn: true });
  r = await H.ask('最近出了多少货', 'o-a', { sid: 'sid-1' });
  const t = H.traces()[0], lg = H.logs()[0];
  H.ok(H.traces().length === 1 && t && lg && t._id === lg._id, '3 traceOn=true：一问一行，_id＝ailogs 的 logId');
  H.ok(t && FIELDS.every(k => k in t), '3 字段齐（缺：' + FIELDS.filter(k => !t || !(k in t)).join('、') + '）');
  H.ok(t && t.tools.length >= 1 && /^[A-Za-z0-9_]+$/.test(t.tools[0].name) && t.facts.length === t.tools.length && typeof t.facts[0].text === 'string' && t.facts[0].text.length > 0 && t.facts[0].ok === true, '4 取到的数进行里：工具 ' + (t && t.tools.map(x => x.name).join(',')) + '，facts 文本长 ' + (t && t.facts[0] && t.facts[0].text.length));
  H.ok(t && t.final === String(r.data.text).slice(0, 4000) && t.final.length > 0 && t.q === '最近出了多少货' && t.role === 'admin', '4 final＝发给用户的回答，q、role 对');
  const js = JSON.stringify(t);
  H.ok(t && !/o-a\b/.test(js) && !js.includes('运维') && /^[0-9a-f]{12}$/.test(t.uk) && t.sid && t.sid !== 'sid-1', '5 行里没有 openid 明文、姓名；uk 12 位十六进制；sid 是哈希');
  H.ok((H.S.aiconfig[0].traceSalt || '').length >= 16, '5 盐首次自动生成、写在 aiconfig（不读密钥）');
  if (!H.isRevert) {
    H.proof(__filename, [{ file: 'cloudfunctions/ai/trace.js', from: "if (!cfg || cfg.traceOn !== true) return false;", to: "if (!cfg) return false;" }], '①撤开关判断');
    H.proof(__filename, [{ file: 'cloudfunctions/ai/trace.js', from: "final: String(data.text || '').slice(0, 4000)", to: "final: ''" }], '②撤 final');
  }
  H.finish();
})().catch(e => { console.log('异常 ' + (e && e.stack || e)); process.exit(1); });
