# -*- coding: utf-8 -*-
"""d780～d799 厂边库演练公用件（2026-10-04）。
只在临时目录里搭「沙箱/厂边库」：04-库存台账 = tools/厂边库 的拷贝（环境变量 CBK_TOOLS 可指向变异副本），
03-导出对账表、99-临时 空目录。夹具全是 FAKE_ 合成数据，不读真表、不读 ~/Desktop/厂边库、不发网络请求。"""
import os, sys, json, shutil, tempfile, subprocess, hashlib, importlib
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import _tmpclean   # 问1090-03：临时目录退出／被信号杀都清

REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def tools():
    return os.path.abspath(os.environ.get('CBK_TOOLS') or os.path.join(REPO, 'tools', '厂边库'))


class Drill:
    def __init__(self, tag):
        self.tag, self.bad, self.n = tag, 0, 0
        prev = sys.excepthook

        def hook(t, v, tb):          # 演练中途抛错也要落一行 ❌ 当末行（变异把被测逻辑打坏时常见）
            prev(t, v, tb)
            print('❌ %s 中途出错（%s：%s），前面 %d 项里 %d 项不过' % (tag, t.__name__, v, self.n, self.bad))
            sys.stdout.flush()
        sys.excepthook = hook

    def ok(self, c, m):
        self.n += 1
        print(('  ✅ ' if c else '  ❌ ') + m)
        self.bad += 0 if c else 1
        return c

    def done(self):
        print(('✅ %s 全部通过（%d 项）' % (self.tag, self.n)) if not self.bad else ('❌ %s %d 项不过' % (self.tag, self.bad)))
        sys.exit(1 if self.bad else 0)


class Sandbox:
    def __init__(self):
        self.tmp = os.path.realpath(tempfile.mkdtemp(prefix='cbk_drill_'))   # macOS /var 是软链，清沙箱会按软链拒
        self.root = os.path.join(self.tmp, '沙箱', '厂边库')
        self.l4 = os.path.join(self.root, '04-库存台账')
        self.exp = os.path.join(self.root, '03-导出对账表')
        self.tmpd = os.path.join(self.root, '99-临时')
        shutil.copytree(tools(), self.l4, ignore=shutil.ignore_patterns('__pycache__', '真跑-*'))
        os.makedirs(self.exp); os.makedirs(self.tmpd)

    def run(self, script, *args, stdin=None, env=None):
        e = dict(os.environ); e.pop('CBK_REAL_ROOT', None); e.update(env or {})
        return subprocess.run([sys.executable, os.path.join(self.l4, script), *args], cwd=self.l4,
                              capture_output=True, text=True, input=stdin, env=e, timeout=600)

    def mod(self, name):
        if self.l4 not in sys.path:
            sys.path.insert(0, self.l4)
        sys.modules.pop(name, None)
        return importlib.import_module(name)

    def cleanup(self):
        shutil.rmtree(self.tmp, ignore_errors=True)


def sha1(p):
    return hashlib.sha1(open(p, 'rb').read()).hexdigest()


# ── 夹具 ──
def price_export(path, days):
    """dailyExportMail 指导价导出表的样子：表头第 4 行。days = {日期: [(品类, 规格材质, 直径, 建龙价)]}"""
    import openpyxl
    wb = openpyxl.Workbook(); ws = wb.active
    ws['A1'] = 'FAKE_指导价导出'
    for c, h in enumerate(['生效日期', '品类', '规格材质', '直径', '网价', '建龙价', '价差', '备注'], 1):
        ws.cell(4, c, h)
    r = 5
    for d in sorted(days):
        for cat, spec, dia, mill in days[d]:
            for c, v in enumerate([d, cat, spec, dia, mill + 375, mill, 103, ''], 1):
                ws.cell(r, c, v)
            r += 1
    os.makedirs(os.path.dirname(path), exist_ok=True)
    wb.save(path)


