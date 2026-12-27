#!/bin/bash
# iTracker on GazeCapture (starts when the small network is done), then on the WebGazer pictures
R=/tmp/w/gc/run; export OMP_NUM_THREADS=1 MKL_NUM_THREADS=1; s=$1
while [ ! -f "$R/pred_small_gc.npy" ]; do sleep 5; done
cd /tmp/w/gc/code
/tmp/ve/bin/python itr.py /tmp/ds/gc /tmp/w/gc/store $R /tmp/ds/gz/wg $s 2 gc > $R/itr_gc_$s.log 2>&1
/tmp/ve/bin/python itr.py /tmp/ds/gc /tmp/w/gc/store $R /tmp/ds/gz/wg $s 2 wg > $R/itr_wg_$s.log 2>&1
