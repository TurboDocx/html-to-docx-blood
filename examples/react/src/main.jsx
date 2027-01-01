/** Converts in the browser: the HTML never leaves the page. */
import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import wasm from '../../../binding/html-to-docx.wasm?url';
import { load } from '../../node/html-to-docx.mjs';

const loading = fetch(wasm).then((file) => file.arrayBuffer()).then(load);

function App() {
  const [html, setHtml] = useState('<h1>Hello</h1><p>From <b>React</b>.</p>');
  const [problem, setProblem] = useState('');

  const download = async () => {
    try {
      const docx = (await loading)({ html });
      const url = URL.createObjectURL(new Blob([docx]));
      Object.assign(document.createElement('a'), { href: url, download: 'hello.docx' }).click();
      URL.revokeObjectURL(url);
      setProblem('');
    } catch (error) {
      setProblem(error.message);
    }
  };

  return (
    <main>
      <label>
        HTML
        <br />
        <textarea rows={10} cols={60} value={html} onChange={(event) => setHtml(event.target.value)} />
      </label>
      <br />
      <button type="button" onClick={download}>Download as Word</button>
      <p role="alert">{problem}</p>
    </main>
  );
}

createRoot(document.getElementById('root')).render(<App />);
