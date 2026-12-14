const fs = require('fs');
const path = require('path');

const partials = [
  'variables.css',
  'reset.css',
  'animations.css',
  'layout.css',
  'components.css',
  'blog-post.css',
  'responsive.css'
];

const css = partials
  .map((file) => {
    const content = fs.readFileSync(path.join('assets/css/partials', file), 'utf8').trim();
    return `/* === PARTIAL: ${file} === */\n${content}\n`;
  })
  .join('\n');

fs.writeFileSync('assets/css/style.css', css, 'utf8');

const minCss = css
  .replace(/\/\*[\s\S]*?\*\//g, '')
  .replace(/\s+/g, ' ')
  .replace(/\s*([{};,])\s*/g, '$1')
  .replace(/:\s+/g, ':')
  .replace(/;}/g, '}')
  .trim();

fs.writeFileSync('assets/css/style.min.css', minCss, 'utf8');

const js = fs.readFileSync('assets/js/script.js', 'utf8');
const minJs = js
  .replace(/^\s*\/\/.*$/gm, '')
  .replace(/\s+/g, ' ')
  .trim();

fs.writeFileSync('assets/js/script.min.js', minJs, 'utf8');

console.log(`Bundled CSS: ${css.length}B -> Minified: ${minCss.length}B`);
console.log(`JS: ${js.length}B -> Minified: ${minJs.length}B`);
