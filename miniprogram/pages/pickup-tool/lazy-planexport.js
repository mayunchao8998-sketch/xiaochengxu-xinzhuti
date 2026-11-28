// 问1007：pages/planexport 的识别结果落表方法体挪到分包，页面与 logic-planexport.js 里留同名薄壳（utils/lazyshell.js）。this 仍是页面实例。
exports.fillFromOcr = function (H, b) {
    this._ocr = (b.rows || []).slice();
    const rows = this.data.wbRows.slice();
    // 同一规格识别出好几行要**累加**，不能后一行盖掉前一行——
    // 钢材按捆发货，库房把一个规格分两捆开两行是常态。盖掉的后果是少算一捆的吨数，
    // 而合计自校验（明细加总 vs 单上合计）算的是识别出的全部行，照样判「通过」，
    // 页面一句提示都不给（2026-08-30 巡检抓到）。
    const hit = {};
    (b.rows || []).forEach(function (r) {
      const k = String(r.spec || '');
      if (!k) return;
      if (hit[k]) {
        hit[k].weight = Number((hit[k].weight + Number(r.weight || 0)).toFixed(3));
        hit[k].pieces = (hit[k].pieces || 0) + (Number(r.pieces) || 0);
      } else {
        hit[k] = { spec: k, weight: Number(r.weight || 0), pieces: Number(r.pieces) || 0 };
      }
    });
    let matched = 0;
    rows.forEach(function (x) {
      const r = hit[x.spec];
      if (!r) return;
      matched++;
      x.wText = Number(r.weight || 0).toFixed(3);
      x.pcText = r.pieces > 0 && !x.coil ? String(r.pieces) : '';
      x.chg = Math.abs(Number(r.weight || 0) - Number(x.planW || 0)) > 0.0005;
    });
    const d = { wbRows: rows };
    if (b.billNo) d.wbNo = b.billNo;
    if (b.shipDate) d.wbDate = b.shipDate;
    if (b.truck) d.wbTruck = b.truck;
    // 合计跟明细加总对不上就拦一句：这是挡「看错一位数」最有效的一道
    if (b.sumOk === false) {
      d.wbTip = '单上合计 ' + b.total + ' 吨，明细加起来是 ' + b.sum + ' 吨，两个数对不上。照纸核一遍再传。';
    } else if (b.noTotal) {
      // 没找到合计行 = 没得校验，不等于校验通过。这时候最容易漏行、把件数当吨数，
      // 所以明说一句让人自己加一遍
      d.wbTip = '这张单上没找到合计行，系统没法自己核对。请照纸把每行吨数加一遍，确认是 ' + b.sum + ' 吨。';
    } else if (!matched) {
      d.wbTip = '认出来的规格跟这张计划对不上，请照纸手工填。';
    } else if (matched < rows.length) {
      d.wbTip = '只认出 ' + matched + ' 行，剩下的手工填。';
    } else {
      d.wbTip = '';
    }
    this.setData(d);
    this.sumWb();
  };
