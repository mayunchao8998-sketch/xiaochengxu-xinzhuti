// d4066 · 问205-48 L247 守则版本灰度与一键回滚
//   1 默认（无配置）：全员用现行版、不灰度；现行版对守则块原样（长度、示范条数不增）
//   2 灰度范围：ops＝运维＋指定人员；pct＝按 openid 哈希；all＝全员；回滚后不再命中
//   3 扩大 30→50→100，到 100 转正（原线上版成回滚目标）；回滚：灰度中＝撤灰度，已转正＝回上一版，被回滚的版本标已回滚、不能再开灰度
//   4 统计：灰度版命中人数、错误率、可回滚；只数 assistant 留痕
//   5 接线：aiCfg 带 guideVer、setAiConfig.guideOp、ctx.gv、guideOf 套版本、留痕记 guideVer、aiStats 回 guide；前端运维才有扩大和回滚、回滚要确认半屏
// 撤修反证：不按范围、不转正、回滚不记、统计不比版本、不记留痕版本、前端不闸运维，对应项必须变红
'use strict';
const fs = require('fs'), path = require('path'), cp = require('child_process');
const ROOT = path.join(__dirname, '..');
const RV_F = path.join(ROOT, 'cloudfunctions/ai/rulever.js'), IX_F = path.join(ROOT, 'cloudfunctions/ai/index.js'), PG_F = path.join(ROOT, 'miniprogram/pages/aistats/index.js');
let bad = 0;
const ok = (id, c, m) => { if (!c) bad++; console.log('  ' + (c ? '✅' : '❌') + ' ' + id + ' ' + m); };
function suite() {
  delete require.cache[RV_F];
  const R = require(RV_F);
  R.REG[2] = { fix: g => g + '#2' };
  const admin = { _openid: 'a1', _id: 'ua', role: 'admin' }, yang = { _openid: 'y1', _id: 'uy', role: 'boss' }, sales = { _openid: 's1', _id: 'us', role: 'sales' };
  const HU = ['uy'];
  const d0 = R.pick(sales, undefined, HU);
  ok('1', d0.v === 1 && d0.gray === false && R.apply('守则', d0) === '守则' && R.norm(undefined).gray === 0, '1 没配置＝全员现行版、守则块原样');
  const g = R.op({}, { op: 'gray', v: 2, scope: 'ops' });
  const o1 = [R.pick(admin, g, HU), R.pick(yang, g, HU), R.pick(sales, g, HU)].map(x => x.v).join('/');
  ok('2a', o1 === '2/2/1' && R.apply('守则', R.pick(admin, g, HU)) === '守则#2', '2a ops 范围＝运维和指定人员（' + o1 + '）');
  let hits = 0; for (let i = 0; i < 1000; i++) if (R.pick({ _openid: 'u' + i }, { online: 1, gray: 2, scope: 'pct', pct: 30 }, []).gray) hits++;
  ok('2b', hits > 220 && hits < 380 && R.pick({ _openid: 'x9' }, { online: 1, gray: 2, scope: 'all' }, []).v === 2 && R.pick({ _openid: 'x9' }, { online: 1, gray: 2, scope: 'pct', pct: 0 }, []).v === 1, '2b pct 约三成（' + hits + '/1000）、all 全员、0% 无人');
  const e1 = R.op(g, { op: 'expand' }), e2 = R.op(e1, { op: 'expand' }), e3 = R.op(e2, { op: 'expand' });
  ok('3a', e1.pct === 30 && e1.scope === 'pct' && e2.pct === 50 && e3.online === 2 && e3.prev === 1 && !e3.gray, '3a 30→50→转正（线上 v' + e3.online + '，上一版 v' + e3.prev + '）');
  const r1 = R.op(e2, { op: 'rollback' }), r2 = R.op(e3, { op: 'rollback' });
  ok('3b', !r1.gray && r1.online === 1 && r1.rolled.join() === '2' && r2.online === 1 && r2.rolled.join() === '2', '3b 灰度中回滚＝撤灰度；转正后回滚＝回 v1；v2 标已回滚');
  ok('3c', R.op(r1, { op: 'gray', v: 2 }).gray === 0 && R.op({}, { op: 'rollback' }).online === 1 && R.op({}, { op: 'expand' }).gray === 0 && R.op({}, { op: 'gray', v: 9 }).gray === 0, '3c 已回滚的版本不能再开灰度；没灰度时扩大、回滚、未登记版本都不动');
  const logs = [{ action: 'assistant', openid: 'a', guideVer: 2, ok: true }, { action: 'assistant', openid: 'b', guideVer: 2, ok: false }, { action: 'assistant', openid: 'a', guideVer: 2, ok: true }, { action: 'assistant', openid: 'c', guideVer: 1, ok: false }, { action: 'docShadow', openid: 'z', guideVer: 2, ok: false }];
  const st = R.stat(e2, logs);
  ok('4', st.hit === 2 && st.calls === 3 && st.errRate === 33.3 && st.pct === 50 && st.gray === 2 && st.canRollback && st.next === 100 && R.stat({}, logs).hit === 0 && R.stat({}, logs).canRollback === false, '4 命中 2 人、3 次、错误率 33.3%、可回滚、下一步 100');
  const ix = fs.readFileSync(IX_F, 'utf8'), pg = fs.readFileSync(PG_F, 'utf8');
  ok('5a', /guardVer: require\('\.\/guardver\.js'\)\.normalize\(c\.guardVer\)/.test(ix) && /e\.guardOp[^\n]*require\('\.\/guardver\.js'\)\.step\(c\.guardVer, e\.guardOp, e\.guardArgs\)/.test(ix) && /ctx\.gv = require\('\.\/guardver\.js'\)\.pick\(cfg\.guardVer, me\)/.test(ix), '5a 配置、运维动作、按人选版（现行实现是 guardver.js）');
  ok('5b', (ix.match(/agentSystem\(me, \{ gv: ctx\.gv,/g) || []).length >= 6 && /ctx\.gv \? \{ gv: ctx\.gv \} : \{\}/.test(ix) && /\], opts && opts\.gv\)\.join/.test(fs.readFileSync(path.join(ROOT, 'cloudfunctions/ai/assistant.js'), 'utf8')), '5b 各处调用都带版本、守则块套版本、留痕记 gv');
  ok('5c', /askFull\('setAiConfig', \{ guideOp: \{ op \} \}\)/.test(pg) && /if \(this\.data\.gvBusy \|\| !this\.data\.admin\) return/.test(pg) && /gvRollOpen\(\) \{ if \(this\.data\.admin/.test(pg), '5c 前端只运维能扩大、回滚，回滚先开确认半屏');
}
if (process.argv[2] === '--child') { suite(); process.exit(bad ? 1 : 0); }
else {
  console.log('\n【d4066】守则版本灰度与回滚');
  suite();
  console.log('\n── 撤修反证（每条都应当出现 ❌）──');
  const rev = (name, file, from, to) => {
    const src = fs.readFileSync(file, 'utf8');
    const fs0 = [].concat(from), ts0 = [].concat(to);
    if (fs0.some(f => src.indexOf(f) < 0)) { bad++; console.log('  ❌ 反证目标找不到：' + name); return; }
    fs.writeFileSync(file, fs0.reduce((a, f, i) => a.replace(f, ts0[i]), src));
    let out = ''; try { out = cp.execFileSync('node', [__filename, '--child'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }); } catch (e) { out = String(e.stdout || '') + String(e.stderr || ''); }
    finally { fs.writeFileSync(file, src); }
    const red = out.split('\n').filter(l => /❌/.test(l) || /Error/.test(l));
    if (!red.length) bad++;
    console.log('  ' + (red.length ? '✅' : '❌') + ' 反证 ' + name + '：撤回后红了 ' + red.length + ' 条');
  };
  rev('灰度不看范围', RV_F, "else hit = me.role === 'admin' ||", 'else hit = true ||');
  rev('扩到 100 不转正', RV_F, 'return norm({ online: c.gray, prev: c.online, gray: 0, rolled: c.rolled });', 'return c;');
  rev('回滚不记已回滚', RV_F, 'rolled: c.rolled.concat([c.gray]) });', 'rolled: c.rolled });');
  rev('已回滚版本还能开灰度', RV_F, [' || c.rolled.indexOf(v) >= 0) return c;', ' && rolled.indexOf(intV(r.gray)) < 0 ? intV(r.gray)'], [') return c;', ' ? intV(r.gray)']);
  rev('统计不比版本', RV_F, 'Number(l.guideVer) === c.gray', 'true');
  rev('留痕不记版本', IX_F, 'ctx.gv ? { gv: ctx.gv } : {}', '{}');
  rev('守则块不套版本', path.join(ROOT, 'cloudfunctions/ai/assistant.js'), '], opts && opts.gv).join', '], null).join');
  rev('前端不闸运维', PG_F, "if (this.data.gvBusy || !this.data.admin) return", 'if (this.data.gvBusy) return');
  console.log(bad ? '\n❌ d4066 有 ' + bad + ' 项红' : '\n✅ d4066 全部通过');
  process.exit(bad ? 1 : 0);
}
