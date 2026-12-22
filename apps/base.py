from __future__ import annotations

from dataclasses import dataclass
from typing import Any


@dataclass
class WindowState:
    x: int = 70
    y: int = 55
    w: int = 620
    h: int = 430
    minimized: bool = False
    maximized: bool = False
    focused: bool = False


class BaseWindowApp:
    title = "V26 App"

    def __init__(self, wm, window: WindowState, args: Any = None) -> None:
        self.wm, self.window, self.args = wm, window, args
        self.closed = False
        self.status = ""
        self.on_open()

    def on_open(self) -> None:
        return None

    def on_update(self, dt: float) -> None:
        return None

    def on_draw(self, surface) -> None:
        return None

    def on_event(self, event) -> None:
        return None

    def on_close(self) -> None:
        self.closed = True

    def text(self, surface, value: str, x: int, y: int, color=(230, 235, 245), size=18) -> None:
        self.wm.draw_text(surface, value, x, y, color, size)

    def button(self, surface, label: str, rect, action, color=(57, 69, 91)) -> None:
        import pygame
        pygame.draw.rect(surface, color, rect, border_radius=4)
        self.text(surface, label, rect[0] + 9, rect[1] + 7, size=17)
        if pygame.mouse.get_pressed()[0] and pygame.Rect(rect).collidepoint(self.wm.mouse_pos):
            action()
