// 指导价维护：建龙每期发新价，在这里录一次，库存和金额全部跟着走
// 口径与总表一致：我方采购单价 = 建龙价 － 价差
const AI = require('../../utils/ai.js');   // AI 价格走势预判（每天 06:00 预生成，只读）
const { go } = require('../../utils/go.js');   // 跳转兜底：失败不许静默（全项目一份）
const { call, alert } = require('../../utils/api.js');
const { submitFlow } = require('../../utils/submitFlow.js');   // 2026-09-24 C2 F11：写动作走三态（提交编号、连点、结果未明、提交时）
const modal = require('../../utils/api.js').modal || (o => wx.showModal(o));   // 走查 E7：弹窗统一配色（桩里没有 modal 时退回系统弹窗）
const R = require('../../utils/role.js');
const { peekMe } = require('../../utils/user.js');
const { today: fmtToday } = require('../../utils/fmt.js');
const { normSpec, diaOf, catOf, priceOf, fetchOrders, fetchPricesFor, expandPrices } = require('../../utils/price.js');

// 非工作日归到**前一个工作日**（马超 2026-09-20 把「周末用周五」推广到法定节假日；
// 补班日虽然是周末但要上班，按当天，不归）。生效日期落非工作日会被服务端拒。
// 名字保留 toFriday 是为了不动二十来处调用方；判据已经换成 utils/holiday.js 的工作日历。
const { isWorkday, prevWorkday } = require('../../utils/holiday.js');
function toFriday(ymd) {
  const w = isWorkday(ymd);
  if (w === true) return ymd;
  if (w === false) return prevWorkday(ymd);
  const t = new Date(String(ymd) + 'T00:00:00Z');
  if (isNaN(t.getTime())) return ymd;
  const dw = t.getUTCDay();
  if (dw === 6) t.setUTCDate(t.getUTCDate() - 1);
  else if (dw === 0) t.setUTCDate(t.getUTCDate() - 2);
  return t.toISOString().slice(0, 10);
}
// 界面上说这件事的统一说法：别再写死「周末」「周五」——今天就是个周日的工作日
function whyMoved(raw, to) { return raw + ' 不是工作日，生效日期按规则归到上一个工作日 ' + to; }

// 建龙指导价表的固定档位。8-10mm 是一档管两个直径，存的时候拆成两条，
// 不拆的话 Φ10 永远匹配不到价。
// base = 建龙价默认值；net = 网价默认值（进货用建龙价，销售用网价）
const CATALOG = [
  { key: 'gx6',   category: '高线',   label: '6mmHPB300',    dias: [6],     base: 3275, net: 3650 },
  { key: 'gx810', category: '高线',   label: '8-10mmHPB300', dias: [8, 10], base: 3175, net: 3550 },
  { key: 'pl6',   category: '盘螺',   label: '6mm',          dias: [6],     base: 3375, net: 3750 },
  { key: 'pl810', category: '盘螺',   label: '8-10mm',       dias: [8, 10], base: 3175, net: 3550 },
  { key: 'pl12',  category: '盘螺',   label: '12mm',         dias: [12],    base: 3275, net: 3650 },
  { key: 'lw12',  category: '螺纹钢', label: '12mmHRB400E',  dias: [12],    base: 3125, net: 3500 },
  { key: 'lw14',  category: '螺纹钢', label: '14mmHRB400E',  dias: [14],    base: 3125, net: 3500 },
  { key: 'lw16',  category: '螺纹钢', label: '16mmHRB400E',  dias: [16],    base: 3045, net: 3420 },
  { key: 'lw18',  category: '螺纹钢', label: '18mmHRB400E',  dias: [18],    base: 3045, net: 3420 },
  { key: 'lw20',  category: '螺纹钢', label: '20mmHRB400E',  dias: [20],    base: 2945, net: 3320 },
  { key: 'lw22',  category: '螺纹钢', label: '22mmHRB400E',  dias: [22],    base: 3045, net: 3420 },
  { key: 'lw25',  category: '螺纹钢', label: '25mmHRB400E',  dias: [25],    base: 3045, net: 3420 },
  { key: 'lw28',  category: '螺纹钢', label: '28mmHRB400E',  dias: [28],    base: 3095, net: 3470 },
  { key: 'lw32',  category: '螺纹钢', label: '32mmHRB400E',  dias: [32],    base: 3095, net: 3470 }
];

