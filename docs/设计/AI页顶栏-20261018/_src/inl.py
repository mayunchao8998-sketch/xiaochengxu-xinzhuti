# -*- coding: utf-8 -*-
import io,re,sys
for v in ('before','after'):
    p=v+'/pages/aiask/index.wxml'
    w=io.open(p,encoding='utf-8').read()
    m=re.search(r'<template name="inbar">(.*?)</template>',w,re.S)
    body=m.group(1)
    w=re.sub(r'<template is="inbar"[^>]*/>',lambda _:body,w)
    io.open(p,'w',encoding='utf-8').write(w)
    print(v,w.count('is="inbar"'))
# 追加：去掉模板定义本身（渲染器会把它当普通内容多画一份固定条）
for v in ('before','after'):
    p=v+'/pages/aiask/index.wxml'
    w=io.open(p,encoding='utf-8').read()
    w=re.sub(r'<template name="[^"]+">.*?</template>','',w,flags=re.S)
    io.open(p,'w',encoding='utf-8').write(w)
    print(v,'template left',w.count('<template'))
