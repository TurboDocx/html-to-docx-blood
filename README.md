![html-to-docx for Blood, by TurboDocx](banner.png)

# html-to-docx for Blood

Turns HTML into Word documents, in [Blood](https://github.com/anomalyco/blood). A port of
[`@turbodocx/html-to-docx`](https://github.com/TurboDocx/html-to-docx) 1.25.0, by TurboDocx.

Every part of every document is the same, byte for byte, as what version 1.25.0 writes.

## Use

With Blood 0.0.30:

    blood pkg add https://github.com/TurboDocx/html-to-docx-blood --name html_to_docx --rev=<commit>

The package does no I/O. Your program passes it a `Host`, which downloads pictures, draws SVGs and
translates equations, or says that it cannot:

```
namespace demo

layer Offline(): html_to_docx.Host {
    fn now_ms() -> i64 { 1798761600000 }
    fn media_id(n: u64) -> str { "$n" }
    fn download(request: html_to_docx.Request, attempt: u64) -> html_to_docx.Download fails { html_to_docx.Error } {
        fail .Failed { message: "Network error: offline" }
    }
    fn rasterize(svg: [u8], width: Option<u64>, height: Option<u64>, density: u64) -> Vec<u8> fails { html_to_docx.Error } {
        fail .Failed { message: "Sharp is not installed" }
    }
    fn math(mathml: str, display: bool) -> std.json.Value fails { html_to_docx.Error } {
        fail .Failed { message: "no equations" }
    }
}

pub fn main() fails { std.sys.IoError, html_to_docx.Error } {
    provide { std.sys.Host, Offline() } {
        let made = html_to_docx.convert(html_to_docx.Input { html: .Str { value: "<h1>Hello</h1><p>From <b>Blood</b>.</p>" } })?
        std.sys.Fs.write("hello.docx", made.docx)?
    }
}
```

Give `package.blood` the capabilities `caps: [.Fs, .Stdio, .Clock]`, and run it with `blood run demo.main`.

`Input` also takes a header, a footer and the
[options of the JavaScript library](https://github.com/TurboDocx/html-to-docx#parameters), as JSON.

**If your HTML comes from others**, your `download` must refuse private addresses: check the address it
connects to, on every redirect too. `Host` and `Request` in
[`src/html_to_docx.blood`](src/html_to_docx.blood) say what else is expected.

## What differs

- HTML nested more than 256 levels deep is refused with an error. The original still converts 1,000 levels, and runs
  out of stack before 2,000.
- The missing-`sharp` notice is logged once per document, not once per process.

## How the port stays faithful

The JavaScript library was recorded: the 3,341 conversions of its own test suite, calls of its internal
functions, and random documents. The original tests were ported first, and proven on those recordings before
any converter code was written. Now the port passes them all. See [`tools/oracle`](tools/oracle/README.md).

## Developing

You need Blood 0.0.30, Clang 16 or newer, and Node 24 for the tools.

    blood check
    blood test html_to_docx.golden --timeout 300    # every recording, byte for byte
    node tools/verify.mjs underline-color           # prove a ported suite against the recordings
    node tools/verify.mjs --green underline-color   # run it on the port

[AGENTS.md](AGENTS.md) has the rules. `reference/` holds the original source, for comparison.

Blood is made by Anomaly, which is not involved in this project.

## License

MIT. See [LICENSE](LICENSE).
