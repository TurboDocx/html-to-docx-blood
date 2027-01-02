import io
import unittest
import zipfile
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from unittest import mock

import turbodocx_html_to_docx as package
from turbodocx_html_to_docx import html_to_docx


class Convert(unittest.TestCase):
    def test_converts(self):
        self.assertEqual(html_to_docx("<h1>Hi 😀</h1>")[:4], b"PK\x03\x04")
        self.assertEqual(html_to_docx("<p>x</p>", "<p>top</p>", "<p>end</p>", {"header": True, "footer": True})[:2], b"PK")

    def test_refuses_and_goes_on(self):
        with self.assertRaisesRegex(ValueError, "Maximum call stack size exceeded"):
            html_to_docx("<div>" * 5000)
        self.assertEqual(html_to_docx("<p>again</p>")[:2], b"PK")

    def test_nesting_as_deep_as_the_original(self):
        for opening, closing, levels in (("<table><tr><td>", "</td></tr></table>", 515), ('<span style="color:red">', "</span>", 1625), ("<ul><li>", "</li></ul>", 826)):
            self.assertEqual(html_to_docx(opening * levels + "x" + closing * levels)[:2], b"PK")

    def test_half_an_emoji(self):
        made = html_to_docx("<p>a\ud83db</p>")
        self.assertIn(b">ab<", zipfile.ZipFile(io.BytesIO(made)).read("word/document.xml"))

    def test_goes_on_after_a_crash(self):
        with mock.patch.object(package, "_ask", side_effect=RuntimeError("trap")), self.assertRaises(RuntimeError):
            html_to_docx("<p>x</p>")
        self.assertEqual(html_to_docx("<p>again</p>")[:2], b"PK")

    def test_lets_go_of_much_memory(self):
        html_to_docx("<p>hello world</p>" * 20000)
        self.assertIsNone(package._running)
        self.assertEqual(html_to_docx("<p>again</p>")[:2], b"PK")

    def test_dates(self):
        made = html_to_docx("<p>x</p>", options={"createdAt": datetime(2020, 1, 2, tzinfo=timezone.utc)})
        self.assertIn(b"2020-01-02T00:00:00", zipfile.ZipFile(io.BytesIO(made)).read("docProps/core.xml"))

    def test_threads(self):
        with ThreadPoolExecutor(8) as pool:
            sizes = {len(made) for made in pool.map(html_to_docx, ["<p>x</p>" * 200] * 40)}
        self.assertEqual(len(sizes), 1)


if __name__ == "__main__":
    unittest.main()
