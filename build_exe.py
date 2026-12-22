from __future__ import annotations

import os
import shutil
import subprocess
import sys
from pathlib import Path


ROOT = Path(__file__).resolve().parent


def main() -> int:
    if importlib_util_find("PyInstaller") is None:
        print("PyInstaller não está instalado. Execute: python -m pip install -r requirements.txt")
        return 2
    native_names = ("vsys_core.dll",) if os.name == "nt" else ("libvsys_core.so", "libvsys_core.dylib")
    binaries = []
    for name in native_names:
        candidate = ROOT / "build" / name
        if candidate.is_file():
            binaries.extend(["--add-binary", f"{candidate}{os.pathsep}."])
    command = [sys.executable, "-m", "PyInstaller", "--noconfirm", "--clean", "--onefile",
               "--windowed", "--name", "V_SYSTEM_26", "--collect-all", "pygame",
               "--collect-all", "numpy", *binaries, str(ROOT / "main.py")]
    return subprocess.run(command, cwd=ROOT, check=False).returncode


def importlib_util_find(name: str):
    import importlib.util
    return importlib.util.find_spec(name)


if __name__ == "__main__":
    raise SystemExit(main())
