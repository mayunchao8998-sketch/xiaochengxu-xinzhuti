# -*- coding: utf-8 -*-
import io,json,glob,os,sys,collections
start,end=sys.argv[1],sys.argv[2]  # YYYY-MM-DD 含首尾
root=os.path.expanduser('~/.claude/projects')
day=collections.defaultdict(lambda:[0,0,0,0])
seen=set()
for f in glob.glob(root+'/**/*.jsonl',recursive=True):
  try:
    if os.path.getmtime(f)<0: continue
    for ln in io.open(f,encoding='utf-8',errors='ignore'):
      if '"usage"' not in ln: continue
      try:o=json.loads(ln)
      except: continue
      ts=o.get('timestamp','')[:10]
      if not(start<=ts<=end): continue
      m=o.get('message') or {}
      u=m.get('usage')
      if not u: continue
      k=(m.get('id'),o.get('requestId'))
      if k in seen: continue
      seen.add(k)
      d=day[ts]
      d[0]+=u.get('input_tokens',0) or 0
      d[1]+=u.get('cache_creation_input_tokens',0) or 0
      d[2]+=u.get('cache_read_input_tokens',0) or 0
      d[3]+=u.get('output_tokens',0) or 0
  except Exception as e: pass
T=[0,0,0,0]
for k in sorted(day):
  v=day[k];tot=sum(v);[T.__setitem__(i,T[i]+v[i]) for i in range(4)]
  print(k,'总',tot,'缓存读',v[2],'占比%.1f%%'%(100.0*v[2]/tot if tot else 0))
n=len(day) or 1;tot=sum(T)
print('合计天数',len(day),'日均总token',tot//n,'日均缓存读',T[2]//n,'缓存读占比%.1f%%'%(100.0*T[2]/tot if tot else 0),'输入',T[0],'写缓存',T[1],'输出',T[3])
