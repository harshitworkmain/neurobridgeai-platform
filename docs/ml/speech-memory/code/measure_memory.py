"""How much memory the speech service uses, step by step, in one fresh process.

    python measure_memory.py <speech-service folder> [the Scorer's keyword arguments as JSON] [file to save to]

Prints one line per step: memory in use now, the highest it has been since the step before, and the seconds the step took.
Works on Linux (reads /proc; "own" is the program's own memory and "files" what the system holds of files it reads) and on Windows
(the working set, with the private bytes beside it; there the highest is for the whole run so far).
A third argument names a JSON file to save the steps and the chances in.
The folder must hold test/ with the three recordings and expected.json."""
import ctypes
import gc
import json
import os
import sys
import time
from pathlib import Path

MB = 1024 * 1024


def memory():
    """(in use now, highest so far) in MB. On Windows 'in use' is the working set, which is what Task Manager's Memory column is close to."""
    global split, own, files
    if os.name == 'nt':
        class Counters(ctypes.Structure):
            _fields_ = [('cb', ctypes.c_ulong), ('PageFaultCount', ctypes.c_ulong)] + [(n, ctypes.c_size_t) for n in (
                'PeakWorkingSetSize', 'WorkingSetSize', 'QuotaPeakPagedPoolUsage', 'QuotaPagedPoolUsage', 'QuotaPeakNonPagedPoolUsage', 'QuotaNonPagedPoolUsage', 'PagefileUsage', 'PeakPagefileUsage', 'PrivateUsage')]
        c = Counters(); c.cb = ctypes.sizeof(c)
        ask = ctypes.windll.psapi.GetProcessMemoryInfo; ask.argtypes = (ctypes.c_void_p, ctypes.c_void_p, ctypes.c_ulong)  # without this the handle is cut to 32 bits
        if not ask(ctypes.c_void_p(-1), ctypes.byref(c), c.cb):  # -1 is this process
            raise OSError('Windows did not give the memory counters')
        split = f'(private bytes {c.PrivateUsage / MB:.0f})'
        return c.WorkingSetSize / MB, c.PeakWorkingSetSize / MB
    status = dict(line.split(':', 1) for line in open('/proc/self/status') if ':' in line)
    own, files = int(status['RssAnon'].split()[0]) / 1024, int(status['RssFile'].split()[0]) / 1024
    split = f'(own {own:.0f}, files {files:.0f})'
    return int(status['VmRSS'].split()[0]) / 1024, int(status['VmHWM'].split()[0]) / 1024


def forget_peak():
    """Linux only: start the 'highest so far' again. On Windows the peak is for the whole run."""
    if os.name != 'nt':
        try:
            open('/proc/self/clear_refs', 'w').write('5')
        except OSError:
            pass


rows, split, own, files = [], "", None, None


def step(name, started):
    gc.collect()
    now, peak = memory()
    rows.append({'step': name, 'in_use_mb': round(now), 'highest_mb': round(peak), 'seconds': round(time.time() - started, 1), 'own_mb': own and round(own), 'files_mb': files and round(files)})
    print(f'{name:58s} in use {now:7.0f} MB   highest {peak:7.0f} MB   {time.time() - started:6.1f} s  {split}', flush=True)
    forget_peak()


folder = Path(sys.argv[1]).resolve(); options = json.loads(sys.argv[2]) if len(sys.argv) > 2 else {}
sys.path.insert(0, str(folder))
t = time.time(); step('Python started', t)
t = time.time(); import numpy as np, soundfile as sf; import infer; step('packages loaded', t)
t = time.time(); scorer = infer.Scorer(**options); step('model loaded', t)
cases = json.load(open(folder / 'expected.json', encoding='utf8'))
t = time.time(); scorer.sounds_of('bear'); step('dictionary read', t)
out = {}
for case in cases:
    wav, rate = sf.read(folder / 'test' / case['file'], dtype='float32')
    t = time.time(); got = scorer.score_sounds(wav, [(w['word'], [s['sound'] for s in w['sounds']]) for w in case['words']])
    step(f'scored {len(wav) / rate:.1f} s of speech ({case["file"]})', t)
    out[case['file']] = [s['chance_wrong'] for w in got for s in w['sounds']]
# Longer recordings: the three test recordings one after another, again and again
parts = [(sf.read(folder / 'test' / c['file'], dtype='float32')[0], [(w['word'], [s['sound'] for s in w['sounds']]) for w in c['words']]) for c in cases]
for seconds in (10, 30):
    wavs, words, k = [], [], 0
    while sum(map(len, wavs)) + len(parts[k % 3][0]) <= seconds * 16000:
        wavs.append(parts[k % 3][0]); words += parts[k % 3][1]; k += 1
    wav = np.concatenate(wavs)
    t = time.time(); got = scorer.score_sounds(wav, words); step(f'scored {len(wav) / 16000:.1f} s of speech (recordings joined)', t)
    out[f'joined_{seconds}'] = [s['chance_wrong'] for w in got for s in w['sounds']]
t = time.time(); time.sleep(1); step('afterwards, waiting for the next recording', t)
if hasattr(scorer, 'rest'):
    t = time.time(); scorer.rest(now=True); step("after the rest (recogniser's numbers let go)", t)
    case = cases[0]; wav, rate = sf.read(folder / 'test' / case['file'], dtype='float32')
    t = time.time(); got = scorer.score_sounds(wav, [(w['word'], [s['sound'] for s in w['sounds']]) for w in case['words']]); step('first recording after the rest', t)
    assert [s['chance_wrong'] for w in got for s in w['sounds']] == out[case['file']]
if len(sys.argv) > 3:
    json.dump({'steps': rows, 'chances': out}, open(sys.argv[3], 'w'), indent=1)
