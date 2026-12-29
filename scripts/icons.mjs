import { writeFile } from 'node:fs/promises';
import sharp from 'sharp';
import '../extension/mark.js';

const svg = globalThis.__sevenMark((tag, attributes, ...children) => {
  const props = Object.entries(attributes)
    .map(([key, value]) => ' ' + key + '="' + value + '"')
    .join('');
  return '<' + tag + props + '>' + children.join('') + '</' + tag + '>';
});
await writeFile('extension/assets/mark.svg', svg + '\n');
for (const size of [16, 32, 48, 128]) {
  // Chrome Web Store recommends a 112 px circle centered in the 128 px canvas.
  const padding = size === 128 ? 8 : 0;
  const icon = sharp(Buffer.from(svg), { density: 288 }).resize(size - padding * 2);
  if (padding)
    icon.extend({
      top: padding,
      right: padding,
      bottom: padding,
      left: padding,
      background: '#00000000',
    });
  await icon.png().toFile('extension/assets/' + size + '.png');
}
