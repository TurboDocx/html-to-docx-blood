# html-to-docx in Blood

A port of `@turbodocx/html-to-docx` v1.25.0 to [Blood](https://github.com/anomalyco/blood). The goal is
the same document, byte for byte. `reference/` is the original, read-only: when in doubt, it decides.

## Order of work

1. Port every test. 2. Then write the converter until they pass. No converter code lands before the
tests do.

## Blood

- Version 0.0.30 exactly; the language changes between versions, and it is newer than your training.
  Before writing any, run `blood guide` and `blood guide std`. `blood map 'std.text' --sig` lists
  signatures, and `blood show NAME` prints any symbol, std included.
- `blood check --all-errors` after every edit. Its messages name the fix.
- Tests need Clang 16 or newer.
- No imports: names are written in full, `html_to_docx.support.convert(...)`.
- Raw strings: `r"\d+"`, and `r#"..."#` when the text holds quotes. In an ordinary string `$name` and
  `${...}` interpolate, so write `\$` for a dollar sign.

## Porting a test suite

`reference/tests/<suite>.test.js` becomes `tests/<suite with _ for ->_tests.blood`. Copy the shape of
`tests/underline_color_tests.blood`. Helpers are in `tests/support_tests.blood` (converting, calling
internal functions, pictures) and `tests/support_xml_tests.blood` (XML nodes, regexes, paragraphs and
runs); they carry the names of the JavaScript helpers they port. Read both first.

- One Blood test per JavaScript `test`/`it`, named `"<suite>:<line> <its title>"`. `<line>` is the one in
  `tests/manifest.json`. A `test.each` is one Blood test that loops over its rows.
- Assert everything the JavaScript test asserts, just as strictly. Never weaken, drop or merge an
  assertion, and never work out an expected value from the output: copy it from the JavaScript.
- An assertion you cannot express is not yours to leave out, not even with a comment: name it in
  `BLOCKED.md`. Every file is read against the JavaScript afterwards.
- End each test with `html_to_docx.support.ran(SUITE, <line>, <rows>)`.
- Inputs must match the JavaScript to the byte, white space included: a JavaScript template literal
  keeps its newlines and indentation. If an input is not found, `node tools/cases.mjs <suite>` prints
  what the suite really converts.
- The mocked image downloads, clocks and equations are replayed: port what the test asserts about
  them (`d.requests`, `d.equations`, `d.logs`), not the mocks.
- Private helpers go in the suite's own file. Do not edit the shared support files or `tools/`.
- Skip the lines in `tests/not-ported.json`.

Done means `node tools/verify.mjs <suite>` prints VERIFIED. It proves that the tests pass on v1.25.0's
recordings, fail on an empty port, and use every input the JavaScript suite uses.

## Writing the converter

Work in `src/`. Keep the structure and names of the JavaScript file you port, and say at the top which
one it is. Done means `node tools/verify.mjs --green <suites>` and `blood test html_to_docx.golden.<suite>`.

- The package does no I/O. Whatever reaches outside goes through the `Host` service.
- Input is untrusted: nothing in it may crash the converter, hang it, or make it reach an address that
  the host did not allow.
