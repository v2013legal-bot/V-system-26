from __future__ import annotations

import time

from core import native_bridge


def show_boot(screen, pygame, duration: float = 1.5) -> None:
    font = pygame.font.Font(None, 27)
    small = pygame.font.Font(None, 20)
    info = native_bridge.cpu_info()
    lines = ["V_SYSTEM_26 / x86_64", "POST · Inicialização do runtime híbrido",
             f"CPU: {info['brand'] or info['vendor']}",
             f"Threads lógicas: {info['logical_threads']}",
             f"Bridge ctypes: {'carregada' if info['native'] else 'fallback Python'}"]
    start = time.monotonic()
    while time.monotonic() - start < duration:
        screen.fill((7, 12, 28))
        screen.blit(font.render(lines[0], True, (84, 193, 255)), (42, 42))
        screen.blit(small.render(lines[1], True, (221, 231, 246)), (44, 91))
        for i, line in enumerate(lines[2:]):
            screen.blit(small.render(line, True, (144, 161, 188)), (44, 142 + i * 28))
        width = int((time.monotonic() - start) / duration * (screen.get_width() - 88))
        pygame.draw.rect(screen, (26, 38, 61), (44, screen.get_height() - 42, screen.get_width() - 88, 6))
        pygame.draw.rect(screen, (48, 207, 218), (44, screen.get_height() - 42, width, 6))
        pygame.display.flip()
        pygame.event.pump()
