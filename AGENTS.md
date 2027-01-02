# html-to-docx in Blood

A port of `@turbodocx/html-to-docx` v1.25.0 to [Blood](https://github.com/anomalyco/blood). The goal is
the same document, byte for byte. `reference/` is the original, read-only: when in doubt, it decides.

## Keeping the mirror

html-to-docx and this port change together. Tests say what a change is; how the code does it may differ.

**html-to-docx changed** (the "In step" check fails, or the daily issue says so):
1. Record the new version and replace `tests/golden/`: `tools/oracle/README.md`. Bring `reference/` (all but `tests/`),
   `tests/manifest.json` and `tests/not-ported.json` up to date with it.
2. Port the new and changed tests, and see them fail. Then change the port until they pass.
3. `node tools/mirror/lockstep.mjs --accept <files of tests/>` proves each suite and takes it over. Never edit
   `tests/mirrored.json` or `reference/tests/` by hand.

**The fix starts here:** write its test in `tests/shared/` as a Jest test of html-to-docx (`import HTMLtoDOCX from
'../index'`). The check stays red until html-to-docx has the fix on `develop` as well. Do not merge before that.

**Random documents differ:** run `node tools/mirror/random.mjs <seed>` with the seed of the failed job. Then add a test
for the difference to `tests/shared/`, and fix the side that is wrong.

## Releasing

The version is in `package.blood`, `binding/`, `cli/` (also in `cli.blood`) and the three of `packages/`. The tag that `binding/`,
`cli/` and `examples/blood/` depend on is the same.

After the merge, push the tag `vX.Y.Z` on `main`. `packages.yml` then runs every test, makes the release and starts `publish.yml` for
npm, PyPI and NuGet. The formula in `TurboDocx/homebrew-tap` follows within six hours. If a registry fails, start `publish.yml`
again for that one.

## Order of work

1. Port every test. 2. Then write the code until they pass. No converter code lands before its tests do.

## Blood

- Version 0.0.30 exactly; the language changes between versions, and it is newer than your training.
  Before writing any, run `blood guide` and `blood guide std`. `blood map 'std.text' --sig` lists
  signatures, and `blood show NAME` prints any symbol, std included.
- `blood check --all-errors` after every edit. Its messages name the fix.
- Tests need Clang 16 or newer.
- No imports: names are written in full, `html_to_docx.support.convert(...)`.
- Raw strings: `r"\d+"`, and `r#"..."#` when the text holds quotes. In an ordinary string `$name` and
  `${...}` interpolate, so write `$$` for a dollar sign.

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

Work in `src/`. Keep the structure and names of the JavaScript file you port (in Blood's spelling:
`parseDataUrl` is `parse_data_url`), and say at the top which one it is. For code ported from a library,
name the library, its version, its licence and its copyright holder there too.

- **Proof.** `tests/golden/` holds what v1.25.0 answered. `node tools/stage.mjs <suite> <function>...` runs
  the port on the recorded calls of those functions, and shows the first wrong answers. A document suite
  is done when `node tools/verify.mjs --green <suites>` and `node tools/stage.mjs <suite>` both succeed.
  Never edit a recording or a ported test, and never make the code know a recorded input.
- **Calls.** `tests/internal_<module>_tests.blood` turns a recorded call into a call of the port. Use `arg`,
  `val_in`, `val_out` and `after` of `tests/internal_tests.blood`; a function that fails with
  `html_to_docx.Error.Failed` counts as one that throws that message. See `tests/internal_safety_tests.blood`.
- **Values.** `src/js.blood` has JavaScript's objects, arrays, `undefined`, numbers as text, `parseFloat`,
  `trim`. An object or array lives on a `Heap`, so copying a `Val` shares it. Use them where the original
  passes objects around and changes them (options, VNodes), and plain Blood types everywhere else.
- **Text.** A Blood `str` is UTF-8. Where the JavaScript counts or cuts by UTF-16 unit, do the same sum.
  JavaScript's `\s` is `html_to_docx.js.is_space`; `toLowerCase()` is `.lower()`.
- **Patterns.** Write a small scanner instead of a regular expression, unless it is truly simpler.
- **No I/O.** Whatever reaches outside goes through the `Host` service.
- **Untrusted input.** Nothing in the HTML, a style sheet, a picture or a converter's answer may crash the
  port, hang it, or make it reach an address that the host did not allow. So: no work that grows with the
  square of the input where the original's does not, no index or arithmetic that can trap (`u64` must not go
  below zero, `to_u32` must fit), and no recursion as deep as the input unless its depth is limited. HTML
  deeper than 256 levels is refused by the parser; text that is parsed before or besides that needs a loop.
- **Libraries.** `.deps/node_modules` may hold the JavaScript libraries the original uses. Read them there, and
  run them with Node when you wonder what they answer. Nothing may depend on that folder.
