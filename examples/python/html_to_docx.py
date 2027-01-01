"""The Blood port as a shared library, for Python. Nothing to install."""

import ctypes
import json
import time
from pathlib import Path

_library = ctypes.CDLL(str(Path(__file__).parent.parent / "binding" / "libhtml_to_docx.so"))
_library.html_to_docx_convert.argtypes = [ctypes.c_char_p, ctypes.c_size_t]
_library.html_to_docx_convert.restype = ctypes.c_uint64
_library.html_to_docx_size.argtypes = [ctypes.c_uint64]
_library.html_to_docx_size.restype = ctypes.c_uint64
_library.html_to_docx_take.argtypes = [ctypes.c_uint64, ctypes.c_char_p, ctypes.c_size_t]
_library.html_to_docx_take.restype = ctypes.c_uint64


def html_to_docx(html, header=None, footer=None, options=None):
    """Returns the Word document as bytes."""
    given = {"html": html, "header": header, "footer": footer, "options": options or {}, "now": int(time.time() * 1000)}
    text = json.dumps(given).encode()
    handle = _library.html_to_docx_convert(text, len(text))
    size = _library.html_to_docx_size(handle)
    answer = ctypes.create_string_buffer(size)
    if size == 0 or _library.html_to_docx_take(handle, answer, size) != size:
        raise RuntimeError("the converter stopped")
    if answer.raw[0] != 0:
        raise ValueError(answer.raw[1:].decode())
    return answer.raw[1:]


if __name__ == "__main__":
    Path("hello.docx").write_bytes(html_to_docx("<h1>Hello</h1><p>From <b>Python</b>.</p>"))
