"""The 130 clapping clips of HMDB51 (Kuehne and others, ICCV 2011; CC BY 4.0), read out of the copy on Hugging Face without fetching the other 50 classes."""
import sys
from pathlib import Path
from remotezip import RemoteZip

out = Path(sys.argv[1]); out.mkdir(parents=True, exist_ok=True)
with RemoteZip('https://huggingface.co/datasets/jili5044/hmdb51/resolve/main/hmdb51.zip') as z:
    for n in z.namelist():
        if n.startswith('hmdb51/clap/') and n.endswith('.avi'):
            (out / Path(n).name).write_bytes(z.read(n))
print(len(list(out.glob('*.avi'))), 'clips')
