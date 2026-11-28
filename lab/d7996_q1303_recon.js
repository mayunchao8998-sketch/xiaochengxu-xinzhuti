// d7996 · 问1303-02／03／04 对账脚本三处误报修正与上线前历史单列（静态钉＋反证）
// 钉住（tools/厂边库/recon_daily.py、crosscheck.py）：
//   ① 文件名带 RK 单号的入库照只与入库表车牌比，不混进出库车牌比对，并有「入库照车牌都在入库表」断言
//   ② 已登记数据差豁免只有 SJTH-202608-007 一张（问1303-06），扣掉后车次与车牌集合仍须全等，别的单有差照样不过
//   ③ 报告六：已用只取上线日（2026-08-29）起的入库行，上线前历史单列；恒等式差额须等于各超发规格金额之和（问1303-07），不硬配平
//   ④ crosscheck：上线日以前的「大表有小程序没有」入库行进 D 单列，不进待看项
//   ⑤ 报告里不出现「待核」二字（问1166）
// 反证 D7996_MUT=<k>：撤掉任一处必须有断言变红
const C = require('./d2320_common');
const MUTS = {
  no_rk_skip: ['tools/厂边库/recon_daily.py', "re.search(r'RK\\d{8}', b, re.I)", "re.search(r'RKXX\\d{8}', b, re.I)"],
  no_in_check: ['tools/厂边库/recon_daily.py', "ok(not onlyIn, f'入库照上的", "ok(True, f'入库照上的"],
  wide_known: ['tools/厂边库/recon_daily.py', "KNOWN_PLATE_DIFF = {'SJTH-202608-007': '问1303-06'}", "KNOWN_PLATE_DIFF = {'SJTH-202608-007': '问1303-06', 'SJTH-202608-008': 'x'}"],
  no_known: ['tools/厂边库/recon_daily.py', "KNOWN_PLATE_DIFF = {'SJTH-202608-007': '问1303-06'}", "KNOWN_PLATE_DIFF = {}"],
  no_golive_used: ['tools/厂边库/recon_daily.py', "if ymd(inn.cell(r, I_DATE).value) < GO_LIVE:", "if False:"],
  no_over_explain: ['tools/厂边库/recon_daily.py', "ok(abs(d + over_sum) < 1,", "ok(abs(d) < 1,"],
  no_cc_d: ['tools/厂边库/crosscheck.py', "if x['date'] and x['date'] < GO_LIVE:", "if False:"],
  no_576: ['tools/厂边库/recon_daily.py', "已登记数据差（问1303-10，只记不改）：SFN261010654", "数据差：SFN261010654"],
  no_tmpclean: ['tools/厂边库/recon_daily.py', "atexit.register(shutil.rmtree, d, True)", "pass"],
  cc_golive: ['tools/厂边库/crosscheck.py', "GO_LIVE = '2026-08-29'", "GO_LIVE = '2026-01-01'"]
};
const R = C.mk('D7996_MUT', MUTS, __filename, 'd7996');
const ok = R.ok;
const rd = rel => R.read(rel);
console.log('\n【d7996】问1303 对账脚本修正');
const rdl = rd('tools/厂边库/recon_daily.py'), cc = rd('tools/厂边库/crosscheck.py');
ok(/re\.search\(r'RK\\d\{8\}', b, re\.I\)/.test(rdl) && /in_doc_plates \|= ps\s*\n\s*continue/.test(rdl), '1a 三之二：RK 单号照片归入库照并跳过出库车牌比对');
ok(/ok\(not onlyIn, f'入库照上的/.test(rdl), '1b 入库照车牌只对入库表，缺则不通过');
const m = rdl.match(/KNOWN_PLATE_DIFF = \{([^}]*)\}/);
const keys = m ? (m[1].match(/'[^']+'\s*:/g) || []) : [];
ok(keys.length === 1 && /SJTH-202608-007/.test(m[1]), '2a 已登记数据差豁免只有 SJTH-202608-007 一张');
ok(/unknown = \[k for k in diff_orders if k not in KNOWN_PLATE_DIFF\]/.test(rdl) && /known and not unknown/.test(rdl), '2b 别的单有差异不豁免（unknown 非空即不过）');
ok(/xg2 = \{k: v for k, v in xg\.items\(\) if k not in known\}/.test(rdl), '2c 扣掉豁免单后两边车次、车牌仍须全等');
ok(/GO_LIVE = '2026-08-29'/.test(rdl) && /if ymd\(inn\.cell\(r, I_DATE\)\.value\) < GO_LIVE:/.test(rdl), '3a 已用只取上线日起，上线前历史单列');
ok(/上线前历史采购/.test(rdl), '3b 报告单列「上线前历史采购」行');
ok(/ok\(abs\(d \+ over_sum\) < 1,/.test(rdl) && /gap = round\(cst - tin \* avg \+ hold, 2\)/.test(rdl), '3c 恒等式差额须等于各超发规格金额之和（不硬配平）');
ok(/GO_LIVE = '2026-08-29'/.test(cc) && /if x\['date'\] and x\['date'\] < GO_LIVE:\s*\n\s*D\.append/.test(cc) && /emit\(f'D 上线前历史/.test(cc), '4 crosscheck：上线前入库行进 D 单列');
ok(!/待核/.test(rdl.replace(/#.*$/mg, '')) , '5 对账脚本输出不含「待核」（注释除外）');
ok(/已登记数据差（问1303-10，只记不改）：SFN261010654[\s\S]{0,400}576\.36/.test(rdl), '6 问1303-10：576.36 单列进报告（SFN261010654，只记不改）');
ok(/atexit\.register\(shutil\.rmtree, d, True\)/.test(rdl) && /signal\.SIGALRM/.test(rdl), '7 问1090-03：recon_daily 临时目录退出与信号都清');
R.finish();