// 「今天」一律按北京时间，不看手机时区（人出差到别的时区就会取错日子）
const today = fmtToday;

// 页面一打开就有内容可录，云端取不到上一期也不影响填报
function initRows(spread) {
  return CATALOG.map(c => ({
    key: c.key, category: c.category, label: c.label,
    dias: c.dias, mill: String(c.base), net: String(c.net),
    our: String(Number(c.base) - Number(spread))
  }));
}

Page({
  data: {
    // 光斑跟手机倾斜（L7），由 app.js 的 Page 包装统一喂
    gx: 0, gy: 0,

    // 指导价由物采维护（服务端 savePrices/deletePrices 只放 purchase/admin）。
    // 这页以前没门禁，库管/领导从看板「去补价」进来能点保存，点了只会看到「失败」
    // 这里只是初值：新设备/清过缓存时本地角色兜底给「库管」，物采会看不见保存按钮。
    // 真实角色在 onShow 里按服务端认到的账号重算（2026-09-18 走查）
    canEdit: R.isPurchase(),
    loadErr: '',   // 指导价历史加载错误提示（先声明，setData 时才填）
    date: today(),
    spread: '103',
    rows: initRows(103),
    lastDate: '',
    saving: false,
    // 一进页面就是「载入中」：不这样的话首帧会把 initRows 的内置示例价当成「上一期报价」摆出来，
    // 手快点保存就把示例价存成今天的建龙价（2026-09-18 走查）
    loading: true,
    loaded: false,   // 历史价真的读回来了没有（走查 J4：没读到不许保存）
    dateHint: '',
    saveOk: null,
    savedDates: [],
    impOpen: false, impErr: '', importing: false,
    pending: [],        // 有到货、但当日指导价还没配齐的发货日
    fixing: false
  },

  onLoad() {
    this.pickDefaultDate();
    this.load();
    this.checkPending();
  },
  onShow() {
    // 角色以服务端认到的账号为准，本地缓存兜底（见 data.canEdit 那条注释）
    const me = peekMe();
    const r = (me && me.role) ? String(me.role) : '';
    if (r) this.setData({ canEdit: r === 'purchase' || r === 'admin' });
    this.checkPending(); this.loadAi();
  },
  // 失败后有路可退：页面开了下拉刷新，重来一次（原来文案写「请下拉重试」，但根本没开）
  onPullDownRefresh() {
    this.setData({ loadErr: '', loading: true });
    this.load();
    this.checkPending();
    setTimeout(() => wx.stopPullDownRefresh(), 400);
  },
  // 读每日批量里的价格区间；读不到就不显示（aiBand 为空）
  loadAi() {
    AI.daily().then(d => {
      const rows = d && d.bands ? AI.bandRows(d.bands).slice(0, 6) : [];
      this.setData({ aiBand: rows.length ? { rows, note: d.bandNote || '', gen: d.genText, stale: d.stale, n: Math.max(...rows.map(r => r.n)) } : null });
    });
  },

  // 默认日期取最近一次入库的发货日，不取今天。
  // 取今天是上次踩的坑：货是 13 号发的，日期填成 14 号，定价按当日全等匹配，一条都对不上。
  pickDefaultDate() {
    call('qLastIn')
      .then(r => {
        const ymd = (r && String(r.date || '')) || '';
        if (/^\d{4}-\d{2}-\d{2}$/.test(ymd)) {
          const fri = toFriday(ymd);
          this.setData({
            date: fri,
            dateHint: fri === ymd ? ('默认取最近一次入库的发货日 ' + ymd)
              : ('最近入库 ' + whyMoved(ymd, fri))
          });
        } else {
          this.setData({ dateHint: '还没有入库单据，默认填今天' });
        }
      })
      .catch(() => {});
  },

  noop() {},
  dismissOk() { this.setData({ saveOk: null }); },

  // 上一期的价当默认值，建龙调价时通常只有几档动，不用每次全打一遍
  load() {
    this.setData({ loading: true });
    // 全部报价原始文档走云函数（服务端认人后才给），前端自行 expandPrices
    call('qPrices')
      .then(data => {
        // 展开成扁平价目（兼容新的整条记录与老的逐条记录），再按日期归堆
        const flat = expandPrices(data || []);
        const byDate = {};
        flat.forEach(p => {
          const dt = String(p.date);
          (byDate[dt] = byDate[dt] || []).push(p);
        });
        const dates = Object.keys(byDate).sort().reverse();
        const lastDate = dates[0] || '';
        const prev = {};
        let spread = 103;
        (byDate[lastDate] || []).forEach(p => {
          prev[String(p.category) + '|' + Number(p.diameter)] = {
            mill: Number(p.mill),
            net: (p.net !== undefined && p.net !== null) ? Number(p.net) : null
          };
          if (p.spread !== undefined && p.spread !== null) spread = Number(p.spread);
        });
        // 周末镜像标记：周五存价时会把周六、周日按同价一并写好（mirrorOf 记来源），
        // 列表里标出来，免得误以为周末单独出过价。
        const _mir = {};
        (data || []).forEach(doc => {
          if (doc && doc.date) _mir[String(doc.date)] = String(doc.mirrorOf || '');
        });
        const savedDates = dates.map(d => ({ date: d, n: byDate[d].length, mirror: _mir[d] || '' }));
        this.setData({ savedDates: savedDates, loaded: true });   // 走查 J4：加载成功才允许保存
        this.fill(prev, lastDate, spread);
      })
      // 不能静默吞掉：失败后「已存报价日期」整块消失（看着像系统里一期都没有），
      // 而表单里还留着 initRows 的内置示例价，库管直接点保存就把一套示例价
      // 存成了今天的建龙价，并成为「就近沿用」的最新一期。
      .catch(err => this.setData({
        loading: false,
        loadErr: '指导价历史没加载出来：' + ((err && (err.message || err.errMsg)) || err) +
                 '。请下拉重试——在加载成功之前不要保存，表里现在是默认值不是真实报价。'
      }));
  },

  // 防呆：列出「有到货、但当日指导价没配齐」的发货日。
  // 每天的货只认当日指导价，缺哪天哪天就算不出钱——这里把缺的天直接摆出来。
  checkPending() {
    // 直发也按当日指导价暂估成本，看板 loadPriced 用的是 ['in','direct']。
    // 这里只查 in 的话，某天只有直发就漏掉，看板红字提示但这页列不出那天。
    fetchOrders({ modeIn: ['in', 'direct'] }).then(orders => {
      const dates = [];
      orders.forEach(o => {
        const d = String(o.date || '');
        if (d && dates.indexOf(d) < 0) dates.push(d);
      });
      if (!dates.length) { this.setData({ pending: [] }); return; }
      fetchPricesFor(dates).then(prices => {
        const miss = {};
        orders.forEach(o => {
          const d = String(o.date || '');
          (o.items || []).forEach(it => {
            // 已结算的行不算缺价：它的成本来自钢厂结算单的实际含税金额，
            // 压根不看指导价。原来不判这一条，8-10 那批 11 车明明早就按结算单
            // 回填过真实价，只因当时没录 8-10 的指导价，这一天就**永久**挂在
            // 「还缺当日指导价」里；库存页对同一件事按 costPrice>0 判，
            // 两页对同一天给出相反结论。
            const settled = it.settled === true
              && (Number(it.costAmount) > 0 || Number(it.costPrice) > 0);
            if (settled) return;
            const p = priceOf(prices, normSpec(it.spec), d);
            if (!(p > 0)) {
              (miss[d] = miss[d] || {})[catOf(it.spec) + 'Φ' + diaOf(it.spec)] = true;
            }
          });
        });
        const pending = Object.keys(miss).sort().map(d => ({ date: d, n: Object.keys(miss[d]).length }));
        this.setData({ pending: pending });
      }).catch(() => {});
    }).catch(() => {});
  },

  // 点某个待补价的发货日 → 生效日期自动填成那天
  fillDate(e) {
    const raw = e.currentTarget.dataset.date;
    const date = toFriday(raw);   // 发货日若是周末，生效日期归到周五
    this.setData({
      date: date,
      dateHint: date === raw ? ('正在补 ' + date + ' 的当日指导价')
        : ('发货日 ' + whyMoved(raw, date))
    });
    wx.pageScrollTo({ scrollTop: 0, duration: 200 });
    wx.showToast({ title: '生效日期已设为 ' + date, icon: 'none' });
  },

  // 把当前这套价，一次存到所有待补价的发货日（建龙当日没变价时用，省得挨天切）
  saveAllPending() {
    const built = this.buildList();
    if (!built) return;
    // 周末发货日归到周五并去重（否则保存这些周末日期会被服务端拒、整批卡住）。
    // 归到周五之后可能和已经录过价的周五撞上，那天并不缺价，不能顺手覆盖掉 ——
    // 覆盖了就是拿今天的价改写历史那一期，在「就近沿用」规则下，
    // 那天之后所有未结算单据的暂估成本会跟着一起变。
    const pend = this.data.pending || [];
    const seen = {};
    const items = [];
    // 已经录过价的那一期（比如那个周五）跳过：它缺的只是某一两档，整条覆盖等于拿今天的价改写历史
    // ——上面注释写着「不能顺手覆盖」，代码以前只做了去重没做跳过（2026-09-02 通篇查抓到）
    const has = {};
    (this.data.savedDates || []).forEach(x => { has[x.date] = 1; });
    const skipped = [];
    pend.forEach(p => {
      const d = toFriday(p.date);
      if (seen[d]) return;
      seen[d] = true;
      if (has[d]) { skipped.push(d); return; }
      items.push({ date: d, from: p.date, n: p.n });
    });
    const dates = items.map(x => x.date);
    if (!dates.length) {
      modal({ title: '没有能补的日子', showCancel: false, content: skipped.length
        ? (skipped.join('、') + ' 已经录过价，只是缺个别档。请点开那一天，把缺的那几档单独补上，别整条覆盖。')
        : '没有待补价的发货日' });
      return;
    }
    const lines = items.map(x => '　· ' + x.date + '（缺 ' + x.n + ' 档'
      + (x.from === x.date ? '' : '，发货日 ' + x.from + ' 不是工作日，归到 ' + x.date) + '）').join('\n');
    modal({
      title: '一次补齐全部到货日',
      // 走查 E15：正文精简到 40 字内
      content: '按价差 ' + built.spread + ' 写入以下日期：\n' + lines
        + '\n仅限这几天建龙价相同时使用。'
        + (skipped.length ? '\n已录过价的日子不动。' : ''),
      confirmText: '全部补齐',
      success: m => {
        if (!m.confirm) return;
        this.setData({ fixing: true });
        wx.showLoading({ title: '补齐中', mask: true });
        let okN = 0, failN = 0, unkN = 0;   // 2026-09-24 F11 话术（设计复核 202，审核定）①：结果未明单独数
        const run = i => {
          if (i >= dates.length) {
            wx.hideLoading();
            this.setData({ fixing: false });
            modal({
              title: '补齐完成',
              content: '成功 ' + okN + ' 天' + (failN ? ('，失败 ' + failN + ' 天') : '') + (unkN ? ('，' + unkN + ' 天还没确认') : '') + '，库存金额将重新计算。',
              showCancel: false,
              success: () => { this.load(); this.checkPending(); }
            });
            return;
          }
          // 某天失败也跳过继续，不整批中断
          submitFlow('savePrices', { date: dates[i], spread: built.spread, list: built.list })
            .then(() => { okN++; run(i + 1); })
            .catch(err => { if (err && err.unknown) unkN++; else failN++; run(i + 1); });
        };
        run(0);
      }
    });
  },

  // 从当前表单拼出要存的价目列表；缺价/格式错返回 null 并提示
  buildList() {
    const d = this.data;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d.date)) {
      wx.showToast({ title: '生效日期格式有误', icon: 'none' }); return null;
    }
    const spRaw = String(d.spread).trim();
    if (!/^\d+(\.\d+)?$/.test(spRaw)) { wx.showToast({ title: '价差须为非负数字', icon: 'none' }); return null; }
    const sp = Number(spRaw);
    if (!(sp >= 0 && sp < 100000)) { wx.showToast({ title: '价差数值不对', icon: 'none' }); return null; }
    const list = [];
    let bad = '', badNeg = '';
    d.rows.forEach(r => {
      const mill = Number(r.mill);
      const net = Number(r.net);
      if (!(mill > 0)) { bad = bad || r.label; return; }
      if (mill <= sp) { badNeg = badNeg || r.label; return; }   // 价差≥建龙价 → 我方采购价成负数，拦下
      r.dias.forEach(dia => list.push({
        diameter: dia, category: r.category, label: r.label, mill: mill,
        net: net > 0 ? net : 0
      }));
    });
    if (bad) { wx.showToast({ title: bad + ' 没填价', icon: 'none' }); return null; }
    if (badNeg) { wx.showToast({ title: badNeg + ' 的建龙价≤价差，我方价会成负数，请核对价差', icon: 'none' }); return null; }
    return { list: list, spread: sp };
  },

  // 删除某天的报价：录错/录漏时清掉整天，重新上传或录入
  delDate(e) {
    const date = e.currentTarget.dataset.date;
    modal({
      title: '删除该日报价',
      // 走查 E15：正文精简到 40 字内；E8 删除用红色
      content: '删除 ' + date + ' 的全部报价（含联动周末价），之后的发货改按更早一期的价计算。',
      confirmText: '删除', danger: true,
      success: m => {
        if (!m.confirm) return;
        wx.showLoading({ title: '删除中', mask: true });
        submitFlow('deletePrices', { date: date })
          .then(res => {
            wx.hideLoading();
            wx.showToast({ title: '已删除 ' + res.removed + ' 条', icon: 'none' });
            this.load();
            this.checkPending();
          })
          .catch(err => { wx.hideLoading(); alert('删除失败', err); });
      }
    });
  },

  fill(prev, lastDate, spread) {
    const rows = CATALOG.map(c => {
      const hit = prev[c.category + '|' + c.dias[0]];
      const mill = hit ? hit.mill : c.base;
      const net = (hit && hit.net !== null && hit.net !== undefined) ? hit.net : c.net;
      return {
        key: c.key, category: c.category, label: c.label,
        dias: c.dias, mill: String(mill), net: String(net),
        our: String(Number(mill) - Number(spread))
      };
    });
    this.setData({
      rows: rows, lastDate: lastDate, loading: false,
      spread: String(spread)
    });
  },


  // ---- 批量导入指导价 ----
  // 把「建投物贸太原建筑钢材工程采购指导价」逐日导入。价格按 CATALOG 档位对号入座，
  // 一天写一条（与 savePrices 同口径：一天一条整记录，原子覆盖）。
  openImport() { this.setData({ impOpen: true, impErr: '' }); },
  closeImport() { this.setData({ impOpen: false }); },

  // 已核对的近几期（建龙价 / 网价），按表逐档列出
  presetBatches() {
    const A = { gx6:[3275,3650], gx810:[3175,3550], pl6:[3375,3750], pl810:[3175,3550], pl12:[3275,3650],
                lw12:[3125,3500], lw14:[3125,3500], lw16:[3045,3420], lw18:[3045,3420], lw20:[2945,3320],
                lw22:[3045,3420], lw25:[3045,3420], lw28:[3095,3470], lw32:[3095,3470] };
    const B = { gx6:[3295,3670], gx810:[3195,3570], pl6:[3395,3770], pl810:[3195,3570], pl12:[3295,3670],
                lw12:[3125,3500], lw14:[3125,3500], lw16:[3045,3420], lw18:[3045,3420], lw20:[2945,3320],
                lw22:[3045,3420], lw25:[3045,3420], lw28:[3095,3470], lw32:[3095,3470] };
    return [
      { date: '2026-08-17', map: A },
      { date: '2026-08-18', map: A },
      { date: '2026-08-19', map: A },
      { date: '2026-08-20', map: B }
    ];
  },

  importPresets() {
    const spread = Number(this.data.spread) || 0;
    const batches = this.presetBatches();
    // 周末归到当周周五；同一周五重复的只保留最后一期（就近沿用规则下等价）
    const seen = {};
    const jobs = [];
    batches.forEach(b => {
      const d = toFriday(b.date);
      seen[d] = b;                        // 后面的覆盖前面的（同一生效日取最新一期）
    });
    Object.keys(seen).sort().forEach(d => jobs.push({ date: d, map: seen[d].map }));

    if (!jobs.length) { this.setData({ impErr: '没有可导入的数据' }); return; }
    modal({
      title: '导入指导价',
      content: '将导入 ' + jobs.length + ' 期（' + jobs.map(j => j.date).join('、') + '），价差按当前 ' + spread + ' 元/吨计算。已存在的同日报价会被覆盖。',
      confirmText: '导入',
      success: m => {
        if (!m.confirm) return;
        this.setData({ importing: true, impErr: '' });
        wx.showLoading({ title: '导入中', mask: true });
        const runOne = (i) => {
          if (i >= jobs.length) {
            wx.hideLoading();
            this.setData({ importing: false, impOpen: false });
            wx.showToast({ title: '已导入 ' + jobs.length + ' 期', icon: 'none' });
            this.load && this.load();
            return;
          }
          const j = jobs[i];
          const list = [];
          CATALOG.forEach(c => {
            const v = j.map[c.key];
            if (!v) return;
            c.dias.forEach(dia => {
              list.push({ diameter: dia, coil: c.category !== '螺纹钢', category: c.category,
                          label: c.label, mill: Number(v[0]), net: Number(v[1]) });
            });
          });
          submitFlow('savePrices', { date: j.date, spread: spread, list: list })
            .then(() => runOne(i + 1))
            .catch(err => {
              wx.hideLoading();
              this.setData({ importing: false });
              alert('导入失败（' + j.date + '）', err);
            });
        };
        runOne(0);
      }
    });
  },

  onDate(e) {
    // 周六日归周五（指导价周末不出价，服务端会拒周末日期；fillDate/saveAllPending 都归了，唯独手选没归）
    const raw = String(e.detail.value || '');
    const d = toFriday(raw);
    this.setData({ date: d });
    if (d !== raw) wx.showToast({ title: raw + ' 不是工作日，归到 ' + d, icon: 'none' });
  },

  onSpread(e) {
    this.setData({ spread: e.detail.value });
    this.recalc();
  },

  onMill(e) {
    const i = e.currentTarget.dataset.i;
    this.setData({ ['rows[' + i + '].mill']: e.detail.value });
    this.recalc();
  },

  onNet(e) {
    const i = e.currentTarget.dataset.i;
    this.setData({ ['rows[' + i + '].net']: e.detail.value });
  },

  recalc() {
    const sp = Number(this.data.spread || 0);
    const rows = this.data.rows.map(r => Object.assign({}, r, {
      our: String(Math.round((Number(r.mill || 0) - sp) * 100) / 100)
    }));
    this.setData({ rows: rows });
  },

  save() {
    const d = this.data;
    if (d.saving) return;
    // 走查 J4：历史价没加载出来时，表里摆的是内置示例价（3275/3175…）。
    // 这时候点保存，等于把一套假价存成今天的建龙价，还会被「就近沿用」拿去算成本。
    // 所以：没加载成功一律不许保存，先让人下拉刷新。
    if (d.loading || d.loadErr || !d.loaded) {
      modal({ title: '先把历史价加载出来', showCancel: false,
        content: '指导价还没从服务器读到，表里现在是默认值不是真实报价。下拉刷新一次，等价出来了再保存。' });
      return;
    }
    const built = this.buildList();
    if (!built) return;
    const sp = built.spread, list = built.list;

    modal({
      title: '确认保存',
      content: '生效日期 ' + d.date + '，价差 ' + sp + ' 元/吨，共 ' + list.length + ' 条。\n\n'
        + '同一天已存过的会被覆盖。历史日期的价格不动，旧单据仍按当时的价算。',
      confirmText: '保存', warn: true,   // 走查 E8：覆盖保存用琥珀（2026-09-20 改走统一约定，不再各页写死色值）
      success: m => {
        if (!m.confirm) return;
        this.setData({ saving: true });
        wx.showLoading({ title: '保存中', mask: true });
        submitFlow('savePrices', { date: d.date, spread: sp, list: list })
          .then(res => {
            wx.hideLoading();
            this.setData({ saving: false });
            var _mir = (res.dates || []).filter(function (x) { return x !== res.date; }).join('、');
            this.setData({ saveOk: { date: res.date, count: res.count, mirror: _mir } });
            this.load(); this.checkPending();
          })
          .catch(err => {
            wx.hideLoading();
            this.setData({ saving: false });
            alert('保存失败', err);
          });
      }
    });
  },

  goInventory() { go('navigateTo', '/pages/inventory/index', { what: '库存' }); },
  goImport() { go('navigateTo', '/pages/import/index', { what: '一键导入页', hard: true }); }
});
