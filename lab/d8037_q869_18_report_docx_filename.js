// d8037 · 问869-18：经营报告 Word 的文件名用 safeFile 清洗——路径符、保留字符、空白去掉，限 60 字，补一个 .docx，不重复补
//   a 带 ../、冒号、星号、问号、引号、空格的名字：返回的 fileName 不含 \ / : * ? " < > | 与空白，只以一个 .docx 结尾
//   b 超长名字截到 60 字再补 .docx
//   c 空名字、全是保留字符的名字：落到「导出」或「经营报告」，不出空名 ".docx"
//   d 正常名字（经营报告-贸易分公司）一字不变
// 用法：UNITSTOCK_LEGACY_NEW=1 perl -e 'alarm 300; exec @ARGV' node lab/d8037_q869_18_report_docx_filename.js
// 反证：D8037_REVERT=1 撤回为不清洗的旧写法，必须红。
const C = require('./d1870_common');
const { seed, ok, as } = C;
const L = require('./load');
const REVERT = process.env.D8037_REVERT === '1';
const ex = REVERT
  ? L.load('cloudfunctions/export/index.js', { drop: [L.FORMAL_OFF], replace: [
      { from: "const fname = safeFile(String(event.fileName || '经营报告').replace(/\\.docx$/i, '')) + '.docx';", to: "const fname = (event.fileName || '经营报告') + '.docx';" }] })
  : C.exFn;
(async () => {
  console.log('\n【d8037】问869-18 经营报告 Word 文件名清洗');
  seed();
  const rep = () => ({ title: '演练', sections: [{ key: 'sum', h: '汇总', lines: ['行'] }] });
  const call = async (name) => { as('o-b'); try { return await ex.main({ type: 'report', fileName: name, report: rep() }); } catch (e) { return { ok: false, msg: '抛错：' + e.message }; } };
  const BAD = /[\\\/:*?"<>|\s]/;
  const a = await call('../../etc/经营:报告*?"<x>| 2026 9月');
  ok('a0', a.ok === true, '导出成功（' + JSON.stringify(a).slice(0, 80) + '）');
  const fa = String(a.fileName || '');
  ok('a1', !BAD.test(fa.replace(/\.docx$/, '')) && /\.docx$/.test(fa) && !/\.docx\.docx$/.test(fa), '不含路径符、保留字符、空白，只一个 .docx：' + fa);
  const b = await call('长'.repeat(100));
  ok('b1', b.ok === true && String(b.fileName) === '长'.repeat(60) + '.docx', '超长截 60 字：' + String(b.fileName).length + ' 个字符');
  const c1 = await call(''), c2 = await call('///:::***');
  ok('c1', c1.ok === true && c1.fileName === '经营报告.docx', '空名字回「经营报告.docx」：' + c1.fileName);
  ok('c2', c2.ok === true && c2.fileName === '导出.docx', '全是保留字符回「导出.docx」：' + c2.fileName);
  const d = await call('经营报告-贸易分公司');
  ok('d1', d.fileName === '经营报告-贸易分公司.docx', '正常名字不变：' + d.fileName);
  const e = await call('经营报告.docx');
  ok('d2', e.fileName === '经营报告.docx', '前端已带 .docx 不重复补：' + e.fileName);
  C.done('d8037');
})();
