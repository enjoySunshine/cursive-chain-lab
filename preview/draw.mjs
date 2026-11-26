import fs from 'node:fs';
import { openSync } from 'fontkit';

const font = openSync(
  new URL('../test/data/NotoSans/NotoNastaliqUrduDraft.ttf', import.meta.url),
);

const word = 'ححححححب';
const singleExpected =
  '18@652,-180+0|226+1350|574@0,279+90|825@0,707+176|825@0,1058+176|' +
  '825@0,1409+176|825@0,1760+176|509@0,2111+636';

const expected = [
  [1, 8, 2780],
  [2, 16, 4220],
  [3, 24, 5660],
  [10, 80, 15740],
  [50, 400, 73340],
  [2000, 16000, 2881340],
];

/** @param {import('fontkit').GlyphRun} run */
function signature(run) {
  return run.glyphs
    .map((glyph, i) => {
      const p = run.positions[i];
      let part = String(glyph.id);
      if (p.xOffset !== 0 || p.yOffset !== 0) {
        part += `@${p.xOffset},${p.yOffset}`;
      }
      return `${part}+${p.xAdvance}`;
    })
    .join('|');
}

const measuredRuns = new Map();
for (const [count, glyphCount, advance] of expected) {
  const run = font.layout(word.repeat(count));
  measuredRuns.set(count, run);
  if (run.glyphs.length !== glyphCount || run.advanceWidth !== advance) {
    throw new Error(
      `word.repeat(${count}): expected ${glyphCount} glyphs / ${advance}, ` +
        `got ${run.glyphs.length} / ${run.advanceWidth}`,
    );
  }
  console.log(
    `count=${count}\tglyphs=${run.glyphs.length}\tadvance=${run.advanceWidth}`,
  );
}

// Re-layout the isolated word after the long run. The preview below uses this
// result so the first panel proves the original eight positions survive.
const single = font.layout(word);
if (signature(single) !== singleExpected) {
  throw new Error(
    `single-word layout changed:\n${signature(single)}\nexpected:\n${singleExpected}`,
  );
}

const fifty = measuredRuns.get(50);
const long = measuredRuns.get(2000);
const panels = [
  { title: 'One word', run: single, advance: 2780 },
  {
    title: '50 words · final 16 glyphs',
    run: fifty,
    advance: 73340,
    lastGlyphs: 16,
  },
  {
    title: '2,000 words · final 16 glyphs',
    run: long,
    advance: 2881340,
    lastGlyphs: 16,
  },
];

const overviewPanels = [
  { title: '50 words · full chain', run: fifty, advance: 73340 },
  { title: '2,000 words · full chain', run: long, advance: 2881340 },
];

const pathData = new Map();
for (const panel of panels) {
  for (const glyph of panel.run.glyphs) {
    if (!pathData.has(glyph.id)) {
      pathData.set(glyph.id, glyph.path.toSVG());
    }
  }
}

const f2 = (value) => Math.round(value * 100) / 100;

function lastGlyphAnchor(run) {
  let x = 0;
  let y = 0;
  for (let i = 0; i < run.positions.length - 1; i++) {
    x += run.positions[i].xAdvance;
    y += run.positions[i].yAdvance;
  }
  const last = run.positions[run.positions.length - 1];
  return { x: x + last.xOffset, y: y + last.yOffset };
}

function subsetBounds(run, startIndex) {
  let penX = 0;
  let penY = 0;
  for (let i = 0; i < startIndex; i++) {
    penX += run.positions[i].xAdvance;
    penY += run.positions[i].yAdvance;
  }

  const bounds = {
    minX: Infinity,
    minY: Infinity,
    maxX: -Infinity,
    maxY: -Infinity,
  };

  for (let i = startIndex; i < run.glyphs.length; i++) {
    const glyphBounds = run.glyphs[i].bbox;
    const position = run.positions[i];
    const x = penX + position.xOffset;
    const y = penY + position.yOffset;
    bounds.minX = Math.min(bounds.minX, glyphBounds.minX + x);
    bounds.minY = Math.min(bounds.minY, glyphBounds.minY + y);
    bounds.maxX = Math.max(bounds.maxX, glyphBounds.maxX + x);
    bounds.maxY = Math.max(bounds.maxY, glyphBounds.maxY + y);
    penX += position.xAdvance;
    penY += position.yAdvance;
  }

  return bounds;
}

function renderGlyphs(run, startIndex = 0) {
  let x = 0;
  let y = 0;
  for (let i = 0; i < startIndex; i++) {
    x += run.positions[i].xAdvance;
    y += run.positions[i].yAdvance;
  }

  let markup = '';

  for (let i = startIndex; i < run.glyphs.length; i++) {
    const glyph = run.glyphs[i];
    const position = run.positions[i];
    markup +=
      `<use href="#nastaliq-glyph-${glyph.id}" xlink:href="#nastaliq-glyph-${glyph.id}" ` +
      `transform="translate(${f2(x + position.xOffset)} ${f2(
        y + position.yOffset,
      )})"/>`;
    x += position.xAdvance;
    y += position.yAdvance;
  }

  return markup;
}

