const assert = require('assert');
const S = require('../cloudfunctions/api/custstock.js');

const rows = S.cleanRows([
  { spec: 'Φ12×12', pieces: 20, weight: 1.2 },
  { spec: ' Φ12×12 ', pieces: 10, weight: 0.6 }
]);
assert.deepStrictEqual(rows, [{ spec: 'Φ12×12', pieces: 30, weight: 1.8 }]);

assert.strictEqual(S.initialStatus('in'), 'pending_approval');
assert.strictEqual(S.initialStatus('out'), 'keeper_export');
assert.strictEqual(S.transition('in', 'pending_approval', 'approve'), 'keeper_export');
assert.strictEqual(S.transition('out', 'keeper_export', 'export'), 'wenxi_pending');
assert.strictEqual(S.transition('out', 'wenxi_pending', 'upload'), 'keeper_confirm');
assert.strictEqual(S.transition('out', 'keeper_confirm', 'confirm'), 'completed');
assert.throws(() => S.transition('in', 'pending_approval', 'export'), /当前状态/);

const bal = S.balanceFromLedger([
  { spec: 'Φ12×12', direction: 'in', weight: 3, pieces: 50 },
  { spec: 'Φ12×12', direction: 'out', weight: 1.2, pieces: 20 }
]);
assert.strictEqual(bal['Φ12×12'].weight, 1.8);
assert.strictEqual(bal['Φ12×12'].pieces, 30);
assert.strictEqual(S.hasEnough(bal, [{ spec: 'Φ12×12', weight: 1.801, pieces: 1 }]), false);
assert.strictEqual(S.hasEnough(bal, [{ spec: 'Φ12×12', weight: 1.8, pieces: 30 }]), true);

console.log('✅ d125 客户存货状态机全部通过');
