# TurboDocx.HtmlToDocx

Turns HTML into Word documents. It is [`@turbodocx/html-to-docx`](https://github.com/TurboDocx/html-to-docx) 1.25.0,
written in [Blood](https://github.com/anomalyco/blood) and run as WebAssembly: the same documents, no Node.js.

Download [`TurboDocx.HtmlToDocx.1.25.0.nupkg`](https://github.com/TurboDocx/html-to-docx-blood/releases/download/v1.25.0/TurboDocx.HtmlToDocx.1.25.0.nupkg) into a folder that is a
[local NuGet source](https://learn.microsoft.com/nuget/hosting-packages/local-feeds), and add it from there.

```csharp
using TurboDocx;

File.WriteAllBytes("hello.docx", HtmlToDocx.Convert("<h1>Hello</h1><p>From <b>HTML</b>.</p>"));
```

`header`, `footer` and `options` are optional. The options are those of the
[original](https://github.com/TurboDocx/html-to-docx#parameters): `new { orientation = "landscape" }`.

- It never downloads anything. Linked pictures are left out: put pictures in the HTML as `data:` addresses.
- SVGs are not turned into PNGs, and equations are not converted.
- HTML it refuses, such as more than 2,000 elements inside each other, throws an `ArgumentException`.
- Threads can share it; conversions run one at a time.

Blood is young. For anything critical, prefer the original.
