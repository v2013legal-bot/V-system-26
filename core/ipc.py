from __future__ import annotations

import queue
import threading
from collections import defaultdict
from dataclasses import dataclass, field
from typing import Any, Callable


@dataclass(frozen=True)
class Event:
    topic: str
    payload: Any = None
    source: str = "system"
    sequence: int = 0


class EventBus:
    def __init__(self) -> None:
        self._subscribers: dict[str, list[Callable[[Event], None]]] = defaultdict(list)
        self._queues: dict[str, queue.Queue[Event]] = {}
        self._lock = threading.RLock()
        self._sequence = 0

    def subscribe(self, topic: str, callback: Callable[[Event], None]) -> Callable[[], None]:
        with self._lock:
            self._subscribers[topic].append(callback)
        def unsubscribe() -> None:
            with self._lock:
                if callback in self._subscribers[topic]:
                    self._subscribers[topic].remove(callback)
        return unsubscribe

    def queue_for(self, consumer: str, maxsize: int = 256) -> queue.Queue[Event]:
        with self._lock:
            return self._queues.setdefault(consumer, queue.Queue(maxsize=maxsize))

    def publish(self, topic: str, payload: Any = None, source: str = "system") -> Event:
        with self._lock:
            self._sequence += 1
            event = Event(topic, payload, source, self._sequence)
            callbacks = tuple(self._subscribers.get(topic, ())) + tuple(self._subscribers.get("*", ()))
            for channel in self._queues.values():
                try:
                    channel.put_nowait(event)
                except queue.Full:
                    try:
                        channel.get_nowait()
                        channel.put_nowait(event)
                    except queue.Empty:
                        continue
        for callback in callbacks:
            try:
                callback(event)
            except Exception:
                continue
        return event


BUS = EventBus()
