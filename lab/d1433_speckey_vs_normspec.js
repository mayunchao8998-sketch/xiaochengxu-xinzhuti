// d1433 · c1：规格归一两套函数（specs.normSpec vs speckey.specKey）在合成别名上的分桶差异——各出口用哪套就在哪里分叉。只读探针。
const path = require('path'), R = path.join(__dirname, '..');
const { normSpec } = require(R + '/miniprogram/utils/specs.js'), { specKey } = require(R + '/miniprogram/utils/speckey.js');
const xs = ['Φ12×9000', 'Ф12×9000', 'φ12x9000', 'Φ12×9米', 'Φ12×9m', 'Φ12×9000mm', 'Φ１２×９０００', 'Φ12 × 9000', 'Φ12*9000', '12×9000', 'Φ12×12000', 'Φ12×12米', 'Φ12'];
console.log('原串 → normSpec | specKey');
xs.forEach(s => console.log('  ' + JSON.stringify(s) + ' → ' + JSON.stringify(normSpec(s)) + ' | ' + JSON.stringify(specKey(s))));
const g = f => { const m = {}; xs.forEach(s => (m[f(s)] = m[f(s)] || []).push(s)); return Object.keys(m).length; };
console.log('分桶数 normSpec=' + g(normSpec) + ' specKey=' + g(specKey) + '（不同＝两套出口分叉）');
