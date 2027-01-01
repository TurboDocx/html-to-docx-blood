"""Turns HTML into Word documents."""

from __future__ import annotations

import json
import threading
import time
from importlib.resources import files
from typing import Any, Mapping

import wasmtime

__all__ = ["html_to_docx"]

_lock = threading.Lock()
_module: wasmtime.Module | None = None
_running: tuple[wasmtime.Store, Any] | None = None


def html_to_docx(
    html: str,
    header: str | None = None,
    footer: str | None = None,
    options: Mapping[str, Any] | None = None,
) -> bytes:
    """Returns the Word document. `options` are those of @turbodocx/html-to-docx. Raises ValueError for HTML it refuses."""
    global _module, _running
    given = json.dumps(
        {"html": html, "header": header, "footer": footer, "options": dict(options or {}), "now": time.time_ns() // 1_000_000}
    ).encode()
    with _lock:
        if _running is None:
            engine = _module.engine if _module else wasmtime.Engine()
            _module = _module or wasmtime.Module(engine, files(__package__).joinpath("html-to-docx.wasm").read_bytes())
            store = wasmtime.Store(engine)
            _running = store, wasmtime.Instance(store, _module, []).exports(store)
        store, exports = _running
        try:
            answer = _ask(store, exports, given)
        except Exception:
            _running = None  # it stopped for good: start a new one next time
            raise
    if answer[0] != 0:
        raise ValueError(answer[1:].decode())
    return answer[1:]


def _ask(store: wasmtime.Store, exports: Any, given: bytes) -> bytes:
    memory = exports["memory"]
    at = _room(store, exports, len(given))
    memory.write(store, given, at)
    handle = exports["html_to_docx_convert"](store, at, len(given))
    exports["blood_free"](store, at, len(given))
    size = exports["html_to_docx_size"](store, handle)
    if size == 0:
        raise MemoryError("the converter ran out of memory")
    at = _room(store, exports, size)
    exports["html_to_docx_take"](store, handle, at, size)
    answer = bytes(memory.read(store, at, at + size))
    exports["blood_free"](store, at, size)
    return answer


def _room(store: wasmtime.Store, exports: Any, size: int) -> int:
    at = exports["blood_alloc"](store, size, 16) & 0xFFFFFFFF
    if at == 0:
        raise MemoryError("the converter ran out of memory")
    return at
