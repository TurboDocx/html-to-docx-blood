// Behaviour that html-to-docx's own tests do not show. tools/mirror/shared.mjs runs this on it and on the port.
import JSZip from 'jszip';
import HTMLtoDOCX from '../index';

const documentXml = async (html, options = {}) => {
  const zip = await JSZip.loadAsync(await HTMLtoDOCX(html, null, options));
  return zip.file('word/document.xml').async('string');
};

describe('style sheets with names and text beyond ASCII', () => {
  test.each([
    ['a class', '.é { color: #ff0000 }', '<p class="é">x</p>'],
    ['an id', '#日本 { color: #ff0000 }', '<p id="日本">x</p>'],
    ['an escape in a string', 'p::before { content: "\\é" } p { color: #ff0000 }', '<p>x</p>'],
    ['a selector that no element can match', 'p:not(:hover::before) { color: #ff0000 }', '<p>x</p>'],
  ])('%s', async (_, css, html) => {
    expect(await documentXml(html, { browserLayout: true, css })).toMatch(/<w:color w:val="ff0000"\s*\/>/i);
  });
});

describe('text and lengths as JavaScript reads them', () => {
  test('a circled letter is no letter to capitalize', async () => {
    expect(await documentXml('<p style="text-transform:capitalize">ⓐbc</p>', { browserLayout: true })).toContain('ⓐ');
  });

  test('ß has two capitals', async () => {
    expect(await documentXml('<p style="text-transform:uppercase">straße</p>', { browserLayout: true })).toContain('STRASSE');
  });
});
