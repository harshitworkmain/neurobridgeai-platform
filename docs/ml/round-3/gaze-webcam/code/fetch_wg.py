"""Fetches only the dot-test parts of the WebGazer ETRA 2018 dataset (29 GB zip) through range requests."""
import json, sys
from pathlib import Path
from remotezip import RemoteZip
out = Path(sys.argv[1]); want = ('dot_test.webm', 'dot_test_final.webm', '.json', '.tsv', 'specs.txt', 'participant_characteristics.csv')
with RemoteZip('https://webgazer.cs.brown.edu/data/WebGazerETRA2018Dataset_Release20180420.zip') as z:
    for i in z.infolist():
        if i.filename.endswith(want) and not (out / i.filename).exists():
            z.extract(i, out); print(i.filename, i.file_size, flush=True)
print('done', flush=True)
