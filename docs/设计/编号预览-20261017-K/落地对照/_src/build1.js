// 第一步：生成 改前/改后(A/B) 静态页并截图（含元素矩形，供拼图裁切）。node build1.js <输出目录>
const fs = require('fs'), path = require('path'), cp = require('child_process');
const { frames, pageHtml } = require('./kframes.js');
const K = require('./kover.js');
const OUT = process.argv[2]; fs.mkdirSync(OUT, { recursive: true });
const F = frames();
// 额外帧：文件卡/勾选再导/确认导出（K06）；去导入的 lite（K07）
const files = JSON.parse(JSON.stringify(F['ask-answer']));
const ai = files.msgs[1];
ai.files = [{ fileID: 'f1', fileName: '出库单-0911.xlsx', period: '09-01～09-11', rows: 18, same: false }];
ai.pick = { state: '', busy: false, n: 2, items: [{ id: 'p1', code: 'CK-0911-01', cust: '太原钢铁贸易有限公司', spec: 'HRB400E Φ25', date: '09-11', tons: '28.000', on: true }, { id: 'p2', code: 'CK-0911-02', cust: '晋中建工集团', spec: 'HRB400E Φ32', date: '09-11', tons: '31.500', on: true }, { id: 'p3', code: 'CK-0910-07', cust: '太原钢铁贸易有限公司', spec: 'HRB400E Φ20', date: '09-10', tons: '19.800', on: false }] };
ai.cfm = { state: '', busy: false, title: '出库单', period: '09-01～09-11', cars: 6, tons: '168.000', notice: '' };
files.actsId = '';
F['ask-files'] = files; F['ask-files-lite'] = Object.assign({}, files, { lite: true });
F['ask-empty-lite'] = Object.assign({}, F['ask-empty'], { lite: true });
const und = JSON.parse(JSON.stringify(files)); delete und.msgs[1].pick.n; F['ask-files-undef'] = und;
const want = ['ask-files-undef', 'today', 'today-lite', 'mine', 'mine-lite', 'ask', 'ask-answer', 'ask-answer-lite', 'ask-drawer', 'ask-drawer-lite', 'ask-files', 'ask-files-lite', 'ask-empty', 'ask-empty-lite'];
const RECTS = '.segs|.sg|.sg.on|.pl|.ic|.noted|.tst|.tst.st-stuck|.tbtn|.shb|.fb|.fb.pri|.rs .r|.rs .r.on|.qp.imp|.sc|.sc-sand|.scg|.fcd|.pkr|.sheet|.acts|.tcard|.fbt';
const jobs = [];
for (const k of want) {
  const html = pageHtml('pages/aiask/index', F[k], !/^ask-(answer|drawer|empty|fix|files)/.test(k), { tpl: true });
  const lite = /lite$/.test(k);
  const put = (name, extra) => { const f = path.join(OUT, name + '.html'); fs.writeFileSync(f, html + (extra ? '<style>' + extra + '</style>' : '')); jobs.push(f, f.replace(/\.html$/, '.png')); };
  put(k + '__before', '');
  for (const sc of ['B']) put(k + '__' + sc, lite ? K.lite(K.SCHEME[sc]) : K.glass(K.SCHEME[sc]));
}
for (let i = 0; i < jobs.length; i += 12) { const part = jobs.slice(i, i + 12).filter((_, j) => j % 2 === 0 ? true : true); cp.spawnSync('node', [path.join(__dirname, 'kshot.js'), ...part], { stdio: 'inherit', env: Object.assign({}, process.env, { E5C_W: process.env.KW||'750', E5C_H: '1200', E5C_RECTS: RECTS, E5C_CHECK: '1' }) }); }
console.log('done', jobs.length / 2);
