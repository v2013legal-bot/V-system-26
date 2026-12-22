from __future__ import annotations

import pygame

from apps.base import BaseWindowApp


class ArchiverApp(BaseWindowApp):
    title = "V_Archiver"

    def on_open(self):
        self.path = self.wm.vfs.root
        self.items = []
        self.selected = 0
        self.refresh()

    def refresh(self):
        self.items = self.wm.vfs.listdir(self.wm.vfs.virtual(self.path))
        self.selected = min(self.selected, max(0, len(self.items) - 1))

    def enter_selected(self):
        if not self.items:
            return
        item = self.items[self.selected]
        if item["directory"]:
            self.path = self.wm.vfs.resolve(str(item["path"]), must_exist=True)
            self.refresh()
        else:
            self.wm.open_file(str(item["path"]))

    def on_event(self, event):
        if event.type == pygame.KEYDOWN:
            if event.key == pygame.K_BACKSPACE:
                if self.path != self.wm.vfs.root:
                    self.path = self.path.parent
                    self.refresh()
            elif event.key == pygame.K_UP:
                self.selected = max(0, self.selected - 1)
            elif event.key == pygame.K_DOWN:
                self.selected = min(max(0, len(self.items) - 1), self.selected + 1)
            elif event.key == pygame.K_RETURN:
                self.enter_selected()
            elif event.key == pygame.K_DELETE and self.items:
                self.wm.vfs.delete(str(self.items[self.selected]["path"]))
                self.refresh()
        elif event.type == pygame.MOUSEBUTTONDOWN and event.button == 1:
            y = event.pos[1] - 55
            if y >= 0:
                idx = y // 25
                if idx < len(self.items):
                    self.selected = idx
                    self.enter_selected()

    def on_draw(self, surface):
        surface.fill((22, 27, 38))
        self.text(surface, self.wm.vfs.virtual(self.path), 12, 10, (126, 193, 255), 16)
        for i, item in enumerate(self.items[:max(1, (surface.get_height() - 65) // 25)]):
            color = (100, 177, 255) if i == self.selected else (222, 229, 239)
            marker = "▸ " if item["directory"] else "  "
            self.text(surface, marker + str(item["name"]), 14, 42 + i * 25, color, 17)
