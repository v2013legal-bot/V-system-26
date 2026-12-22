from __future__ import annotations

import threading
import wave
from pathlib import Path

import numpy as np


class AudioEngine:
    def __init__(self, sample_rate: int = 44100) -> None:
        self.sample_rate = sample_rate
        self.master_volume = 0.7
        self.muted = False
        self._lock = threading.RLock()
        self._pygame = None
        self._channel = None
        try:
            import pygame
            if not pygame.mixer.get_init():
                pygame.mixer.init(frequency=sample_rate, size=-16, channels=2, buffer=512)
            self._pygame = pygame
            self._channel = pygame.mixer.Channel(0)
        except (ImportError, RuntimeError):
            self._pygame = None

    def set_volume(self, volume: float) -> None:
        with self._lock:
            self.master_volume = max(0.0, min(1.0, float(volume)))
            if self._channel:
                self._channel.set_volume(0.0 if self.muted else self.master_volume)

    def set_muted(self, muted: bool) -> None:
        with self._lock:
            self.muted = bool(muted)
            if self._channel:
                self._channel.set_volume(0.0 if self.muted else self.master_volume)

    def play_file(self, path: str | Path) -> None:
        if not self._pygame or not self._channel:
            raise RuntimeError("pygame.mixer indisponível")
        sound = self._pygame.mixer.Sound(str(path))
        self._channel.set_volume(0.0 if self.muted else self.master_volume)
        self._channel.play(sound)

    def play_samples(self, samples: np.ndarray, sample_rate: int | None = None) -> None:
        if not self._pygame or not self._channel:
            raise RuntimeError("pygame.mixer indisponível")
        data = np.asarray(samples, dtype=np.float32)
        if data.ndim == 1:
            data = np.repeat(data[:, None], 2, axis=1)
        pcm = np.clip(data * 32767.0, -32768, 32767).astype(np.int16)
        rate = sample_rate or self.sample_rate
        if rate != self.sample_rate:
            raise ValueError(f"Mixer configurado em {self.sample_rate} Hz; recebeu {rate} Hz")
        sound = self._pygame.sndarray.make_sound(pcm)
        self._channel.set_volume(0.0 if self.muted else self.master_volume)
        self._channel.play(sound)

    def stop(self) -> None:
        if self._channel:
            self._channel.stop()

    def waveform(self, seconds: float = 0.4, frequency: float = 440.0,
                 shape: str = "sine") -> np.ndarray:
        count = max(1, min(int(self.sample_rate * seconds), self.sample_rate * 30))
        t = np.arange(count, dtype=np.float32) / self.sample_rate
        phase = 2 * np.pi * frequency * t
        if shape == "square":
            return np.where(np.sin(phase) >= 0, 0.65, -0.65).astype(np.float32)
        if shape == "saw":
            return (2 * (frequency * t - np.floor(0.5 + frequency * t))).astype(np.float32) * 0.65
        return (np.sin(phase) * 0.65).astype(np.float32)

    @staticmethod
    def export_wav(path: str | Path, samples: np.ndarray, sample_rate: int = 44100) -> None:
        data = np.asarray(samples, dtype=np.float32)
        if data.ndim > 1:
            data = data[:, 0]
        pcm = np.clip(data * 32767.0, -32768, 32767).astype("<i2")
        target = Path(path)
        target.parent.mkdir(parents=True, exist_ok=True)
        with wave.open(str(target), "wb") as out:
            out.setnchannels(1)
            out.setsampwidth(2)
            out.setframerate(sample_rate)
            out.writeframes(pcm.tobytes())


AUDIO = AudioEngine()
