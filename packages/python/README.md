# turbodocx-html-to-docx

Turns HTML into Word documents. It is [`@turbodocx/html-to-docx`](https://github.com/TurboDocx/html-to-docx) 1.25.0,
written in [Blood](https://github.com/anomalyco/blood) and run as WebAssembly: the same documents, no Node.js.

```bash
pip install https://github.com/TurboDocx/html-to-docx-blood/releases/download/v1.25.0/turbodocx_html_to_docx-1.25.0-py3-none-any.whl
```

```python
from pathlib import Path
from turbodocx_html_to_docx import html_to_docx

Path("hello.docx").write_bytes(html_to_docx("<h1>Hello</h1><p>From <b>HTML</b>.</p>"))
```

`header`, `footer` and `options` are optional. The options are those of the
[original](https://github.com/TurboDocx/html-to-docx#parameters), as a dictionary.

- It never downloads anything. Linked pictures are left out: put pictures in the HTML as `data:` addresses.
- SVGs are not turned into PNGs, and equations are not converted.
- HTML it refuses, such as more than 2,000 elements inside each other, raises `ValueError`.
- Threads can share it; conversions run one at a time.

Blood is young. For anything critical, prefer the original.
