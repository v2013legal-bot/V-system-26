from __future__ import annotations

import argparse


def main() -> int:
    parser = argparse.ArgumentParser(description="V_SYSTEM_26 host runtime")
    parser.add_argument("--root", help="Pasta para montar como V:/")
    args = parser.parse_args()
    if args.root:
        import os
        os.environ["VSYS_ROOT"] = args.root
    try:
        from ui.wm import run_desktop
        run_desktop()
        return 0
    except ImportError as exc:
        parser.error(f"Dependência ausente: {exc}. Instale com pip install -r requirements.txt")
    except Exception as exc:
        print(f"V_SYSTEM_26 não pôde iniciar: {exc}")
        return 1
    return 2


if __name__ == "__main__":
    raise SystemExit(main())
