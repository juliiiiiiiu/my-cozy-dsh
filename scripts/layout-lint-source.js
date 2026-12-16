// Read the generated carrier, never evaluate it. Tokens retain offsets, not decoded image data.
// This is a reader for the release format (a loader factory with a JSON string), not a JS parser.
export function lineMap(text) {
  const starts = [0];
  for (let i = text.indexOf('\n'); i !== -1; i = text.indexOf('\n', i + 1)) starts.push(i + 1);
  return offset => {
    let a = 0, b = starts.length;
    while (a + 1 < b) { const m = (a + b) >> 1; if (starts[m] > offset) b = m; else a = m; }
    return a + 1;
  };
}

function quotedEnd(text, start) {
  const quote = text[start];
  for (let i = text.indexOf(quote, start + 1); i !== -1; i = text.indexOf(quote, i + 1)) {
    let j = i;
    while (text[j - 1] === '\\') j--;
    if ((i - j) % 2 === 0) return i + 1;
  }
  return -1;
}

function regexpEnd(text, i) {
  let inClass = false;
  for (i++; i < text.length && !/[\n\r]/.test(text[i]); i++) {
    if (text[i] === '\\') i++;
    else if (text[i] === '[') inClass = true;
    else if (text[i] === ']') inClass = false;
    else if (!inClass && text[i] === '/') { while (/[a-z]/i.test(text[i + 1] || ' ')) i++; return i + 1; }
  }
  return -1;
}

function tokensOf(source, line) {
  const tokens = [], open = [];
  const word = /[\w$]+|===|!==|=>|==|!=|\|\||&&|>=|<=|\?\.|\+\+|--|[^\s]/y;
  const trivia = /(?:\s+|\/\/[^\r\n]*|\/\*[\s\S]*?\*\/)+/y;
  const beforeRegex = new Set(['(', '[', '{', '=', ',', ':', ';', '!', '?', '&&', '||', 'return', '=>']);
  for (let i = 0; i < source.length;) {
    trivia.lastIndex = i;
    if (trivia.test(source)) { i = trivia.lastIndex; continue; }
    const start = i, c = source[i];
    let text;
    if (c === '"' || c === "'" || c === '`') { text = c; i = quotedEnd(source, i); }
    else if (c === '/' && beforeRegex.has(tokens.at(-1)?.text)) { text = '/regexp/'; i = regexpEnd(source, i); }
    else { word.lastIndex = i; text = word.exec(source)[0]; i = word.lastIndex; }
    if (i === -1) throw Error(`JS:${line(start)}: unterminated literal`);
    const token = {text, start, end: i};
    if (['(', '[', '{'].includes(text)) open.push(tokens.length);
    if ([')', ']', '}'].includes(text)) {
      const left = open.pop();
      if (tokens[left]?.text !== ({')':'(', ']':'[', '}':'{'})[text]) throw Error(`JS:${line(start)}: unmatched ${text}`);
      token.pair = left; tokens[left].pair = tokens.length;
    }
    tokens.push(token);
  }
  if (open.length) throw Error(`JS:${line(tokens[open.pop()].start)}: unclosed delimiter`);
  return tokens;
}

export function readCarrier(source) {
  const line = lineMap(source), t = tokensOf(source, line);
  const at = i => t[i]?.text;
  const seq = (i, ...parts) => parts.every((s, j) => at(i + j) === s);
  function literal(i) {
    if (!['"', "'", '`'].includes(at(i))) return undefined;
    const raw = source.slice(t[i].start + 1, t[i].end - 1);
    if (at(i) === '`' && raw.includes('${')) return undefined;
    // Check plain literal operands only; do not guess at computed keys or code inside templates.
    if (/\\(?!['"`\\])/.test(raw)) return undefined;
    return raw.replace(/\\(['"`\\])/g, '$1');
  }
  function *direct(open) {
    for (let i = open + 1; i < t[open].pair; i++) { yield i; if (t[i].pair > i) i = t[i].pair; }
  }
  function fn(name, open) {
    for (const i of direct(open)) {
      if (seq(i, 'function', name, '(') && at(t[i + 2].pair + 1) === '{') return t[i + 2].pair + 1;
    }
  }
  const loader = t.findIndex((_, i) => seq(i, '__ModuleLoader__', '.', 'load', '(', '{'));
  if (loader < 0) throw Error('JS:1: expected a __ModuleLoader__.load object');
  const method = [...direct(loader + 4)].find(i => seq(i, 'factory', '(') && at(t[i + 1].pair + 1) === '{');
  if (method === undefined) throw Error(`JS:${line(t[loader].start)}: expected a static factory method`);
  const factory = t[method + 1].pair + 1;
  const decl = [...direct(factory)].find(i => seq(i, 'const', 'CSS', '='));
  const i = decl === undefined ? -1 : decl + 3;
  if (at(i) !== '"' || at(i + 1) !== ';') throw Error(`JS:${line(t[decl ?? factory].start)}: expected const CSS to be a single JSON string`);
  let css;
  try { css = JSON.parse(source.slice(t[i].start, t[i].end)); }
  catch { throw Error(`JS:${line(t[i].start)}: invalid CSS carrier JSON string`); }
  const styles = [{name: 'CSS', css, jsLine: line(t[i].start), inline: true, start: t[i].start, end: t[i].end}];
  const mount = fn('mountScene', factory);
  if (mount === undefined) throw Error(`JS:${line(t[factory].start)}: cannot locate mountScene in the release factory`);
  // The release also appends a literal sheet for the star note. Unrelated JS strings aren't CSS.
  for (const j of direct(mount)) {
    if (!seq(j, 'starPreviewStyle', '.', 'textContent', '=')) continue;
    const note = literal(j + 4);
    if (note === undefined || at(j + 5) !== ';') throw Error(`JS:${line(t[j].start)}: cannot read starPreviewStyle.textContent as static CSS`);
    styles.push({name: 'starPreviewStyle', css: note, jsLine: line(t[j + 4].start), inline: false});
  }
  return {t, at, seq, literal, line, direct, styles, mount, fn: name => fn(name, mount)};
}
