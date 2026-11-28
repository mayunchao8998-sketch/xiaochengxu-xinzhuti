'use strict';
// 2026-11-13 问1029-11：工具配置入库的云函数动作（第一版不做界面，运维经云函数调用或导入脚本）。权限在 index.js 的 ROLE 表：toolCfgOp 仅运维，toolCfgStatus 领导＋运维。
//  版本文档 ai_toolcfg/V_<ver> 写入后不改；指针 aiconfig/CONFIG.toolVer 只用 update 改这一个字段，不碰 CONFIG 其他项。
const TC = require('./toolcfg.js');
exports.acts = d => {
  const readDoc = async ver => { try { const r = await d.aiColl(d.C.toolcfg).doc('V_' + ver).get(); return (r && r.data) || null; } catch (e) { return null; } };
  const ptr = async () => { try { const r = await d.aiColl(d.C.cfg).doc('CONFIG').get(); return (r && r.data && r.data.toolVer) || null; } catch (e) { return null; } };
  return {
    // 运维：op＝import（导入一个新版本文档，不上线）｜publish（发灰度，args：ver、tails、whitelist）｜promote（灰度转全员）｜rollback（撤灰度或退回上一版）
    toolCfgOp: async (me, e) => {
      if (!me || me.role !== 'admin') return d.fail('仅运维可操作');
      const op = String((e && e.op) || '');
      const env = d.env();
      if (op === 'import') {
        const doc = e && e.doc;
        const ver = String((doc && doc.ver) || '');
        if (!TC.VER.test(ver)) return d.fail('版本号要写成 t1、t2…');
        if (await readDoc(ver)) return d.fail('版本 ' + ver + ' 已存在，版本文档写入后不可改，请换新版本号');
        const parent = doc.parent ? await readDoc(String(doc.parent)) : null;
        const v = TC.validate(doc, env, parent);
        if (!v.ok) return d.fail('没通过校验：' + v.errs.slice(0, 5).join('；'));
        const body = Object.assign({}, v.doc); delete body._id;
        body.by = me.name; body.at = d.db().serverDate();
        await d.aiColl(d.C.toolcfg).doc(v.doc._id).set({ data: body });
        return d.done({ ver, sha: v.doc.sha, changed: v.doc.changed, size: v.doc.size });
      }
      if (['publish', 'promote', 'rollback'].indexOf(op) < 0) return d.fail('op 只能是 import、publish、promote、rollback');
      const a = (e && e.args) || {};
      const cur = await ptr();
      const known = op === 'publish' ? !!(await readDoc(String(a.ver || ''))) : true;
      const p = TC.step(cur, op, a, () => known);
      if (!p) return d.fail('这一步现在做不了：版本不存在、已被回滚过、没有灰度可转正，或没有上一版可回');
      await d.aiColl(d.C.cfg).doc('CONFIG').update({ data: { toolVer: p, toolVerBy: me.name, toolVerAt: d.db().serverDate() } });
      TC._clear();
      return d.done({ toolVer: p });
    },
    // 领导＋运维：指针、各版本摘要（不含文字内容）、代码基线指纹
    toolCfgStatus: async (me, e) => {
      if (!me || (me.role !== 'admin' && me.role !== 'boss')) return d.fail('无权限');
      const env = d.env();
      let list = [];
      try { const r = await d.aiColl(d.C.toolcfg).limit(50).get(); list = ((r && r.data) || []).map(x => ({ ver: x.ver, parent: x.parent, triage: x.triage, note: x.note, changed: x.changed, lens: x.lens, sha: x.sha, size: x.size, baseCode: x.baseCode })); } catch (err) { list = []; }
      return d.done({ pointer: TC.normalize(await ptr()), versions: list, baseCode: TC.fingerprint(env.toolNames, env.desc) });
    },
  };
};
