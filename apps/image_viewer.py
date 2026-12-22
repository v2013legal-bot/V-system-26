from __future__ import annotations

import pygame

from apps.base import BaseWindowApp


class ImageViewerApp(BaseWindowApp):
    title = "Visualizador de Imagens"

    def on_open(self):
        self.image = None
        self.zoom = 1.0
        self.angle = 0
        self.path = None
        self.load(str(self.args)) if self.args else None

    def load(self, path):
        target = self.wm.vfs.resolve(path, must_exist=True)
        self.image = pygame.image.load(str(target)).convert_alpha()
        self.path = target

    def on_event(self, event):
        if event.type == pygame.KEYDOWN:
            if event.key in (pygame.K_EQUALS, pygame.K_PLUS):
                self.zoom = min(5.0, self.zoom * 1.2)
            elif event.key == pygame.K_MINUS:
                self.zoom = max(0.1, self.zoom / 1.2)
            elif event.key == pygame.K_r:
                self.angle = (self.angle + 90) % 360
            elif event.key == pygame.K_w and self.path:
                self.wm.themes.wallpaper = self.wm.vfs.virtual(self.path)
                self.wm.themes.save()

    def on_draw(self, surface):
        surface.fill((18, 23, 34))
        if self.image:
            scaled = pygame.transform.rotozoom(self.image, self.angle, self.zoom)
            surface.blit(scaled, scaled.get_rect(center=surface.get_rect().center))
            self.text(surface, f"{self.path.name} · {self.image.get_width()}×{self.image.get_height()} · zoom {self.zoom:.1f}",
                      8, 8, (218, 226, 239), 14)
            self.text(surface, "+/- zoom · R girar · W papel de parede", 8, surface.get_height() - 22,
                      (153, 171, 197), 13)
        else:
            self.text(surface, "Abra uma imagem pelo V_Archiver", 18, 18)