def ledger(path, prices=(), outs=(), daily=()):
    """最小总表：指导价（表头第 1 行，数据从第 2 行）、出库表（第 1 行表头含「对内/对外」「购货单位」）、入库表。
    prices = [(日期, 品类, 规格, 直径, 建龙价)]；outs = [dict(code, date, spec, weight, price, buyer, channel, truck)]；
    daily = 已在「每日报价」登过的日期"""
    import openpyxl
    sys.path.insert(0, tools())
    import cols as K
    sys.path.pop(0)
    wb = openpyxl.Workbook(); ws = wb.active; ws.title = K.PRICES
    for c, h in enumerate(['生效日期', '品类', '规格材质', '直径', '网价', '建龙价', '采购价', '涨跌', '价差', '我方单价', '备注'], 1):
        ws.cell(1, c, h)
    ws['L1'] = '价差'; ws['M2'] = 103
    for r, (d, cat, spec, dia, mill) in enumerate(prices, 2):
        for c, v in ((1, d), (2, cat), (3, spec), (4, dia), (6, mill)):
            ws.cell(r, c, v)
    wo = wb.create_sheet('出库表')
    hdr = {K.O_SELFNO: '本方出库单号', K.O_TICKET: '提货单号', K.O_DATE: '业务日期', K.O_MODE: '类型', K.O_CHANNEL: '对内/对外',
           K.O_TRUCK: '车牌号', K.O_BUYER: '购货单位', K.O_SPEC: '规格', K.O_GRADE: '牌号', K.O_PIECES: '件数',
           K.O_WEIGHT: '理论重量(吨)', K.O_SELLPRICE: '销售单价', K.O_PAY: '回款状态', K.O_STATUS: '单据状态'}
    for c, h in hdr.items():
        wo.cell(1, c, h)
    for r, x in enumerate(outs, 2):
        wo.cell(r, K.O_TICKET, x['code']); wo.cell(r, K.O_DATE, x['date']); wo.cell(r, K.O_SPEC, x['spec'])
        wo.cell(r, K.O_WEIGHT, x['weight']); wo.cell(r, K.O_SELLPRICE, x.get('price'))
        wo.cell(r, K.O_BUYER, x.get('buyer', 'FAKE_客户甲')); wo.cell(r, K.O_CHANNEL, x.get('channel', '对外'))
        wo.cell(r, K.O_TRUCK, x.get('truck', 'FAKE_车牌')); wo.cell(r, K.O_STATUS, '正常')
    wi = wb.create_sheet('入库表')
    for c, h in ((K.I_DATE, '业务日期'), (K.I_TRUCK, '车牌号'), (K.I_SPEC, '规格'), (K.I_WEIGHT, '理论重量(吨)')):
        wi.cell(1, c, h)
    if daily:
        wq = K.ensure_daily_sheet(wb)
        for i, d in enumerate(daily):
            wq.cell(K.DAILY_FIRST_ROW + i, 1, d)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    wb.save(path)


FLOW_HDR = ['单据编号', '类型', '业务日期', '车牌号', '供货/收货单位', '规格', '件数', '理论重量(吨)', '销售单价(元/吨)',
            '结算状态', '备注', '牌号', '回款状态（系统记载）', '单据状态', 'editCount', 'diffOpen', 'fixCount',
            'docStatus', '结算方式', '付款凭证', 'deleted']


def flow_export(path, rows, period='FAKE_区间'):
    """流水表：表头第 4 行。rows 里每行给 code/date/spec/weight，其余缺省按「绿灯」填。"""
    import openpyxl
    wb = openpyxl.Workbook(); ws = wb.active
    ws['A1'] = 'FAKE_流水表'; ws['A2'] = period
    for c, h in enumerate(FLOW_HDR, 1):
        ws.cell(4, c, h)
    for r, x in enumerate(rows, 5):
        d = {'类型': '出库', '车牌号': 'FAKE_车牌', '供货/收货单位': 'FAKE_客户甲', '件数': 1, '销售单价(元/吨)': 3600,
             '结算状态': '未结算', '备注': '', '牌号': 'HRB400E', '回款状态（系统记载）': '系统记载未付', '单据状态': '正常',
             'editCount': 0, 'diffOpen': 'false', 'fixCount': 0, 'docStatus': 'completed', '结算方式': '对外销售',
             '付款凭证': '', 'deleted': 'false'}
        d.update({'单据编号': x['code'], '业务日期': x['date'], '规格': x['spec'], '理论重量(吨)': x['weight']})
        d.update(x.get('extra', {}))
        for c, h in enumerate(FLOW_HDR, 1):
            ws.cell(r, c, d.get(h))
    os.makedirs(os.path.dirname(path), exist_ok=True)
    wb.save(path)


# ── 同步线桩（d787～d792）：假云端，只在内存里，不发网络请求 ──
class FakeCloud:
    """exports 集合的 batchManifest 记录 + 云存储里的 manifest.json 和文件。dl 记下每一次「下载」的路径。"""
    def __init__(self):
        self.recs, self.store, self.dl = [], {}, []

    def batch(self, eid, prev, cutoff, files, status='ok', ms=None, changes=None, changes_ok=True, notes=None):
        """files = [(kind, name, bytes)]；返回 manifest（可再改，用来造坏批）"""
        d = 'exports/%s/%s/' % (cutoff[:6], eid)
        fs = []
        for kind, name, data in files:
            self.store[d + name] = data
            fs.append({'kind': kind, 'name': name, 'path': d + name, 'sha256': hashlib.sha256(data).hexdigest()})
        man = {'schema': 1, 'exportId': eid, 'status': status, 'prevExportId': prev, 'files': fs,
               'changesSince': changes or [], 'changesSinceOk': changes_ok}
        self.store[d + 'manifest.json'] = man
        self.recs.append({'type': 'batchManifest', 'exportId': eid, 'prevExportId': prev, 'cutoffTag': cutoff,
                          'status': status, 'notes': notes or [], 'generatedAtMs': ms or (len(self.recs) + 1) * 1000})
        return man

    def fm(self, p):
        self.dl.append(p)
        m = self.store.get(p)
        return json.loads(json.dumps(m)) if isinstance(m, dict) else None

    def ff(self, ps):
        self.dl += list(ps)
        return {p: self.store.get(p) for p in ps}

    def sync(self, BS, S, **kw):
        lines = []
        r = BS.sync(self.recs, self.fm, self.ff, S.exp, S.tmpd, out=lines.append, **kw)
        r['out'] = lines
        return r


FLOW = lambda d: '闻喜库-出入库流水表-%s.xlsx' % d
PRICE = lambda d: '闻喜库-指导价-%s.xlsx' % d
EVID = lambda d: '闻喜库-凭证-%s.zip' % d
