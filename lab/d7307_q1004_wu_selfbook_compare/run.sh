#!/bin/bash
export UNITSTOCK_LEGACY_NEW=1
LIST="d606_fifo_booking_returns d607_fifo_booking_inbounds d608_fifo_booking_guards d609_fifo_booking_cents d610_fifo_booking_default d611_weekly_booking d6064_q666_main_spec_by_unit d6075_q723_suggestrank d6086_q741_overall_narrow d6088_q744_daily_todo d6089_q744_approve_exits d6095_q752_fund_gate_matrix d6100_q746_see_vs_sign d6115_q717_getstock_unit"
OUT=/Volumes/尿袋/草稿/AI系/d7307
for f in $LIST; do
  for side in base head; do
    if [ $side = base ]; then D=/Volumes/尿袋/草稿/AI系/base-1102; else D=/Volumes/尿袋/克隆/工作区/m1113-wu; fi
    if [ ! -f $D/lab/$f.js ]; then echo "基线没有" > $OUT/$side-$f.txt; continue; fi
    ( cd $D && perl -e 'alarm 300; exec @ARGV' node lab/$f.js > $OUT/$side-$f.txt 2>&1; echo "exit $?" >> $OUT/$side-$f.txt )
  done
done
echo ALLDONE > $OUT/done.flag
