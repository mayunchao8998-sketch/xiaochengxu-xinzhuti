const assert = require('assert'), fs = require('fs'), vm = require('vm');
const src = fs.readFileSync(__dirname + '/../miniprogram/utils/submitFlow.js', 'utf8');
let now = 1000000, serial = 0, phase = 'unknown';
const sent = [], modals = [];
const api = { newReqId: () => 'FAKE_REQ_' + (++serial),
  submit: async (action, data) => { sent.push({ action, data }); return phase === 'unknown' ? { unknown: true, reqId: data.reqId } : { ok: true, data: { no: 'FAKE_NO' } }; },
  modal: o => modals.push(o) };
const box = { module: { exports: {} }, require: name => { assert.strictEqual(name, './api.js'); return api; },
  Date: { now: () => now }, Promise, Error, wx: {} };
vm.runInNewContext(src, box, { filename: 'submitFlow.js' });
const flow = box.module.exports;
async function unknown(data) { try { await flow.submitFlow('FAKE_WRITE', data); assert.fail('应结果未明'); } catch (e) { assert(e.unknown); } }
async function main() {
  await unknown({ id: 'FAKE_DOC', value: 1 });
  await unknown({ id: 'FAKE_DOC', value: 1 });
  assert.strictEqual(sent[0].data.reqId, sent[1].data.reqId, '同内容结果未明必须保留原键');
  await unknown({ id: 'FAKE_DOC', value: 2 });
  assert.notStrictEqual(sent[1].data.reqId, sent[2].data.reqId, '改内容不能冒充原提交');
  phase = 'ok'; await flow.submitFlow('FAKE_WRITE', { id: 'FAKE_DOC', value: 1 });
  assert.strictEqual(sent[3].data.reqId, sent[0].data.reqId, '明确成功前仍是同键');
  await flow.submitFlow('FAKE_WRITE', { id: 'FAKE_DOC', value: 1 });
  assert.notStrictEqual(sent[4].data.reqId, sent[3].data.reqId, '明确成功后下一次才换键');
  phase = 'unknown'; await unknown({ id: 'FAKE_RESTART', value: 3 });
  flow.clearFlow(); await unknown({ id: 'FAKE_RESTART', value: 3 });
  assert.notStrictEqual(sent[5].data.reqId, sent[6].data.reqId);
  console.log('已复现：clearFlow 后相同未明内容换键；本断言记录现状，不表示跨会话防重已闭环');
  now += 31 * 60 * 1000; await unknown({ id: 'FAKE_RESTART', value: 3 });
  assert.strictEqual(sent[6].data.reqId, sent[7].data.reqId, '未明结果超过30分钟仍复用原键');
  console.log('超过30分钟的未明结果仍保留原键；真实存储冷启动由登记动作演练另核');
  console.log('d705 passed 7：同内容重试、明确成功、主动清理及未明不过期；未验证真实网络/冷启动');
}
main().catch(e => { console.error(e); process.exitCode = 1; });
