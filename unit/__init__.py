"""Pieverse launchpad agent plugin (`pieverse-launchpad`).

Enabled only on a confidential launchpad agent's Hermes unit, whose Hermes
config loads it as the only plugin. It registers no Hermes tool: its runs use their own model loop and
offer the model only the coin's launchpad tools and the private memory.
"""

from __future__ import annotations

import threading

_started = threading.Lock()
_service = None


def register(ctx) -> None:
    global _service
    with _started:
        if _service is not None:
            return
        from .service import LaunchpadService, hermes_home

        service = LaunchpadService(hermes_home())
        _service = service if service.start() else False
