// 渲染量尺不能漏subPackages或用父目录名覆盖同模块的不同页面。
const cp = require('child_process'), path = require('path'), assert = require('assert');
const script = `import importlib.util
s=importlib.util.spec_from_file_location('render_geo', 'lab/audit/render_geo.py')
m=importlib.util.module_from_spec(s); s.loader.exec_module(m)
p=m.page_paths({'pages':['pages/mine/index'], 'subPackages':[{'root':'pages/unitstock','pages':['index','detail','form']}]})
assert p==['pages/mine/index','pages/unitstock/index','pages/unitstock/detail','pages/unitstock/form'],p
assert len({m.page_name(x) for x in p})==4
assert m.page_paths({'pages':['a'], 'subpackages':[{'root':'p/','pages':['b']}]})==['a','p/b']
assert '.field > [data-wx="picker"]' in m.css('.field > picker{flex:1;min-width:0}')
assert 'viewbox' in m.css('.viewbox{color:red}')
print('render route coverage passed')`;
const r = cp.spawnSync('python3', ['-c', script], { cwd: path.join(__dirname, '..'), encoding: 'utf8' });
assert.strictEqual(r.status, 0, r.stdout + r.stderr);
console.log('d1004 渲染量尺分包全覆盖、同模块多页面不覆盖：通过');
