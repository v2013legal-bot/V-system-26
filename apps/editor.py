from __future__ import annotations

from pathlib import Path

import pygame

from apps.base import BaseWindowApp


class EditorApp(BaseWindowApp):
    title = "Text & Code"

    def on_open(self):
        self.path = None
        self.text_value = ""
        self.cursor = [0, 0]
        self.scroll = 0
        self.opening = False
        self.open_buffer = ""
        self.undo_stack = []
        self.redo_stack = []
        if self.args:
            candidate = self.wm.vfs.resolve(str(self.args), must_exist=True)
            if candidate.is_file():
                self.path = candidate
                try:
                    self.text_value = candidate.read_text(encoding="utf-8")
                except (OSError, UnicodeError) as exc:
                    self.text_value = f"Falha ao abrir: {exc}"
        self.rows = self.text_value.split("\n")

    def save(self):
        if self.path is None:
            self.path = self.wm.vfs.root / "Documentos" / "novo.txt"
        self.wm.vfs.write_text(self.wm.vfs.virtual(self.path), "\n".join(self.rows))
        self.status = f"Salvo: {self.wm.vfs.virtual(self.path)}"

    def remember(self):
        self.undo_stack.append((self.rows.copy(), self.cursor.copy()))
        if len(self.undo_stack) > 100:
            self.undo_stack.pop(0)
        self.redo_stack.clear()

    def load_path(self, name):
        candidate = self.wm.vfs.resolve(name, must_exist=True)
        if not candidate.is_file():
            raise ValueError("O caminho não é um arquivo")
        self.path = candidate
        self.text_value = self.wm.vfs.read_text(self.wm.vfs.virtual(candidate))
        self.rows = self.text_value.split("\n")
        self.cursor = [0, 0]
        self.scroll = 0
        self.status = f"Aberto: {self.wm.vfs.virtual(candidate)}"

    def on_event(self, event):
        if event.type != pygame.KEYDOWN:
            return
        if self.opening:
            if event.key == pygame.K_RETURN:
                try:
                    self.load_path(self.open_buffer.strip())
                    self.opening = False
                    self.open_buffer = ""
                except Exception as exc:
                    self.status = str(exc)
            elif event.key == pygame.K_ESCAPE:
                self.opening = False
                self.open_buffer = ""
            elif event.key == pygame.K_BACKSPACE:
                self.open_buffer = self.open_buffer[:-1]
            elif event.unicode and event.unicode.isprintable():
                self.open_buffer += event.unicode
            return
        row, col = self.cursor
        if event.key == pygame.K_s and event.mod & pygame.KMOD_CTRL:
            self.save()
        elif event.key == pygame.K_o and event.mod & pygame.KMOD_CTRL:
            self.opening = True
            self.open_buffer = ""
        elif event.key == pygame.K_n and event.mod & pygame.KMOD_CTRL:
            self.remember()
            self.path, self.rows, self.cursor = None, [""], [0, 0]
        elif event.key == pygame.K_z and event.mod & pygame.KMOD_CTRL and self.undo_stack:
            self.redo_stack.append((self.rows.copy(), self.cursor.copy()))
            self.rows, self.cursor = self.undo_stack.pop()
        elif event.key == pygame.K_y and event.mod & pygame.KMOD_CTRL and self.redo_stack:
            self.undo_stack.append((self.rows.copy(), self.cursor.copy()))
            self.rows, self.cursor = self.redo_stack.pop()
        elif event.key == pygame.K_RETURN:
            self.remember()
            before, after = self.rows[row][:col], self.rows[row][col:]
            self.rows[row:row + 1] = [before, after]
            self.cursor = [row + 1, 0]
        elif event.key == pygame.K_BACKSPACE:
            if col:
                self.remember()
                self.rows[row] = self.rows[row][:col - 1] + self.rows[row][col:]
                self.cursor[1] -= 1
            elif row:
                self.remember()
                prev = len(self.rows[row - 1])
                self.rows[row - 1] += self.rows.pop(row)
                self.cursor = [row - 1, prev]
        elif event.key == pygame.K_LEFT:
            self.cursor = [row, max(0, col - 1)]
        elif event.key == pygame.K_RIGHT:
            self.cursor = [row, min(len(self.rows[row]), col + 1)]
        elif event.key == pygame.K_UP:
            self.cursor = [max(0, row - 1), col]
        elif event.key == pygame.K_DOWN:
            self.cursor = [min(len(self.rows) - 1, row + 1), col]
        elif event.unicode and event.unicode.isprintable():
            self.remember()
            self.rows[row] = self.rows[row][:col] + event.unicode + self.rows[row][col:]
            self.cursor[1] += 1
        self.cursor[0] = min(self.cursor[0], len(self.rows) - 1)
        self.cursor[1] = min(self.cursor[1], len(self.rows[self.cursor[0]]))

    def on_draw(self, surface):
        surface.fill((18, 21, 29))
        title = "Abrir V:/ " + self.open_buffer if self.opening else (
            self.wm.vfs.virtual(self.path) if self.path else "novo.txt · Ctrl+S salvar")
        self.text(surface, title, 10, 8, (128, 196, 255), 16)
        visible = max(1, (surface.get_height() - 45) // 20)
        self.scroll = min(self.scroll, max(0, len(self.rows) - visible))
        for idx, line in enumerate(self.rows[self.scroll:self.scroll + visible]):
            y = 34 + idx * 20
            self.text(surface, f"{idx + self.scroll + 1:03}", 8, y, (96, 113, 137), 15)
            self.text(surface, line[:110], 50, y, (224, 230, 239), 16)
        if self.status:
            self.text(surface, self.status, 8, surface.get_height() - 20, (119, 235, 172), 14)
