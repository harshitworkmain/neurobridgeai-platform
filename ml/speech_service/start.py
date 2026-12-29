"""Sets the speech service up the first time, and starts it.

    python ml/speech_service/start.py           set up if needed, then listen on 127.0.0.1:8000
    python ml/speech_service/start.py --setup   only set up

The packages, ffmpeg and the recogniser (about 2 GB together) go in a folder of their own, "local-only/Neurobridge speech",
which git ignores, so they never enter the repository. SPEECH_HOME chooses another folder. To undo everything, delete that folder."""
import os
import subprocess
import sys
import venv
from pathlib import Path

HERE = Path(__file__).resolve().parent
HOME = Path(os.environ.get('SPEECH_HOME') or HERE.parents[1] / 'local-only' / 'Neurobridge speech')
BIN = HOME / 'python' / ('Scripts' if os.name == 'nt' else 'bin')
PYTHON, FFMPEG = BIN / ('python.exe' if os.name == 'nt' else 'python'), BIN / ('ffmpeg.exe' if os.name == 'nt' else 'ffmpeg')
DONE = HOME / 'installed.txt'
RECOGNISER = HOME / 'recogniser'


def set_up(env):
    wanted = (HERE / 'requirements.txt').read_text(encoding='utf8')
    ready = DONE.exists() and DONE.read_text(encoding='utf8') == wanted
    if ready and (RECOGNISER / 'recogniser.safetensors').exists():
        return
    print(f'Setting up in {HOME}. This happens once and downloads about 1.5 GB.', flush=True)
    if not ready:
        install(env)
        DONE.write_text(wanted, encoding='utf8')
    if not (RECOGNISER / 'recogniser.safetensors').exists():
        subprocess.run([PYTHON, HERE / 'prepare.py'], check=True, env=env)
        # The download has done its work, and is twice as large as the file made from it
        subprocess.run([PYTHON, HERE / 'prepare.py', '--forget-download'], check=True, env=env)
    print('Set up.', flush=True)


def install(env):
    if not PYTHON.exists():
        venv.create(HOME / 'python', with_pip=True)
    # On Linux the usual torch brings gigabytes for graphics cards, and this service uses none
    extra = [] if os.name == 'nt' or sys.platform == 'darwin' else ['--extra-index-url', 'https://download.pytorch.org/whl/cpu']
    subprocess.run([PYTHON, '-m', 'pip', 'install', '--disable-pip-version-check', '-r', HERE / 'requirements.txt', 'imageio-ffmpeg', *extra], check=True, env=env)
    # server.py calls the program by its plain name
    copy = 'import imageio_ffmpeg, shutil, sys; shutil.copy(imageio_ffmpeg.get_ffmpeg_exe(), sys.argv[1])'
    subprocess.run([PYTHON, '-c', copy, FFMPEG], check=True, env=env)


def main():
    if sys.version_info < (3, 10):
        raise SystemExit('Python 3.10 or later is needed.')
    if not (HERE / 'gru.safetensors').exists():
        raise SystemExit('gru.safetensors is missing in ml/speech_service. The README there says where it comes from.')
    HOME.mkdir(parents=True, exist_ok=True)
    env = {**os.environ, 'PATH': f'{BIN}{os.pathsep}{os.environ.get("PATH", "")}', 'HF_HOME': str(RECOGNISER), 'SPEECH_RECOGNISER_FOLDER': str(RECOGNISER), 'HF_HUB_DISABLE_TELEMETRY': '1', 'HF_HUB_DISABLE_SYMLINKS_WARNING': '1'}
    set_up(env)
    if '--setup' in sys.argv:
        return
    env['HF_HUB_OFFLINE'] = '1'  # everything is here now, so a start needs no internet and asks nobody
    try:
        sys.exit(subprocess.run([PYTHON, HERE / 'server.py'], env=env).returncode)
    except KeyboardInterrupt:
        pass


if __name__ == '__main__':
    main()
