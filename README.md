![html-to-docx for Blood, by TurboDocx](banner.png)

# html-to-docx for Blood

Turns HTML into Word documents, in [Blood](https://github.com/anomalyco/blood). A port of
[`@turbodocx/html-to-docx`](https://github.com/TurboDocx/html-to-docx) 1.25.0, by TurboDocx.

Every part of every document is the same, byte for byte, as what version 1.25.0 writes.

## Use

With Blood 0.0.30:

    blood pkg add github:TurboDocx/html-to-docx-blood@v1.25.0 --name html_to_docx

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

## Other languages

| For | Where |
|---|---|
| Node.js, browsers and React, as WebAssembly | [`packages/npm`](packages/npm) |
| Python | [`packages/python`](packages/python) |
| .NET | [`packages/dotnet`](packages/dotnet) |
| The command line | [`cli`](cli) |
| Anything else that runs WebAssembly or calls C | [`binding`](binding) |

[`examples/`](examples) has small programs for Blood, Node.js, React and Python.

## Speed

Against `@turbodocx/html-to-docx` 1.25.0 from npm on Node 24.23, on one laptop (Intel Core Ultra 9 285H, Linux in
WSL 2), on 1 January 2027. Both sides wrote the same `word/document.xml`.

One conversion in a program that keeps running, once it is warm:

| Document | HTML | Original | Port | Faster |
|---|--:|--:|--:|--:|
| One heading, one paragraph | 0.0 KB | 1.53 ms | 0.40 ms | 3.8x |
| Report, 20 sections | 19.4 KB | 62.56 ms | 16.09 ms | 3.9x |
| Report, 20 sections, style sheet and browser layout | 19.4 KB | 62.30 ms | 17.28 ms | 3.6x |
| 2,000 paragraphs | 342.7 KB | 396.03 ms | 207.65 ms | 1.9x |
| List of 2,000 items | 223.5 KB | 131.36 ms | 55.28 ms | 2.4x |
| Table of 1,000 rows | 242.8 KB | 518.68 ms | 219.26 ms | 2.4x |

One conversion in a program that starts for it, start included:

| Document | Original | Port | Faster | Memory, original | Memory, port |
|---|--:|--:|--:|--:|--:|
| One heading, one paragraph | 184 ms | 21 ms | 9.0x | 111 MB | 5 MB |
| Report, 20 sections | 322 ms | 46 ms | 7.0x | 145 MB | 34 MB |
| Report, 20 sections, style sheet and browser layout | 323 ms | 47 ms | 6.8x | 144 MB | 35 MB |
| 2,000 paragraphs | 653 ms | 282 ms | 2.3x | 289 MB | 248 MB |
| List of 2,000 items | 479 ms | 122 ms | 3.9x | 196 MB | 96 MB |
| Table of 1,000 rows | 914 ms | 326 ms | 2.8x | 327 MB | 261 MB |

Medians of 3 rounds of 6 seconds each. The documents are generated and have no downloads, SVGs or equations.
To measure again: `node tools/bench/run.mjs 3 6000`.

## What differs

The npm package does all that the original does, pictures from the web, `sharp` and `math.converter` included. Two things
differ:

- An emoji in a long document stays whole. The original can write two replacement characters in its place.
- HTML about as deep as the original takes (1,625 open elements) still converts, up to 2,000.

Elsewhere, what lies outside is up to the program: the Blood package asks its `Host`, and the Python and .NET packages and
the command line reach nothing. In Blood, `Input.max_depth` is 256 until you raise it and give the thread more stack.

## How the port stays faithful

The JavaScript library was recorded: the 3,341 conversions of its own test suite, calls of its internal
functions, and random documents. The original tests were ported first, and proven on those recordings before
any converter code was written. Now the port passes them all. See [`tools/oracle`](tools/oracle/README.md).

## A mirror of html-to-docx

A change in one library belongs in the other. Tests decide, not code: each side may do it its own way. On every pull
request here:

- every recorded document must come out byte for byte the same;
- the ported tests must pass, and so must the original's own tests, unchanged, LibreOffice renders included;
- html-to-docx may have no test that is not mirrored here, and `tests/shared/` must pass on both;
- 800 new random documents must come out the same from both, and so must those of a minute with the npm package, with
  downloads, drawings, equations, errors and the log;
- html-to-docx's own tests must pass on the npm package too, those that mock the network included.

Once a day the same comparison opens an issue when html-to-docx has moved on. [AGENTS.md](AGENTS.md) says how to take a
change over.

## Developing

You need Blood 0.0.30, Clang 16 or newer, and Node 24 for the tools.

    blood check
    blood test html_to_docx.golden --timeout 300    # every recording, byte for byte
    node tools/ported.mjs                           # every ported test, on the recordings and on the port
    node tools/verify.mjs underline-color           # prove a ported suite against the recordings
    node tools/verify.mjs --green underline-color   # run it on the port
    node tools/mirror/run.mjs                       # the original's own tests, on the port
    node tools/mirror/lockstep.mjs                  # is a test of the original missing here?
    node examples/check.mjs                         # build and run the examples

[AGENTS.md](AGENTS.md) has the rules. `reference/` holds the original source, for comparison.

Blood is made by Anomaly, which is not involved in this project.

## License

MIT. See [LICENSE](LICENSE).
