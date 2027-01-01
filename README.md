![html-to-docx for Blood, by TurboDocx](banner.png)

# html-to-docx for Blood

Turns HTML into Word documents, in [Blood](https://github.com/anomalyco/blood). A port of
[`@turbodocx/html-to-docx`](https://github.com/TurboDocx/html-to-docx) 1.25.0, by TurboDocx.

> **Not usable yet.** The tests are being ported first. Until the converter lands, `convert` fails
> with `NotImplemented`.

## How the port stays faithful

The JavaScript library's own test suite was recorded: 3,341 conversions, with every part of every
document. Each ported test must pass on those recordings before any converter code is written, and the
finished port must write the same documents, byte for byte. See [`tools/oracle`](tools/oracle/README.md).

## Developing

You need Blood 0.0.30, Clang 16 or newer, and Node 24 for the tools.

    blood check
    node tools/verify.mjs underline-color    # prove a ported suite against the recordings

[AGENTS.md](AGENTS.md) has the rules. `reference/` holds the original source, for comparison.

Blood is made by Anomaly, which is not involved in this project.

## License

MIT. See [LICENSE](LICENSE).
