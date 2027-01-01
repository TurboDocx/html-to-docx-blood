# The recordings

`tests/golden/<suite>.zip` holds what `@turbodocx/html-to-docx` v1.25.0 did in each of its own test
suites: every input it converted, every part of the document it wrote, what it logged, every image it
requested, every SVG it rasterized, every equation it sent out, and every internal function the tests
called directly. The ported tests read the same inputs, so they can be proven right before the port
exists, and the port can be proven equal to the original afterwards.

Recorded with the clock fixed at 2027-01-01T00:00:00Z and image names counted instead of random.

To record again: check out v1.25.0, run `npm ci`, and apply `recorder.patch` with
`patch -p1`. Run its Jest suite with `REC_DIR` set to a folder that has a `unit/`
folder inside, then:

    node tools/oracle/build-fixtures.mjs <REC_DIR> tests/golden <checkout>

`tests/manifest.json` lists every test of v1.25.0: its line, its name, and how many rows it runs.
`tests/not-ported.json` lists the ones that are not ported, each with the reason.
With `only`, just that assertion is left out.

`tests/golden/stage-*.zip` hold single stages: minifying, parsing, style sheets, XML, building XML, values,
pictures and equations, over every HTML of the recordings and broken variants of it. To record them again, copy
`stages.test.js` into the patched checkout's `tests/`, and run it with `REC_DIR` as above and
`STAGE_CORPUS` set to the output of `node tools/oracle/stage-corpus.mjs`. Then build the fixtures as above.
