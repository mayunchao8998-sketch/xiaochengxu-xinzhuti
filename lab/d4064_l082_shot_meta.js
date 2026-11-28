// d4064 · 问205-46 L082 拍照时间（服务器）／单据日期／拍摄位置
//   1 shotAt 只认服务器时钟；docDate 只收日历上存在的 YYYY-MM-DD，取 date／shipDate／sheetDate 等字段
//   2 place：坐标合法才记成文字，越界、缺一项、非数字、布尔、空串一律不记
//   3 docShadow 在写库前记 shotAt／docDate／place（来自 e.loc，不来自前端自报的时间）；qDoc 回传这三项且只在识别完成时给
//   4 前端 recognize 读 d.shotAt／d.docDate／d.place，位置授权记在本机（x088c_meta）
//   5 app.json 未声明位置权限（只核实不改）：该事实钉成断言，以后加了声明这条要同步改
// 撤修反证：越界不拦、日期不校验、shotAt 取前端值、qDoc 不回传，对应项必须变红
'use strict';
const fs = require('fs'), path = require('path'), cp = require('child_process');
const ROOT = path.join(__dirname, '..');
const SM_F = path.join(ROOT, 'cloudfunctions/ai/shotmeta.js'), IX_F = path.join(ROOT, 'cloudfunctions/ai/index.js');
let bad = 0;
const ok = (id, c, m) => { if (!c) bad++; console.log('  ' + (c ? '✅' : '❌') + ' ' + id + ' ' + m); };
function suite() {
  delete require.cache[SM_F];
  const SM = require(SM_F), ix = fs.readFileSync(IX_F, 'utf8');
  ok('1', SM.shotAt(1761840000000) === 1761840000000 && SM.shotAt('x') === 0 && SM.shotAt(-5) === 0 && SM.docDateOf({ date: '2026-10-25' }) === '2026-10-25' && SM.docDateOf({ shipDate: '2026-02-30' }) === '' && SM.docDateOf({ sheetDate: '2026-10-3' }) === '' && SM.docDateOf({ rows: [] }) === '' && SM.docDateOf(null) === '', '1 shotAt 与 docDate 校验');
  ok('2', SM.placeOf({ lat: 37.87061, lng: 112.54889 }) === '北纬 37.8706 东经 112.5489' && SM.placeOf({ lat: 91, lng: 100 }) === '' && SM.placeOf({ lat: 30, lng: 181 }) === '' && SM.placeOf({ lat: 30 }) === '' && SM.placeOf({ lat: 'a', lng: 1 }) === '' && SM.placeOf({ lat: true, lng: true }) === '' && SM.placeOf({ lat: '', lng: '' }) === '' && SM.placeOf(null) === '' && SM.placeOf('1,2') === '' && SM.placeOf({ lat: -33.5, lng: -70.1 }) === '南纬 33.5000 西经 70.1000', '2 坐标校验与文字');
  const i0 = ix.indexOf('async function actDocShadow'), i1 = ix.indexOf('async function actQDoc'), i2 = ix.indexOf('async function actDocConfirm');
  const sh = ix.slice(i0, i1), qd = ix.slice(i1, i2);
  ok('3a', /const shotStart = Date\.now\(\)/.test(sh) && /SM\.shotAt\(shotStart\)/.test(sh) && /SM\.placeOf\(e\.loc\)/.test(sh) && !/e\.shotAt|e\.docDate|e\.place/.test(sh), '3a docShadow 用服务器时钟与 e.loc，不读前端自报的时间／日期／位置');
  ok('3b', /shotAt: d\.status === 'done'/.test(qd) && /docDate: d\.status === 'done'/.test(qd) && /place: d\.status === 'done'/.test(qd), '3b qDoc 只在识别完成时回传三项');
  const ai = fs.readFileSync(path.join(ROOT, 'miniprogram/utils/ai.js'), 'utf8');
  ok('4', /meta: \{ shotAt: d\.shotAt, docDate: d\.docDate, place: d\.place \}/.test(ai), '4 前端 recognize 读这三项');
  const app = fs.readFileSync(path.join(ROOT, 'miniprogram/app.json'), 'utf8');
  ok('5', !/requiredPrivateInfos|getLocation|"permission"/.test(app), '5 app.json 现无位置权限声明（需审核裁是否加；加之前真机取不到位置，前端显示「未记录」）');
}
if (process.argv[2] === '--child') { suite(); process.exit(bad ? 1 : 0); }
else {
  console.log('\n【d4064】拍照时间／单据日期／拍摄位置');
  suite();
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
  rev('坐标越界不拦', SM_F, 'Math.abs(la) > 90 ||', '');
  rev('日期不查日历', SM_F, "new Date(t).toISOString().slice(0, 10) === v", 'true');
  rev('shotAt 取前端值', IX_F, 'SM.shotAt(shotStart)', 'SM.shotAt(e.shotAt)');
  rev('qDoc 不回传位置', IX_F, "place: d.status === 'done' ? String(d.place || '') : '',", '');
  console.log(bad ? '\n❌ d4064 有 ' + bad + ' 项红' : '\n✅ d4064 全部通过');
  process.exit(bad ? 1 : 0);
}