function renderPanel(panel, geometry) {
  const { run } = panel;
  const startIndex = panel.lastGlyphs
    ? Math.max(0, run.glyphs.length - panel.lastGlyphs)
    : 0;
  const bounds = panel.lastGlyphs ? subsetBounds(run, startIndex) : run.bbox;
  const width = bounds.maxX - bounds.minX;
  const height = bounds.maxY - bounds.minY;
  const padding = Math.max(width, height) * 0.07;
  const viewBoxX = bounds.minX - padding;
  const viewBoxY = -bounds.maxY - padding;
  const viewBoxWidth = width + padding * 2;
  const viewBoxHeight = height + padding * 2;
  const markerRadius = Math.max(width, height) * 0.014;
  const anchor = lastGlyphAnchor(run);
  const lastPosition = run.positions[run.positions.length - 1];

  return `
  <svg x="${geometry.x}" y="${geometry.y}" width="${geometry.width}" height="${geometry.height}"
       viewBox="${f2(viewBoxX)} ${f2(viewBoxY)} ${f2(viewBoxWidth)} ${f2(viewBoxHeight)}"
       preserveAspectRatio="xMidYMid meet" role="img"
       aria-label="${panel.title}: ${run.glyphs.length} glyphs, advance ${run.advanceWidth}">
    <rect x="${f2(viewBoxX)}" y="${f2(viewBoxY)}" width="${f2(viewBoxWidth)}"
          height="${f2(viewBoxHeight)}" fill="#fbf8f1"/>
    <g transform="scale(1,-1)" fill="#20242a">
      ${renderGlyphs(run, startIndex)}
      <circle cx="${f2(anchor.x)}" cy="${f2(anchor.y)}" r="${f2(
        markerRadius,
      )}" fill="none" stroke="#0f766e" stroke-width="${f2(
        markerRadius * 0.22,
      )}"/>
    </g>
    <line x1="${run.advanceWidth}" x2="${run.advanceWidth}"
          y1="${f2(-bounds.maxY)}" y2="${f2(-bounds.minY)}"
          stroke="#e11d48" stroke-width="${f2(markerRadius * 0.18)}"/>
    <circle cx="${run.advanceWidth}" cy="0" r="${f2(
      markerRadius * 0.42,
    )}" fill="#e11d48"/>
    <circle cx="${f2(anchor.x)}" cy="${f2(-anchor.y)}" r="${f2(
      markerRadius * 0.34,
    )}" fill="#0f766e" stroke="#ffffff" stroke-width="${f2(
      markerRadius * 0.16,
    )}"/>
  </svg>
  <text x="${geometry.x}" y="${geometry.titleY}" font-size="22" font-weight="700"
        fill="#1f2937">${panel.title}</text>
  <text x="${geometry.x}" y="${geometry.captionY}" font-size="15" fill="#4b5563">
    ${run.glyphs.length} glyphs · advance ${run.advanceWidth}
  </text>
  <text x="${geometry.x}" y="${geometry.captionY + 24}" font-size="15" fill="#0f766e">
    last glyph ${run.glyphs.at(-1).id} @ 0,${lastPosition.yOffset}
  </text>`;
}

const defs = [...pathData.entries()]
  .map(([id, d]) => `<path id="nastaliq-glyph-${id}" d="${d}"/>`)
  .join('');

const panelWidth = 500;
const panelHeight = 560;
const panelY = 150;
const panelsMarkup = panels
  .map((panel, i) =>
    renderPanel(panel, {
      x: 40 + i * 520,
      y: panelY,
      width: panelWidth,
      height: panelHeight,
      titleY: 140,
      captionY: panelY + panelHeight + 34,
    }),
  )
  .join('');

const overviewY = 845;
const overviewMarkup = overviewPanels
  .map((panel, i) =>
    renderPanel(panel, {
      x: 40 + i * 800,
      y: overviewY,
      width: 720,
      height: 350,
      titleY: 825,
      captionY: overviewY + 350 + 34,
    }),
  )
  .join('');

const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"
     width="1600" height="1290" viewBox="0 0 1600 1290">
  <rect width="1600" height="1290" fill="#ffffff"/>
  <text x="40" y="48" font-size="28" font-weight="700" fill="#111827">Noto Nastaliq Urdu — cursive chain endpoint</text>
  <text x="40" y="80" font-size="16" fill="#4b5563">Green circles mark the final glyph anchor; red rules mark the full advance width.</text>
  <text x="40" y="106" font-size="16" fill="#4b5563">The 2,000-word run is resolved iteratively, then the isolated word is shaped again unchanged.</text>
  <defs>${defs}</defs>
  ${panelsMarkup}
  ${overviewMarkup}
</svg>
`;

fs.writeFileSync(new URL('./out.svg', import.meta.url), svg);
console.log(
  'single-word layout after long run matches the original 8 positions',
);
console.log('wrote preview/out.svg with single, 50-word, and 2000-word lines');
