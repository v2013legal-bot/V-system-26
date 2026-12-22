from __future__ import annotations

import math
import time
import traceback
from dataclasses import dataclass
from pathlib import Path

import pygame

from apps.archiver import ArchiverApp
from apps.audio_app import AudioApp
from apps.car_game import CarGameApp
from apps.editor import EditorApp
from apps.image_viewer import ImageViewerApp
from apps.settings import SettingsApp
from apps.task_manager import TaskManagerApp
from apps.tts_master import TTSMasterApp
from apps.v_shell import VShellApp
from core.audio_engine import AUDIO
from core.auth import AuthManager
from core.kernel import KERNEL
from core.logging import get_logger
from core.native_bridge import apply_scanlines
from core.vfs import VFS
from ui.theme import ThemeManager

LOG = get_logger("v_system_26.ui")
TASKBAR_H = 40


@dataclass
class ManagedWindow:
    app_id: str
    app: object
    state: object
    title: str
    error: str = ""


class WindowManager:
    def __init__(self, screen, pygame_module=pygame) -> None:
        self.pg, self.screen = pygame_module, screen
        self.vfs = VFS()
        self.auth = AuthManager(self.vfs)
        self.vfs.authorizer = self.auth
        self.kernel = KERNEL
        self.themes, self.audio = ThemeManager(self.vfs), AUDIO
        self.audio.set_volume(self.themes.volume)
        self.windows: list[ManagedWindow] = []
        self.focused: ManagedWindow | None = None
        self.running = True
        self.login = True
        self.username, self.password, self.login_field = "admin", "", "password"
        self.login_error = ""
        self.start_open = False
        self.start_filter = ""
        self.context = False
        self.virtual_keyboard = False
        self.mouse_pos = (0, 0)
        self.dragging: ManagedWindow | None = None
        self.drag_offset = (0, 0)
        self.resizing: ManagedWindow | None = None
        self.resize_origin = (0, 0, 0, 0, 0, 0)
        self.resize_edges = (False, False, False, False)
        self.desktop_icons = [
            ("V_Archiver", "archiver"), ("V_Shell", "shell"), ("Text & Code", "editor"),
            ("TTS Master", "tts"), ("V_Race", "race"), ("Audio Player", "audio"),
            ("Image Viewer", "images"), ("Task Manager", "tasks"), ("Settings", "settings"),
        ]
        self.icon_positions = {app_id: (22 + (i % 2) * 124, 30 + (i // 2) * 84)
                               for i, (_, app_id) in enumerate(self.desktop_icons)}
        self.icon_drag: str | None = None
        self.icon_offset = (0, 0)
        self.last_click = (0.0, "")
        self.crash_card: str | None = None
        self.crashed_window: ManagedWindow | None = None
        self.clipboard: tuple[str, bool] | None = None
        self.apps = {
            "archiver": (ArchiverApp, "V_Archiver"),
            "shell": (VShellApp, "V_Shell"),
            "editor": (EditorApp, "Text & Code"),
            "tts": (TTSMasterApp, "TTS Master"),
            "race": (CarGameApp, "V_Race"),
            "audio": (AudioApp, "Audio Player"),
            "images": (ImageViewerApp, "Image Viewer"),
            "tasks": (TaskManagerApp, "Task Manager"),
            "settings": (SettingsApp, "Settings"),
        }

    def draw_text(self, surface, value, x, y, color=(235, 239, 247), size=17, bold=False):
        font = self.pg.font.Font(None, size)
        font.set_bold(bold)
        surface.blit(font.render(str(value), True, color), (int(x), int(y)))

    def open_app(self, app_id: str, args=None):
        if app_id not in self.apps:
            return None
        cls, title = self.apps[app_id]
        from apps.base import WindowState
        width, height = self.screen.get_size()
        state = WindowState(min(90 + len(self.windows) * 24, width - 360),
                            min(55 + len(self.windows) * 18, height - 280),
                            min(640, width - 60), min(440, height - TASKBAR_H - 50))
        try:
            app = cls(self, state, args)
            managed = ManagedWindow(app_id, app, state, title)
            self.windows.append(managed)
            self.focused = managed
            self.start_open = False
            return managed
        except Exception as exc:
            LOG.error("Falha ao iniciar %s:\n%s", title, traceback.format_exc())
            self.crash_card = f"{title}: {exc}"
            return None

    def open_file(self, path: str):
        target = self.vfs.resolve(path, must_exist=True)
        suffix = target.suffix.lower()
        if suffix in (".txt", ".py", ".c", ".cpp", ".asm", ".json", ".md", ".log"):
            self.open_app("editor", self.vfs.virtual(target))
        elif suffix in (".png", ".jpg", ".jpeg", ".bmp", ".webp"):
            self.open_app("images", self.vfs.virtual(target))
        elif suffix in (".wav", ".mp3", ".ogg"):
            self.open_app("audio", self.vfs.virtual(target))
        elif suffix == ".exe":
            try:
                report = self.kernel.exe.inspect(target)
                self.open_app("shell")
                if self.focused:
                    self.focused.app.write(f"PE header report: {report}")
                    process = self.kernel.run_exe(self.vfs.virtual(target))
                    self.focused.app.write(f"Iniciado PID {process.pid}")
            except Exception as exc:
                self.crash_card = f"V_EXE_LOADER: {exc}"
        else:
            self.crash_card = f"Sem aplicativo associado: {suffix or 'arquivo'}"

    def reboot(self):
        for win in self.windows:
            try:
                win.app.on_close()
            except Exception:
                LOG.exception("Erro ao fechar app durante reboot")
        self.windows.clear()
        self.focused = None
        self.login = True
        self.password = ""
        self.login_error = ""

    def _login(self, event):
        if event.type == self.pg.KEYDOWN:
            if event.key == self.pg.K_F2:
                self.virtual_keyboard = not self.virtual_keyboard
            elif event.key == self.pg.K_TAB:
                self.login_field = "username" if self.login_field == "password" else "password"
            elif event.key == self.pg.K_RETURN:
                try:
                    self.auth.login(self.username, self.password)
                    self.login = False
                    self.password = ""
                except Exception as exc:
                    self.login_error = str(exc)
            elif event.key == self.pg.K_BACKSPACE:
                if self.login_field == "username":
                    self.username = self.username[:-1]
                else:
                    self.password = self.password[:-1]
            elif event.unicode and event.unicode.isprintable():
                if self.login_field == "username":
                    self.username = (self.username + event.unicode)[:48]
                else:
                    self.password = (self.password + event.unicode)[:128]
        elif event.type == self.pg.MOUSEBUTTONDOWN and event.button == 1:
            w, h = self.screen.get_size()
            if self.virtual_keyboard and h - 170 <= event.pos[1] < h - 45:
                chars = "QWERTYUIOPASDFGHJKLZXCVBNM"
                ix = max(0, (event.pos[0] - 8) // 27)
                if ix < len(chars):
                    self._send_virtual_char(chars[ix].lower())
                return
            if pygame.Rect(w - 94, h - 39, 82, 28).collidepoint(event.pos):
                self.virtual_keyboard = not self.virtual_keyboard
                return
            if pygame.Rect(w // 2 - 140, h // 2 + 70, 280, 42).collidepoint(event.pos):
                try:
                    self.auth.login(self.username, self.password)
                    self.login = False
                    self.password = ""
                except Exception as exc:
                    self.login_error = str(exc)

    def _draw_login(self):
        w, h = self.screen.get_size()
        self.screen.fill((8, 14, 31))
        for i in range(14):
            pygame.draw.circle(self.screen, (14 + i, 23 + i, 48 + 2 * i),
                               (w // 2, h // 2), 40 + i * 42, 1)
        self.draw_text(self.screen, "V_SYSTEM_26", w // 2 - 120, h // 2 - 154, (89, 199, 255), 40, True)
        self.draw_text(self.screen, "Sessão local", w // 2 - 53, h // 2 - 105, (173, 188, 214), 18)
        user_rect = pygame.Rect(w // 2 - 140, h // 2 - 45, 280, 40)
        pass_rect = pygame.Rect(w // 2 - 140, h // 2 + 5, 280, 40)
        for rect, value, active, label in ((user_rect, self.username, self.login_field == "username", "usuário"),
                                          (pass_rect, "•" * len(self.password), self.login_field == "password", "senha")):
            pygame.draw.rect(self.screen, (29, 40, 61), rect, border_radius=5)
            pygame.draw.rect(self.screen, (74, 183, 235) if active else (49, 63, 88), rect, 1, border_radius=5)
            self.draw_text(self.screen, value or label, rect.x + 12, rect.y + 11, (233, 239, 249), 19)
        go = pygame.Rect(w // 2 - 140, h // 2 + 63, 280, 42)
        pygame.draw.rect(self.screen, (20, 116, 180), go, border_radius=5)
        self.draw_text(self.screen, "ENTRAR", go.centerx - 31, go.y + 12, (255, 255, 255), 18, True)
        self.draw_text(self.screen, self.login_error, w // 2 - 140, h // 2 + 119, (255, 130, 135), 16)
        self.draw_text(self.screen, "F2 ou clique no teclado", w // 2 - 75, h - 34, (105, 125, 153), 14)
        pygame.draw.rect(self.screen, (40, 55, 77), (w - 94, h - 39, 82, 28), border_radius=4)
        self.draw_text(self.screen, "⌨ teclado", w - 88, h - 32, (214, 224, 239), 13)
        if self.virtual_keyboard:
            self._draw_keyboard(self.themes.current)

    def _window_rect(self, win):
        s = win.state
        if s.maximized:
            return pygame.Rect(4, 4, self.screen.get_width() - 8, self.screen.get_height() - TASKBAR_H - 8)
        return pygame.Rect(s.x, s.y, s.w, s.h)

    def _close_window(self, win):
        try:
            win.app.on_close()
        except Exception:
            LOG.exception("Erro ao fechar janela %s", win.title)
        if win in self.windows:
            self.windows.remove(win)
        self.focused = self.windows[-1] if self.windows else None

    def _raise(self, win):
        if win in self.windows:
            self.windows.remove(win)
        self.windows.append(win)
        win.state.minimized = False
        self.focused = win

    def _app_event(self, win, event, rect):
        data = dict(event.dict)
        if hasattr(event, "pos"):
            data["pos"] = (event.pos[0] - rect.x, event.pos[1] - rect.y - 32)
        try:
            win.app.on_event(self.pg.event.Event(event.type, data))
        except Exception as exc:
            win.error = str(exc)
            LOG.error("App %s falhou:\n%s", win.title, traceback.format_exc())
            self.crash_card = f"{win.title}: {exc}"
            self.crashed_window = win

    def _desktop_event(self, event):
        if event.type == self.pg.KEYDOWN:
            if event.key == self.pg.K_F11:
                self.pg.display.toggle_fullscreen()
            elif event.key == self.pg.K_ESCAPE:
                self.start_open = False
                self.context = False
            elif event.key == self.pg.K_TAB and event.mod & self.pg.KMOD_ALT:
                visible = [w for w in self.windows if not w.state.minimized]
                if visible:
                    i = visible.index(self.focused) if self.focused in visible else -1
                    self._raise(visible[(i + 1) % len(visible)])
            elif event.key == self.pg.K_k and event.mod & self.pg.KMOD_CTRL:
                self.virtual_keyboard = not self.virtual_keyboard
            elif event.key == self.pg.K_l and event.mod & self.pg.KMOD_CTRL:
                self.login = True
                self.password = ""
                self.auth.logout()
            elif event.key == self.pg.K_RETURN and self.start_open and self.start_filter:
                self._start_search()
            elif self.start_open and event.key == self.pg.K_BACKSPACE:
                self.start_filter = self.start_filter[:-1]
            elif self.start_open and event.unicode and event.unicode.isprintable():
                self.start_filter += event.unicode
            elif event.key == self.pg.K_ESCAPE:
                self.start_open = False
            elif event.key == self.pg.K_RIGHT and event.mod & self.pg.KMOD_CTRL:
                self._focus_next(1)
            elif event.key == self.pg.K_LEFT and event.mod & self.pg.KMOD_CTRL:
                self._focus_next(-1)
            elif self.focused:
                self._app_event(self.focused, event, self._window_rect(self.focused))
        elif event.type == self.pg.MOUSEBUTTONDOWN:
            keyboard_top = self.screen.get_height() - TASKBAR_H - 80
            if self.virtual_keyboard and keyboard_top <= event.pos[1] < self.screen.get_height() - TASKBAR_H:
                chars = "QWERTYUIOPASDFGHJKLZXCVBNM"
                ix = max(0, (event.pos[0] - 8) // 27)
                if ix < len(chars):
                    self._send_virtual_char(chars[ix].lower())
                return
            if event.button == 3:
                self.context = True
                self.context_pos = event.pos
                self.start_open = False
                return
            if event.button != 1:
                return
            if self.context:
                self._context_click(event.pos)
                return
            self.context = False
            if event.pos[1] >= self.screen.get_height() - TASKBAR_H:
                self._taskbar_click(event.pos)
                return
            if self.start_open:
                self._start_click(event.pos)
                return
            for win in reversed(self.windows):
                if win.state.minimized:
                    continue
                rect = self._window_rect(win)
                if rect.collidepoint(event.pos):
                    self._raise(win)
                    left_edge, right_edge = event.pos[0] < rect.x + 8, event.pos[0] >= rect.right - 8
                    top_edge, bottom_edge = event.pos[1] < rect.y + 8, event.pos[1] >= rect.bottom - 8
                    if (left_edge or right_edge or top_edge or bottom_edge) and not win.state.maximized:
                        self.resizing = win
                        self.resize_origin = (event.pos[0], event.pos[1], win.state.x, win.state.y, win.state.w, win.state.h)
                        self.resize_edges = (left_edge, right_edge, top_edge, bottom_edge)
                    elif event.pos[1] < rect.y + 32:
                        buttons = [(rect.right - 25, "close"), (rect.right - 49, "max"), (rect.right - 73, "min")]
                        action = next((a for x, a in buttons if x <= event.pos[0] < x + 22), None)
                        if action == "close":
                            self._close_window(win)
                        elif action == "max":
                            win.state.maximized = not win.state.maximized
                        elif action == "min":
                            win.state.minimized = True
                        else:
                            self.dragging = win
                            self.drag_offset = (event.pos[0] - rect.x, event.pos[1] - rect.y)
                    self._app_event(win, event, rect)
                    return
            for label, app_id in self.desktop_icons:
                x, y = self.icon_positions[app_id]
                icon_rect = pygame.Rect(x, y, 90, 65)
                if icon_rect.collidepoint(event.pos):
                    now = time.monotonic()
                    if now - self.last_click[0] < 0.42 and self.last_click[1] == app_id:
                        self.open_app(app_id)
                    else:
                        self.icon_drag = app_id
                        self.icon_offset = (event.pos[0] - x, event.pos[1] - y)
                    self.last_click = (now, app_id)
                    return
            if self.context:
                self.context = False
        elif event.type == self.pg.MOUSEBUTTONUP and event.button == 1:
            self.dragging = None
            self.resizing = None
            if self.icon_drag:
                x, y = event.pos[0] - self.icon_offset[0], event.pos[1] - self.icon_offset[1]
                self.icon_positions[self.icon_drag] = (max(0, x), max(0, y))
                self.icon_drag = None
        elif event.type == self.pg.MOUSEMOTION:
            self.mouse_pos = event.pos
            if self.dragging:
                self.dragging.state.x = max(0, min(event.pos[0] - self.drag_offset[0],
                                                   self.screen.get_width() - self.dragging.state.w))
                self.dragging.state.y = max(0, min(event.pos[1] - self.drag_offset[1],
                                                   self.screen.get_height() - TASKBAR_H - 30))
            if self.resizing:
                sx, sy, ox, oy, sw, sh = self.resize_origin
                left, right, top, bottom = self.resize_edges
                dx, dy = event.pos[0] - sx, event.pos[1] - sy
                if left:
                    self.resizing.state.x = ox + min(dx, sw - 280)
                    self.resizing.state.w = max(280, sw - dx)
                if right:
                    self.resizing.state.w = max(280, sw + dx)
                if top:
                    self.resizing.state.y = oy + min(dy, sh - 180)
                    self.resizing.state.h = max(180, sh - dy)
                if bottom:
                    self.resizing.state.h = max(180, sh + dy)
            if self.icon_drag:
                self.icon_positions[self.icon_drag] = (max(0, event.pos[0] - self.icon_offset[0]),
                                                       max(0, event.pos[1] - self.icon_offset[1]))
        elif event.type == self.pg.MOUSEWHEEL and self.focused:
            self._app_event(self.focused, event, self._window_rect(self.focused))

    def _focus_next(self, direction):
        visible = [w for w in self.windows if not w.state.minimized]
        if visible:
            index = visible.index(self.focused) if self.focused in visible else 0
            self._raise(visible[(index + direction) % len(visible)])

    def _send_virtual_char(self, char):
        if self.login:
            if self.login_field == "username":
                self.username += char
            else:
                self.password += char
        elif self.focused:
            event = self.pg.event.Event(self.pg.KEYDOWN, {"key": self.pg.key.key_code(char),
                                                          "unicode": char, "mod": 0})
            self._app_event(self.focused, event, self._window_rect(self.focused))

    def _taskbar_click(self, pos):
        y = self.screen.get_height() - TASKBAR_H
        if pos[0] < 88:
            self.start_open = not self.start_open
            self.start_filter = ""
        elif pos[0] > self.screen.get_width() - 54:
            self.start_open = True
            self.context_pos = (self.screen.get_width() - 210, y - 146)
            self.power_menu = True
        elif pos[0] > self.screen.get_width() - 108:
            self.audio.set_muted(not self.audio.muted)
        else:
            width, left = 142, 96
            index = (pos[0] - left) // width
            available = [w for w in self.windows]
            if 0 <= index < len(available):
                win = available[index]
                if win is self.focused and not win.state.minimized:
                    win.state.minimized = True
                else:
                    self._raise(win)

    def _start_search(self):
        query = self.start_filter.strip().lower()
        exact = next((key for key, (_, title) in self.apps.items()
                      if query and (query in title.lower() or query in key.lower())), None)
        if exact:
            self.open_app(exact)
        else:
            choices = [("V_Archiver", "archiver"), ("V_Shell", "shell"), ("Text & Code", "editor"),
                       ("TTS Master", "tts"), ("V_Race", "race"), ("Audio Player", "audio"),
                       ("Image Viewer", "images"), ("Task Manager", "tasks"), ("Settings", "settings")]
            for title, app_id in choices:
                if query in title.lower():
                    self.open_app(app_id)
                    break

    def _start_click(self, pos):
        if getattr(self, "power_menu", False):
            menu_y = self.screen.get_height() - TASKBAR_H - 96
            if pos[1] > menu_y + 43:
                self.reboot()
            else:
                self.login = True
                self.password = ""
                self.auth.logout()
            self.power_menu = False
            return
        menu = pygame.Rect(8, self.screen.get_height() - TASKBAR_H - 370, 286, 362)
        if not menu.collidepoint(pos):
            self.start_open = False
            return
        row = (pos[1] - menu.y - 54) // 32
        actions = ["archiver", "shell", "editor", "tts", "race", "audio", "images", "tasks", "settings"]
        if 0 <= row < len(actions):
            self.open_app(actions[row])
        elif pos[1] < menu.y + 52:
            self.start_filter += " "

    def update(self, dt):
        for win in tuple(self.windows):
            if win.state.minimized:
                continue
            try:
                win.app.on_update(dt)
            except Exception as exc:
                win.error = str(exc)
                self.crash_card = f"{win.title}: {exc}"
                self.crashed_window = win
                LOG.error("Update falhou em %s:\n%s", win.title, traceback.format_exc())

    def draw(self):
        theme = self.themes.current
        self.screen.fill(theme.desktop)
        self._draw_wallpaper()
        for label, app_id in self.desktop_icons:
            x, y = self.icon_positions[app_id]
            pygame.draw.rect(self.screen, (27, 40, 63), (x + 17, y, 42, 38), border_radius=8)
            self.draw_text(self.screen, label[:1], x + 32, y + 8, theme.accent, 24, True)
            self.draw_text(self.screen, label, x, y + 43, (245, 247, 252), 14, True)
        for win in self.windows:
            if not win.state.minimized:
                self._draw_window(win, theme)
        self._draw_taskbar(theme)
        if self.start_open:
            self._draw_start(theme)
        if self.virtual_keyboard:
            self._draw_keyboard(theme)
        if self.crash_card:
            self._draw_crash(theme)
        if self.context:
            self._draw_context()
        if theme.scanlines:
            apply_scanlines(self.screen)

    def _draw_wallpaper(self):
        if not self.themes.wallpaper:
            return
        try:
            image = pygame.image.load(str(self.vfs.resolve(self.themes.wallpaper, must_exist=True)))
            image = pygame.transform.smoothscale(image, self.screen.get_size())
            image.set_alpha(90)
            self.screen.blit(image, (0, 0))
        except Exception:
            self.themes.wallpaper = ""
            self.themes.save()

    def _draw_window(self, win, theme):
        rect = self._window_rect(win)
        focused = win is self.focused
        pygame.draw.rect(self.screen, theme.window, rect, border_radius=7)
        pygame.draw.rect(self.screen, (13, 18, 29), rect, 1, border_radius=7)
        title_rect = pygame.Rect(rect.x, rect.y, rect.w, 32)
        pygame.draw.rect(self.screen, theme.title if focused else (62, 68, 82), title_rect, border_top_left_radius=7, border_top_right_radius=7)
        self.draw_text(self.screen, win.title, rect.x + 10, rect.y + 8, theme.text, 16, True)
        for offset, label, color in ((25, "×", (188, 67, 77)), (49, "□", (88, 106, 133)), (73, "−", (88, 106, 133))):
            pygame.draw.rect(self.screen, color, (rect.right - offset, rect.y + 6, 18, 19), border_radius=3)
            self.draw_text(self.screen, label, rect.right - offset + 4, rect.y + 7, (255, 255, 255), 16)
        content = pygame.Rect(rect.x + 1, rect.y + 32, rect.w - 2, rect.h - 33)
        if content.w > 0 and content.h > 0:
            surface = self.screen.subsurface(content)
            try:
                win.app.on_draw(surface)
            except Exception as exc:
                win.error = str(exc)
                self.crash_card = f"{win.title}: {exc}"
                self.crashed_window = win
                LOG.error("Draw falhou em %s:\n%s", win.title, traceback.format_exc())

    def _draw_taskbar(self, theme):
        y = self.screen.get_height() - TASKBAR_H
        pygame.draw.rect(self.screen, theme.taskbar, (0, y, self.screen.get_width(), TASKBAR_H))
        pygame.draw.rect(self.screen, (255, 255, 255, 20), (0, y, self.screen.get_width(), 1))
        pygame.draw.rect(self.screen, theme.accent, (8, y + 5, 74, 30), border_radius=5)
        self.draw_text(self.screen, "V_MENU", 18, y + 13, (255, 255, 255), 15, True)
        x = 96
        for win in self.windows:
            if x > self.screen.get_width() - 230:
                break
            active = win is self.focused and not win.state.minimized
            pygame.draw.rect(self.screen, (76, 91, 117) if active else (40, 49, 66), (x, y + 5, 136, 30), border_radius=4)
            self.draw_text(self.screen, win.title[:15], x + 8, y + 13, theme.text, 13)
            x += 142
        self.draw_text(self.screen, "◖" if self.audio.muted else "♪", self.screen.get_width() - 103, y + 12, theme.text, 17)
        self.draw_text(self.screen, time.strftime("%H:%M"), self.screen.get_width() - 78, y + 13, theme.text, 14)
        pygame.draw.rect(self.screen, (166, 65, 73), (self.screen.get_width() - 32, y + 7, 24, 24), border_radius=5)
        self.draw_text(self.screen, "⏻", self.screen.get_width() - 27, y + 10, (255, 255, 255), 16)

    def _draw_start(self, theme):
        if getattr(self, "power_menu", False):
            rect = pygame.Rect(self.screen.get_width() - 220, self.screen.get_height() - TASKBAR_H - 96, 210, 86)
            pygame.draw.rect(self.screen, (20, 26, 40), rect, border_radius=7)
            self.draw_text(self.screen, "Bloquear sessão", rect.x + 14, rect.y + 15, theme.text, 16)
            self.draw_text(self.screen, "Reiniciar", rect.x + 14, rect.y + 49, theme.text, 16)
            return
        rect = pygame.Rect(8, self.screen.get_height() - TASKBAR_H - 370, 286, 362)
        pygame.draw.rect(self.screen, (20, 26, 40), rect, border_radius=8)
        self.draw_text(self.screen, "Buscar  " + self.start_filter + "_", rect.x + 14, rect.y + 14, (139, 200, 255), 17)
        items = ["V_Archiver", "V_Shell", "Text & Code", "TTS Master", "V_Race", "Audio Player",
                 "Image Viewer", "Task Manager", "Settings"]
        for i, item in enumerate(items):
            self.draw_text(self.screen, item, rect.x + 20, rect.y + 58 + i * 31, theme.text, 17)

    def _draw_keyboard(self, theme):
        y = self.screen.get_height() - TASKBAR_H - 80
        pygame.draw.rect(self.screen, (17, 22, 34), (4, y, self.screen.get_width() - 8, 74), border_radius=6)
        keys = "QWERTYUIOPASDFGHJKLZXCVBNM"
        for i, char in enumerate(keys):
            x = 8 + i * 27
            pygame.draw.rect(self.screen, (57, 67, 87), (x, y + 15, 24, 34), border_radius=3)
            self.draw_text(self.screen, char, x + 6, y + 23, theme.text, 15)
        self.draw_text(self.screen, "Ctrl+K fecha teclado", self.screen.get_width() - 150, y + 52, (153, 168, 191), 12)

    def _draw_crash(self, theme):
        rect = pygame.Rect(self.screen.get_width() // 2 - 230, self.screen.get_height() // 2 - 82, 460, 164)
        pygame.draw.rect(self.screen, (43, 13, 62), rect, border_radius=8)
        pygame.draw.rect(self.screen, (171, 89, 205), rect, 2, border_radius=8)
        self.draw_text(self.screen, "V_SYSTEM_26 · ERRO NO APLICATIVO", rect.x + 18, rect.y + 18, (239, 185, 255), 19, True)
        self.draw_text(self.screen, self.crash_card[:58], rect.x + 18, rect.y + 61, (242, 222, 248), 16)
        left = pygame.Rect(rect.x + 18, rect.y + 111, 177, 34)
        right = pygame.Rect(rect.x + 207, rect.y + 111, 235, 34)
        pygame.draw.rect(self.screen, (90, 50, 108), left, border_radius=4)
        pygame.draw.rect(self.screen, (90, 50, 108), right, border_radius=4)
        self.draw_text(self.screen, "Encerrar aplicativo", left.x + 9, left.y + 10, (255, 239, 255), 14)
        self.draw_text(self.screen, "Reiniciar o shell", right.x + 12, right.y + 10, (255, 239, 255), 14)

    def _crash_event(self, event):
        if event.type == self.pg.KEYDOWN and event.key in (self.pg.K_RETURN, self.pg.K_ESCAPE):
            self._dismiss_crash()
        elif event.type == self.pg.KEYDOWN and event.key == self.pg.K_r:
            self._restart_shell()
        elif event.type == self.pg.MOUSEBUTTONDOWN and event.button == 1:
            rect = pygame.Rect(self.screen.get_width() // 2 - 230, self.screen.get_height() // 2 - 82, 460, 164)
            if pygame.Rect(rect.x + 18, rect.y + 111, 177, 34).collidepoint(event.pos):
                self._dismiss_crash()
            elif pygame.Rect(rect.x + 207, rect.y + 111, 235, 34).collidepoint(event.pos):
                self._restart_shell()

    def _dismiss_crash(self):
        if self.crashed_window:
            self._close_window(self.crashed_window)
        self.crashed_window = None
        self.crash_card = None

    def _restart_shell(self):
        if self.crashed_window:
            self._close_window(self.crashed_window)
        self.crashed_window = None
        self.crash_card = None
        self.open_app("shell")

    def _draw_context(self):
        if not self.context:
            return
        x, y = self.context_pos
        rect = pygame.Rect(x, y, 190, 116)
        rect.clamp_ip(self.screen.get_rect())
        pygame.draw.rect(self.screen, (23, 30, 45), rect, border_radius=5)
        for i, label in enumerate(("Atualizar", "Novo arquivo", "Nova pasta", "Terminal aqui")):
            self.draw_text(self.screen, label, rect.x + 12, rect.y + 10 + i * 25, (235, 240, 248), 15)

    def _context_click(self, pos):
        x, y = self.context_pos
        rect = pygame.Rect(x, y, 190, 116)
        rect.clamp_ip(self.screen.get_rect())
        row = (pos[1] - rect.y - 4) // 25
        try:
            if rect.collidepoint(pos) and row == 1:
                path = self.vfs.root / "Documentos" / "novo.txt"
                path.write_text("", encoding="utf-8")
                self.open_app("editor", self.vfs.virtual(path))
            elif rect.collidepoint(pos) and row == 2:
                self.vfs.mkdir("V:/Documentos/Nova pasta")
            elif rect.collidepoint(pos) and row == 3:
                self.open_app("shell")
            elif rect.collidepoint(pos) and row == 0:
                self.desktop_icons.sort(key=lambda item: item[0])
        except Exception as exc:
            self.crash_card = f"Menu de contexto: {exc}"
        self.context = False

    def handle_event(self, event):
        self.mouse_pos = getattr(event, "pos", self.mouse_pos)
        if self.login:
            self._login(event)
        elif self.crash_card:
            self._crash_event(event)
        else:
            self._desktop_event(event)


def run_desktop() -> None:
    pygame.init()
    pygame.font.init()
    screen = pygame.display.set_mode((1100, 720), pygame.RESIZABLE)
    pygame.display.set_caption("V_SYSTEM_26")
    from ui.boot_screen import show_boot
    show_boot(screen, pygame)
    manager = WindowManager(screen)
    clock = pygame.time.Clock()
    while manager.running:
        dt = min(clock.tick(60) / 1000.0, 0.05)
        for event in pygame.event.get():
            if event.type == pygame.QUIT:
                manager.running = False
            elif event.type == pygame.VIDEORESIZE:
                screen = pygame.display.set_mode(event.size, pygame.RESIZABLE)
                manager.screen = screen
            else:
                manager.handle_event(event)
        manager.update(dt)
        if manager.login:
            manager._draw_login()
        else:
            manager.draw()
        pygame.display.flip()
    manager.kernel.stop()
    pygame.quit()
