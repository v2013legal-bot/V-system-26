from __future__ import annotations

import json
from dataclasses import dataclass
from pathlib import Path

from core.vfs import VFS


@dataclass(frozen=True)
class Theme:
    name: str
    desktop: tuple[int, int, int]
    taskbar: tuple[int, int, int]
    window: tuple[int, int, int]
    title: tuple[int, int, int]
    text: tuple[int, int, int]
    accent: tuple[int, int, int]
    scanlines: bool = False


THEMES = {
    "Clássico V26": Theme("Clássico V26", (10, 50, 180), (55, 61, 76), (34, 39, 52), (35, 87, 195), (240, 243, 250), (91, 167, 255)),
    "Dark Neon": Theme("Dark Neon", (10, 14, 26), (19, 23, 38), (26, 31, 49), (31, 42, 68), (226, 238, 255), (54, 224, 220)),
    "Amber Terminal": Theme("Amber Terminal", (28, 20, 9), (49, 34, 14), (35, 27, 16), (95, 55, 12), (255, 210, 130), (255, 163, 48)),
    "Retrô 98": Theme("Retrô 98", (0, 96, 120), (192, 192, 192), (192, 192, 192), (0, 0, 128), (14, 14, 14), (0, 0, 160)),
}


class ThemeManager:
    def __init__(self, vfs: VFS | None = None) -> None:
        self.vfs = vfs or VFS()
        self.path = self.vfs.system / "configs" / "settings.json"
        self.name = "Clássico V26"
        self.scanlines = False
        self.volume = 0.7
        self.wallpaper = ""
        self.load()

    @property
    def current(self) -> Theme:
        base = THEMES.get(self.name, THEMES["Clássico V26"])
        return Theme(base.name, base.desktop, base.taskbar, base.window, base.title, base.text, base.accent, self.scanlines)

    def load(self) -> None:
        try:
            data = json.loads(self.path.read_text(encoding="utf-8"))
            self.name = data.get("theme", self.name)
            self.scanlines = bool(data.get("scanlines", False))
            self.volume = min(1.0, max(0.0, float(data.get("volume", 0.7))))
            self.wallpaper = str(data.get("wallpaper", ""))
        except (OSError, ValueError, TypeError, json.JSONDecodeError):
            return

    def save(self) -> None:
        self.vfs.write_text(self.vfs.virtual(self.path),
                            json.dumps({"theme": self.name, "scanlines": self.scanlines,
                                        "volume": self.volume, "wallpaper": self.wallpaper},
                                       ensure_ascii=False, indent=2))

    def set_theme(self, name: str) -> None:
        if name not in THEMES:
            raise ValueError("Tema desconhecido")
        self.name = name
        self.save()
