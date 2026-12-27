#!/bin/bash
# waits for a file, then runs the jobs given one after the other
D=/tmp/w/gc/store; R=/tmp/w/gc/run; export OMP_NUM_THREADS=1 MKL_NUM_THREADS=1
wait_for=$1; shift
while [ ! -f "$R/$wait_for" ]; do sleep 5; done
for job in "$@"; do
  name=${job%% *}; threads=${job##* }
  /tmp/ve/bin/python /tmp/w/gc/code/gaze2.py $D $R $name $threads >> $R/chain_$(echo $name | tr ':' '_').log 2>&1
done
