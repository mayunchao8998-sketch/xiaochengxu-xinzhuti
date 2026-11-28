'use strict';

// 甲⑩补充契约及0010核定：只处理单内请求，所有读写沿主模块的同一事务。
module.exports = function createContracts(c) {
  const {d,fail,text,read,write,pick,scopeJob,role,idCheck,revision,transition,
    distinct,own,aggregate,balances,move,saveBalance,hash,ROW} = c;
  const requestKeys = ['reqId','status','baseRev','baseConfirmVer','baseBillVer','rows',
    'reason','stopConfirmed','evidence','proposedBy','proposedName','proposedIds',
    'proposedAt','reviewBy','reviewName','reviewAt','reviewNote','actingFor',
    'expectedReviewers','needsReviewer','expectedVersion','uploadedVersion','payloadHash',
    // 10-04 20号进度行要带岗位：只记发起／审批时的岗位名（role），不记 openid 以外的新身份
    'proposedRole','reviewRole'];
  const overlap = (a,b) => a.some(x => b.includes(x));
  const identity = me => d.idsOf(me).filter(x => typeof x === 'string' && x);
  const rowsFrom = groups => [...groups.values()].map((a,i) => ({spec:a.spec,
    specKey:a.specKey,pieces:a.pieces,weight:a.milli/1000,lineId:'L'+(i+1)}));
  const remaining = j => aggregate(j.residualRows || j.approvedRows || []);
  const hasResidual = j => [...remaining(j).values()].some(a => a.pieces || a.milli);

  async function reviewers(unit,topOnly=false) {
    if (typeof d.reviewersForUnit !== 'function') fail('UNITSTOCK_DEPENDENCY: reviewersForUnit');
    const result = await d.reviewersForUnit(unit,{topOnly});
    if (!Array.isArray(result) || result.some(x => typeof x !== 'string' || !x)) {
      fail('UNITSTOCK_DEPENDENCY_RESULT: reviewersForUnit');
    }
    return [...new Set(result)];
  }

  // 审批人身份的同步部分：处理函数与 acts 共用（角色、不能自批、不能一人包办确认＋提议＋审批）
  function approverGate(me,req) {
    role(me,['boss','admin']);
    distinct(me,req.proposedIds || [req.proposedBy]);
  }
  function sameHandGate(me,j,req) {
    const confirmed = j.confirmIds || [j.confirmBy].filter(Boolean);
    if (me.role !== 'admin' && overlap(confirmed,req.proposedIds || [req.proposedBy]) && overlap(confirmed,identity(me))) {   // 问349：运维不受一人包办限制
      fail('不能由同一人完成确认、提议和审批');
    }
  }
  // 现任审批人名单的判断（名单由调用方异步取来）：处理函数与 acts 共用；actingFor 只在真提交时看
  function reviewerGate(me,j,current,e,top=false) {
    if (top && me.role === 'boss' && d.isTop(me) !== true) fail('无权限或不存在');
    if (me.role === 'admin') return;   // 问349：运维全功能——没有名单、没指名原审批人也能办；留痕在 reviewRole／actingFor（有就记，没有就是运维直办）
    if (!current.length) fail('无授权审批人，挂待办');
    if (d.canReviewUnit(me,j.unit) !== true || !identity(me).some(x => current.includes(x))) {
      fail('无权限或不存在');
    }
  }

  async function approveActor(me,j,req,e,top=false) {
    approverGate(me,req);
    sameHandGate(me,j,req);
    const current = await reviewers(j.unit,top);
    reviewerGate(me,j,current,e,top);
    // 10-10 U路（Codex 0003 U-2）：运维代审时，被代的原应审批人不能就是提议人本人（同 distinct 口径，按提议人全部身份比）
    if (me.role === 'admin') req.actingFor = typeof e.actingFor === 'string' && current.includes(e.actingFor) ? e.actingFor : '';   // 只记名单里真有的原审批人，没指名／伪造的记空＝运维直办
    req.reviewBy = me._openid;
    req.reviewName = me.name || '';
    req.reviewRole = me.role;
    req.reviewAt = d.now();
    req.reviewNote = text(e.reviewNote,200,e.approve === false ? 2 : 0);
  }

  const REQ_STATES = ['wenxi_pending','keeper_confirm','completed'];
  function versionMoved(j,req) {
    return j.rev !== req.baseRev || (j.confirmVer || 0) !== req.baseConfirmVer ||
      (j.wenxiBills || []).length !== req.baseBillVer;
  }
  function checkVersion(j,req,e) {
    revision(j,e,REQ_STATES);
    if (versionMoved(j,req)) fail('资料或单据已变，请刷新重提');
  }

  // ---- 关闭／补拍：同一份门，处理函数与 acts 共用（抛 UnitStockError＝被拒） ----
  function baseGate(action,me,j) {
    const proposing = action.startsWith('propose');
    role(me,proposing ? ['keeper','admin'] : ['boss','admin']);
    scopeJob(me,j,proposing ? 'submit' : undefined);   // 问1004-97：提议是写，只认「提」授权
    if (j.direction !== 'out' || j.exported !== true) fail('无权限或不存在');
  }
  // 新提议的状态门（不含 e 的部分：版本号 rev 与证据由处理函数另验）
  function proposeStateGate(close,j,existing) {
    if (!REQ_STATES.includes(j.status)) fail(c.CONFLICT);
    if (j.pendingRefix && j.pendingRefix.length) fail('先处理待批补拍更正');
    if (!close && existing && existing.status === 'approved' && !existing.uploadedVersion) fail('已有待上传补拍版本');
    if (close) {
      if (!hasResidual(j)) fail('没有待关闭在途量');
      if ((j.wenxiBills || []).length > (j.confirmVer || 0)) fail('先确认现场实发');
    }
  }
  function reviewStateGate(me,j,existing) {
    if (!existing || existing.status !== 'proposed') fail(c.CONFLICT);
    if (!REQ_STATES.includes(j.status) || versionMoved(j,existing)) fail(c.CONFLICT);
    approverGate(me,existing);
    sameHandGate(me,j,existing);
  }
  // acts 用：返回该单上此人此刻能提交的关闭／补拍动作；current 是现任审批人名单（异步取好传入）
  function reqActs(me,j,current) {
    const out = [];
    const ok = fn => { try { fn(); return true; } catch (err) { return false; } };
    for (const [close,pro,rev,key] of [[true,'proposeUnitClose','reviewUnitClose','closeReq'],[false,'proposeUnitRetake','reviewUnitRetake','retakeReq']]) {
      const existing = j[key];
      if (ok(() => { baseGate(pro,me,j); proposeStateGate(close,j,existing); })) out.push(pro);
      if (ok(() => { baseGate(rev,me,j); reviewStateGate(me,j,existing); reviewerGate(me,j,current,null); })) out.push(rev);
    }
    return out;
  }

  async function handle(action,tx,me,e) {
    const close = ['proposeUnitClose','reviewUnitClose'].includes(action);
    const retake = ['proposeUnitRetake','reviewUnitRetake'].includes(action);
    if (!close && !retake) return undefined;
    const proposing = action.startsWith('propose');
    role(me,proposing ? ['keeper','admin'] : ['boss','admin']);
    const id = idCheck(e,'id');
    const j = await read(tx,'jobs',id);
    baseGate(action,me,j);
    const key = close ? 'closeReq' : 'retakeReq';
    const existing = j[key];
    if (proposing) {
      const reqId = text(e.reqId,200,1);
      const payloadHash=hash(JSON.stringify({reason:text(e.reason,200,2),
        stopConfirmed:close?e.stopConfirmed:null,evidence:close?e.evidence:null,
        rows:close&&e.closeRows!==undefined?c.rowsOf(e.closeRows,true):null}));
      if (existing && existing.reqId === reqId) {
        if (existing.payloadHash !== payloadHash) fail('请求编号已用于别的内容');
        return {id,replay:true,needsReviewer:existing.needsReviewer};
      }
      revision(j,e,REQ_STATES);
      proposeStateGate(close,j,existing);
      const expectedReviewers = await reviewers(j.unit);
      const req = {reqId,payloadHash,status:'proposed',baseRev:j.rev+1,
        baseConfirmVer:j.confirmVer || 0,baseBillVer:(j.wenxiBills || []).length,
        reason:text(e.reason,200,2),proposedBy:me._openid,proposedName:me.name || '',proposedRole:me.role,
        proposedIds:identity(me),proposedAt:d.now(),expectedReviewers,
        needsReviewer:expectedReviewers.length === 0};
      if (close) {
        if (e.stopConfirmed !== true || !Array.isArray(e.evidence) || !e.evidence.length ||
            e.evidence.length > 8 || e.evidence.some(x => typeof x !== 'string')) {
          fail('需现场停用确认及内部凭证');
        }
        if (typeof d.closeFilesOk !== 'function') fail('UNITSTOCK_DEPENDENCY: closeFilesOk');
        if (await d.closeFilesOk(j,e.evidence,me) !== true) fail('停用凭证路径不对');
        req.stopConfirmed = true;
        req.evidence = e.evidence.slice();
        req.rows = rowsFrom(remaining(j));
        if (e.closeRows !== undefined) {
          const wanted = aggregate(c.rowsOf(e.closeRows,true));
          const left = remaining(j);
          for (const [spec,a] of wanted) {
            const max = left.get(spec);
            if (!max || a.pieces > max.pieces || a.milli > max.milli) fail('关闭量超过待关闭量');
          }
          if (![...wanted.values()].some(a => a.pieces || a.milli)) fail('关闭量不能为空');
          req.rows = rowsFrom(wanted);
        }
      } else req.expectedVersion = req.baseBillVer + 1;
      j[key] = req;
      transition(j,me,j.status,req.reason);
      await write(tx,'jobs',j);
      return {id,needsReviewer:req.needsReviewer};
    }
    if (!existing) fail('无权限或不存在');
    if (existing.status === 'approved') return {id,replay:true};
    if (existing.status !== 'proposed' || typeof e.approve !== 'boolean') fail(c.CONFLICT);
    checkVersion(j,existing,e);
    reviewStateGate(me,j,existing);
    await approveActor(me,j,existing,e);
    if (e.approve && close) {
      const left = remaining(j),toClose = aggregate(existing.rows);
      const bs = await balances(tx,j.unit,toClose);
      const closed = aggregate(j.closedRows || []);
      for (const [spec,a] of toClose) {
        const residual = left.get(spec),b = bs.get(spec);
        if (!residual || residual.pieces < a.pieces || residual.milli < a.milli ||
            b.inTransitPieces < a.pieces || Math.round(b.inTransit*1000) < a.milli) fail(c.CONFLICT);
        move(b,'inTransit',-a.pieces,-a.milli);
        residual.pieces -= a.pieces;
        residual.milli -= a.milli;
        const old = closed.get(spec) || {...a,pieces:0,milli:0};
        old.pieces += a.pieces;
        old.milli += a.milli;
        closed.set(spec,old);
        await saveBalance(tx,b,id,me);
        await write(tx,'ledger',{_id:'ucl_'+id+'_'+hash(existing.reqId+'|'+spec),kind:'close',
          unit:j.unit,specKey:spec,spec:a.spec,direction:'out',pieces:0,weight:0,
          jobId:id,code:j.code,balVer:b.ver,reason:existing.reason,by:me._openid,
          byName:me.name || '',at:d.now(),proof:existing.evidence.slice(),actingFor:existing.actingFor || ''},true);
      }
      j.residualRows = rowsFrom(left);
      j.closedRows = rowsFrom(closed);
    }
    existing.status = e.approve ? 'approved' : 'rejected';
    const next = close && e.approve ? (hasResidual(j) ? 'keeper_confirm' : 'completed') : j.status;
    transition(j,me,next,existing.reviewNote);
    if (retake && e.approve) existing.baseRev = j.rev;
    await write(tx,'jobs',j);
    return {id};
  }

  function uploadAllowed(j) {
    const req = j.retakeReq;
    return !!req && req.status === 'approved' && req.expectedVersion === (j.wenxiBills || []).length+1 &&
      req.baseRev === j.rev && !req.uploadedVersion;
  }

  function consumeUpload(j) {
    if (j.retakeReq && uploadAllowed(j)) j.retakeReq.uploadedVersion = (j.wenxiBills || []).length + 1;
  }

  async function proposeRefix(tx,me,j,e) {
    if (j.pendingRefix && j.pendingRefix.length) return {id:j._id,fixIds:j.pendingRefix.slice(),replay:true};
    const old = aggregate(j.accountedRows || []),fresh = aggregate(j.actualRows);
    const all = new Map([...old,...fresh]);
    const targets = await reviewers(j.unit,true),ids = [];
    const version = j.wenxiBills.length;
    for (const [key,a] of all) {
      const before = old.get(key) || {pieces:0,milli:0};
      const after = fresh.get(key) || {pieces:0,milli:0};
      if (before.pieces === after.pieces && before.milli === after.milli) continue;
      const original = (j.confirmedRows || j.accountedRows).find(r => r.specKey === key);
      if (!original) fail('缺原确认行，先核清');
      const refId = 'uc_'+j._id+'_'+original.lineId;
      const ref = await read(tx,'ledger',refId);
      if (!ref || ref.kind !== 'confirm' || ref.jobId !== j._id || ref.specKey !== key) fail('原确认行不对');
      const id = 'usf_'+hash('refix|'+j._id+'|'+version+'|'+key+'|'+(e.reqId || ''));
      const existing = await read(tx,'fixes',id);
      if (existing) {
        if (existing.status !== 'proposed') fail('该版本提议已处理，请刷新后重提');
        ids.push(id);
        continue;
      }
      const b = (await balances(tx,j.unit,new Map([[key,a]]))).get(key);
      const target = {pieces:b.bookPieces+before.pieces-after.pieces,
        weight:(Math.round(b.book*1000)+before.milli-after.milli)/1000};
      await write(tx,'fixes',{_id:id,type:'refix',refId,unit:j.unit,specKey:key,spec:a.spec,
        jobId:j._id,billVer:version,baseJobRev:j.rev+1,baseVer:b.ver,
        before:{pieces:b.bookPieces,weight:b.book},after:target,
        beforeRows:(j.accountedRows || []).filter(r=>r.specKey===key),
        afterRows:j.actualRows.filter(r=>r.specKey===key),
        confirmIds:j.confirmIds || [j.confirmBy],status:'proposed',rev:0,
        reason:'补拍后实发数变化',proposedBy:me._openid,proposedIds:identity(me),
        proposedName:me.name || '',proposedAt:d.now(),expectedReviewers:targets,
        needsReviewer:targets.length===0},true);
      ids.push(id);
    }
    j.pendingRefix = ids;
    if (!ids.length) j.confirmVer = version;
    transition(j,me,hasResidual(j)?'keeper_confirm':ids.length?'keeper_confirm':'completed','补拍资料待核');
    await write(tx,'jobs',j);
    return {id:j._id,fixIds:ids,needsReviewer:targets.length===0};
  }

  async function reviewRefix(tx,me,e) {
    if (typeof e.fixId !== 'string') return undefined;
    const f = await read(tx,'fixes',e.fixId);
    if (!f || f.type !== 'refix') return undefined;
    role(me,['boss','admin']);
    const j = await read(tx,'jobs',f.jobId);
    scopeJob(me,j);
    if (f.status === 'approved') return {fixId:f._id,replay:true};
    if (f.status !== 'proposed' || f.rev !== e.rev || typeof e.approve !== 'boolean') fail(c.CONFLICT);
    if (j.rev !== f.baseJobRev || j.wenxiBills.length !== f.billVer ||
        !j.pendingRefix || !j.pendingRefix.includes(f._id)) fail('资料或单据已变，请刷新重提');
    await approveActor(me,j,f,e,true);
    const original = await read(tx,'ledger',f.refId);
    if (!original || original.kind !== 'confirm' || original.jobId !== j._id ||
        original.unit !== f.unit || original.specKey !== f.specKey) fail('原确认行不对');
    const group = new Map([[f.specKey,{spec:f.spec,specKey:f.specKey}]]);
    const b = (await balances(tx,j.unit,group)).get(f.specKey);
    if (b.ver !== f.baseVer) fail('账已变，请刷新');
    if (e.approve) {
      const p=f.after.pieces-b.bookPieces,w=Math.round(f.after.weight*1000)-Math.round(b.book*1000);
      const base={kind:'refix',unit:f.unit,specKey:f.specKey,spec:f.spec,jobId:j._id,
        lineId:original.lineId,code:j.code,truck:j.truck,fixId:f._id,refId:f.refId,
        reason:f.reason,by:me._openid,byName:me.name||'',at:d.now(),actingFor:f.actingFor||''};
      const prefix='ucr_'+j._id+'_'+original.lineId+'_v'+f.billVer;
      await c.ledger(tx,{...base,_id:prefix+'_p',direction:p>=0?'in':'out'},p,0,b.ver+1);
      await c.ledger(tx,{...base,_id:prefix+'_w',direction:w>=0?'in':'out'},0,w,b.ver+1);
      move(b,'book',p,w);
      // 关闭过的通知单永不因补拍重新占用。尚未关闭的原任务按更正事实重新核余量。
      const closed=aggregate(j.closedRows||[]).get(f.specKey);
      if (!closed || (!closed.pieces&&!closed.milli)) {
        const approved=aggregate(j.approvedRows).get(f.specKey),actual=aggregate(f.afterRows).get(f.specKey)||{pieces:0,milli:0};
        const left=remaining(j),rem=left.get(f.specKey);
        const np=Math.max(0,approved.pieces-actual.pieces),nw=Math.max(0,approved.milli-actual.milli);
        move(b,'inTransit',np-rem.pieces,nw-rem.milli);rem.pieces=np;rem.milli=nw;
        j.residualRows=rowsFrom(left);
      }
      await saveBalance(tx,b,j._id+'_v'+f.billVer,me);
      j.accountedRows=(j.accountedRows||[]).filter(r=>r.specKey!==f.specKey).concat(f.afterRows.map(r=>pick(r,ROW)));
    }
    f.status=e.approve?'approved':'rejected';f.rev++;
    j.pendingRefix=j.pendingRefix.filter(id=>id!==f._id);
    const otherIds=j.pendingRefix.slice();
    const accounted=aggregate(j.accountedRows||[]),actual=aggregate(j.actualRows||[]);
    const keys=new Set([...accounted.keys(),...actual.keys()]);
    const settled=[...keys].every(key=>{const a=accounted.get(key)||{pieces:0,milli:0},b=actual.get(key)||{pieces:0,milli:0};return a.pieces===b.pieces&&a.milli===b.milli;});
    if (!otherIds.length && e.approve && settled) j.confirmVer=f.billVer;
    transition(j,me,hasResidual(j)||!settled||otherIds.length?'keeper_confirm':'completed',f.reviewNote);
    for (const id of otherIds) {
      const other=await read(tx,'fixes',id);
      if (!other || other.status!=='proposed') fail(c.CONFLICT);
      other.baseJobRev=j.rev;
      await write(tx,'fixes',other);
    }
    await write(tx,'fixes',f);
    await write(tx,'jobs',j);
    return {fixId:f._id};
  }

  return {handle,uploadAllowed,consumeUpload,hasResidual,rowsFrom,remaining,proposeRefix,reviewRefix,
    approveActor,requestKeys,identity,reqActs,reviewers};
};
