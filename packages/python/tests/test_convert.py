import unittest
from concurrent.futures import ThreadPoolExecutor

from turbodocx_html_to_docx import html_to_docx


class Convert(unittest.TestCase):
    def test_converts(self):
        self.assertEqual(html_to_docx("<h1>Hi 😀</h1>")[:4], b"PK\x03\x04")
        self.assertEqual(html_to_docx("<p>x</p>", "<p>top</p>", "<p>end</p>", {"header": True, "footer": True})[:2], b"PK")

    def test_refuses_and_goes_on(self):
        with self.assertRaisesRegex(ValueError, "nested more than 256"):
            html_to_docx("<div>" * 5000)
        self.assertEqual(html_to_docx("<p>again</p>")[:2], b"PK")

    def test_threads(self):
        with ThreadPoolExecutor(8) as pool:
            sizes = {len(made) for made in pool.map(html_to_docx, ["<p>x</p>" * 200] * 40)}
        self.assertEqual(len(sizes), 1)


if __name__ == "__main__":
    unittest.main()
