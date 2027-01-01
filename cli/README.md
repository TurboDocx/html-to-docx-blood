# html-to-docx, the command line

```bash
html-to-docx page.html -o page.docx
html-to-docx page.html -o page.docx --header top.html --footer end.html --options options.json
```

Without the options `header` and `footer` set to `true` in `options.json`, a header or footer is not used. The options
are those of [`@turbodocx/html-to-docx`](https://github.com/TurboDocx/html-to-docx#parameters).
Write a date, such as `createdAt`, as `{"$date": "2027-01-01T00:00:00.000Z"}`.
Linked pictures are left out: put pictures in the HTML as `data:` addresses.

Builds for Linux (glibc 2.35 or newer), macOS (Apple silicon) and Windows are on the
[releases page](https://github.com/TurboDocx/html-to-docx-blood/releases). The one for Windows needs the
[Visual C++ Redistributable](https://learn.microsoft.com/cpp/windows/latest-supported-vc-redist).
To build it yourself, with Blood 0.0.30, Clang and Node.js 24: `node tools/build.mjs cli html-to-docx`.
