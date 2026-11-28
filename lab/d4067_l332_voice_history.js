// d4067 · 问205-51 L332 语音提问转文字存入历史
//   1 语音转写发出（voice:true）：会话带 voice，这一轮带 voice；列表行 voice:true（行尾「语音」标）；不存录音（只有文字）
//   2 文字提问：会话、轮次、列表行都没有 voice；同一会话后续再语音，会话补上语音标
//   3 接线：index.js 存历史传 voice；aiask 前端转写原样发出才带 voice、改过按打字、发一次即清
// 撤修反证：存历史不传、会话不写、列表不回、前端不核原样，对应项必须变红
'use strict';
const fs = require('fs'), path = require('path'), cp = require('child_process');
const ROOT = path.join(__dirname, '..');
const HS_F = path.join(ROOT, 'cloudfunctions/ai/history.js'), IX_F = path.join(ROOT, 'cloudfunctions/ai/index.js'), FE_F = path.join(ROOT, 'miniprogram/pages/aiask/index.js');
let bad = 0;
const ok = (id, c, m) => { if (!c) bad++; console.log('  ' + (c ? '✅' : '❌') + ' ' + id + ' ' + m); };
function coll() {
  const rows = []; let n = 0;
  const q = (w) => {
    const f = () => rows.filter(r => Object.keys(w || {}).every(k => r[k] === w[k]));
    const o = { orderBy: () => o, limit: () => o, get: async () => ({ data: f().map(r => JSON.parse(JSON.stringify(r))) }) };
    return o;
  };
  return { rows, where: q, add: async x => { rows.push(Object.assign({ _id: 'h' + (++n) }, JSON.parse(JSON.stringify(x.data)))); }, doc: id => ({
    update: async x => { Object.assign(rows.find(r => r._id === id), JSON.parse(JSON.stringify(x.data))); }, remove: async () => { rows.splice(rows.findIndex(r => r._id === id), 1); } }) };
}
async function suite() {
  delete require.cache[HS_F];
  const H = require(HS_F), me = { _openid: 'o1', role: 'sales', name: 'x' };
  const d = { text: '三级螺纹 25 现在这样：在库 86.400 吨', steps: [], ok: true };
  const c = coll();
  const a = await H.save(c, me, 'S-00000001', '三级螺纹 25 还剩几吨', d, { voice: true });
  ok('1a', a === true && c.rows.length === 1 && c.rows[0].voice === true && c.rows[0].turns[0].voice === true, '1a 语音提问：会话和这一轮都带语音标（保存=' + a + '）');
  const l = await H.list(c, me, {});
  ok('1b', l.length === 1 && l[0].voice === true && l[0].title.indexOf('三级螺纹') >= 0 && JSON.stringify(c.rows[0]).indexOf('audio') < 0 && JSON.stringify(c.rows[0]).indexOf('tempFile') < 0, '1b 列表行 voice:true、标题是转写文字、没有录音字段');
  const c2 = coll();
  await H.save(c2, me, 'S-00000002', '打字问一句', d, {});
  await H.save(c2, me, 'S-00000003', '再打一句', d);
  const l2 = await H.list(c2, me, {});
  ok('2a', c2.rows.every(r => r.voice === undefined && r.turns[0].voice === undefined) && l2.every(x => x.voice === undefined), '2a 文字提问都没有语音标');
  await H.save(c2, me, 'S-00000002', '这句用说的', d, { voice: true });
  const r2 = c2.rows.find(r => r.sid === 'S-00000002');
  ok('2b', r2.voice === true && r2.turns[0].voice === undefined && r2.turns[1].voice === true, '2b 同一会话后来语音：会话补标、只有语音那一轮带标');
  const ix = fs.readFileSync(IX_F, 'utf8'), fe = fs.readFileSync(FE_F, 'utf8');
  ok('3a', /HIST\.save\(aiColl\(C\.hist\), me, e\.sid, e\.question, r\.data, \{ noMem: e\.noMem === true, voice: e\.voice === true \}\)/.test(ix), '3a 服务端存历史传 voice');
  ok('3b', /this\._voiceTxt = text \? String\(v\.input \|\| ''\)\.trim\(\) : ''/.test(fe) && /const vt = this\._voiceTxt \|\| ''; this\._voiceTxt = '';[^\n]*String\(req\.question\)\.trim\(\) === vt\) req = Object\.assign\(\{\}, req, \{ voice: true \}\)/.test(fe), '3b 前端转写原样发出才带 voice、发一次即清');
}
if (process.argv[2] === '--child') { suite().then(() => process.exit(bad ? 1 : 0)).catch(e => { console.log('❌ ' + e.message); process.exit(1); }); }
else (async () => {
  console.log('\n【d4067】语音提问存入历史');
  await suite();
  console.log('\n── 撤修反证（每条都应当出现 ❌）──');
  const rev = (name, file, from, to) => {
    const src = fs.readFileSync(file, 'utf8');
    if (src.indexOf(from) < 0) { bad++; console.log('  ❌ 反证目标找不到：' + name); return; }
    fs.writeFileSync(file, src.replace(from, to));
    let out = ''; try { out = cp.execFileSync('node', [__filename, '--child'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }); } catch (e) { out = String(e.stdout || '') + String(e.stderr || ''); }
    finally { fs.writeFileSync(file, src); }
    const red = out.split('\n').filter(l => /❌/.test(l) || /Error/.test(l));
    if (!red.length) bad++;
    console.log('  ' + (red.length ? '✅' : '❌') + ' 反证 ' + name + '：撤回后红了 ' + red.length + ' 条');
  };
  rev('服务端存历史不传 voice', IX_F, ', voice: e.voice === true }); } catch (he)', ' }); } catch (he)');
  rev('新会话不写 voice', HS_F, 'consOf(d) ? { cons: true } : {}, vo ? { voice: true } : {}) });\n  try {', 'consOf(d) ? { cons: true } : {}) });\n  try {');
  rev('这一轮不带语音标', HS_F, 'if (vo) t.voice = true;', '');
  rev('列表不回 voice', HS_F, ', x.voice === true ? { voice: true } : {});', ');');
  rev('前端不核原样', FE_F, "String(req.question).trim() === vt)", 'true)');
  console.log(bad ? '\n❌ d4067 有 ' + bad + ' 项红' : '\n✅ d4067 全部通过');
  process.exit(bad ? 1 : 0);
})();
