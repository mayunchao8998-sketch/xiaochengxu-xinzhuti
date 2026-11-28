// 单件回归完整原文。不会启动云端命令；每次子进程都从本快照加载。
const fs = require('fs'), path = require('path'), cp = require('child_process');
const target = path.resolve(__dirname, '../../03-交回/V14-定向回归完整原文.txt');
const names = ['d700_resolver_read_failure.js','d701_resolver_scope_state.js','d702_v14_ledger_integrity.js',
  'd703_back_parent_role_boundary.js','d704_redo_chain_bounds.js','d705_f11_memory_retry.js','d706_reqverify_lost_reply.js',
  'd707_taskindex_contract.js','d708_taskindex_api_scope.js','d709_reqverify_replay_authority.js','d710_taskindex_financial_tail.js',
  'd711_todo_source_fail_closed.js','d712_taskindex_nested_requests.js','d713_todo_aux_read_all.js',
  'd714_taskindex_action_authority.js','d715_taskindex_verified_roots.js','d716_taskindex_field_registry.js','d717_taskindex_source_scopes.js',
  'd230_c2_gates.js','d248_d8_f12.js','d276_f11_done_point.js','d305_58_req_trail.js','d306_50b_verify_page.js',
  'd407_71a_readfail_id_perm_money.js','d408_71b_readfail_stock_done.js','d456_v6_tab_detail_back.js'];
let output = 'V1-4 定向回归；不是 runall，不代表全量通过。\n', failed = 0;
for (const name of names) {
  const result = cp.spawnSync(process.execPath, [path.join(__dirname, name)], { cwd: __dirname, encoding: 'utf8', maxBuffer: 64 << 20, timeout: 180000 });
  output += '\n===== ' + name + ' =====\n' + (result.stdout || '') + '\nSTDERR\n' + (result.stderr || '') + '\nEXIT=' + result.status + '\nERROR=' + (result.error ? result.error.message : '') + '\n';
  if (result.status !== 0 || result.error) failed++;
  console.log(name + ' exit=' + result.status);
}
output += '\n定向文件=' + names.length + '；失败文件=' + failed + '\n全量测试：未取得结果\n';
fs.writeFileSync(target, output); process.exitCode = failed ? 1 : 0;
