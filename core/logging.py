from __future__ import annotations

import logging
from pathlib import Path


def get_logger(name: str = "v_system_26") -> logging.Logger:
    logger = logging.getLogger(name)
    if logger.handlers:
        return logger
    logger.setLevel(logging.INFO)
    try:
        from .vfs import VFS
        log_path = VFS().system / "logs" / "syslog.log"
        log_path.parent.mkdir(parents=True, exist_ok=True)
        handler: logging.Handler = logging.FileHandler(log_path, encoding="utf-8")
    except Exception:
        fallback = Path.home() / "V_SYSTEM_26" / "Sistema" / "logs" / "syslog.log"
        fallback.parent.mkdir(parents=True, exist_ok=True)
        handler = logging.FileHandler(fallback, encoding="utf-8")
    handler.setFormatter(logging.Formatter("%(asctime)s %(levelname)s %(name)s: %(message)s"))
    logger.addHandler(handler)
    return logger
