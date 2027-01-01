# html-to-docx, the command line

```bash
html-to-docx page.html -o page.docx
html-to-docx page.html -o page.docx --header top.html --footer end.html --options options.json
```

Without the options `header` and `footer` set to `true` in `options.json`, a header or footer is not used. The options
are those of [`@turbodocx/html-to-docx`](https://github.com/TurboDocx/html-to-docx#parameters).
Linked pictures are left out: put pictures in the HTML as `data:` addresses.

Builds for Linux, macOS and Windows are on the [releases page](https://github.com/TurboDocx/html-to-docx-blood/releases).
To build it yourself, with Blood 0.0.30, Clang and Node.js 24: `node tools/build.mjs cli html-to-docx`.
