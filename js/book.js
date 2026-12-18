// The Book of Claus: a 3D book on a table in a dark room, lit by a lantern.
// The text comes from #book-source, so the HTML stays the source of truth
// for search engines, screen readers, and the no-WebGL fallback.
import * as THREE from './vendor/three.module.min.js';

const root = document.documentElement;
const source = document.getElementById('book-source');
const area = document.getElementById('book-area');
const status = document.getElementById('book-status');
const prevButton = document.getElementById('book-prev');
const nextButton = document.getElementById('book-next');
const pageLabel = document.getElementById('book-page');

const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function fallBack(err) {
  if (err) console.error(err);
  root.classList.remove('js-book', 'book-ready');
}

// --------------------------------------------------
// PAGE TYPOGRAPHY (in texture pixels)
// --------------------------------------------------
const TW = 1024;
const TH = 1464;
const PAGE_W = 1;
const PAGE_H = TH / TW;
const M = { top: 118, bottom: 150, side: 104 };
const CONTENT_W = TW - M.side * 2;
const LINE = 54;
const BASE = 39;
const INK = '#2f2418';
const SOFT = '#6a5640';
const EMBER = '#8a2a1d';
const GOLD = '#d8b062';
const F = {
  body: '37px "EB Garamond", Georgia, serif',
  ital: 'italic 37px "EB Garamond", Georgia, serif',
  intro: 'italic 37px "EB Garamond", Georgia, serif',
  h1: '700 76px "Serif Display", Georgia, serif',
  h2: '700 52px "Serif Display", Georgia, serif',
  cap: '700 138px "Serif Display", Georgia, serif',
  kick: '500 21px "Sans Serif", Arial, sans-serif',
  num: 'italic 27px "EB Garamond", Georgia, serif',
  saying: 'italic 44px "EB Garamond", Georgia, serif',
  coverTitle: '700 108px "Serif Display", Georgia, serif',
};

const mctx = document.createElement('canvas').getContext('2d');
function measure(font, text) {
  mctx.font = font;
  return mctx.measureText(text).width;
}

// Small seeded random so the paper grain is the same on every page load
function seeded(seed) {
  return function () {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// --------------------------------------------------
// READ THE CHAPTERS FROM THE HTML
// --------------------------------------------------
function runsOf(el) {
  const runs = [];
  (function walk(node, italic) {
    node.childNodes.forEach(function (n) {
      if (n.nodeType === Node.TEXT_NODE) runs.push({ text: n.textContent, italic: italic });
      else if (n.nodeType === Node.ELEMENT_NODE)
        walk(n, italic || n.tagName === 'EM' || n.tagName === 'I');
    });
  })(el, false);
  return runs;
}

function plain(el) {
  return el.textContent.replace(/\s+/g, ' ').trim();
}

function readModel() {
  const intro = Array.from(source.querySelectorAll('.intro p')).map(plain);
  const chapters = Array.from(source.querySelectorAll('section.chapter')).map(function (s) {
    const blocks = [];
    Array.from(s.children).forEach(function (el) {
      if (el.tagName === 'P') blocks.push({ type: 'p', runs: runsOf(el) });
      else if (el.tagName === 'OL' || el.tagName === 'UL')
        blocks.push({ type: 'list', items: Array.from(el.children).map(runsOf) });
    });
    return { id: s.id, title: plain(s.querySelector('h2')), blocks: blocks };
  });
  const closing = source.querySelector('.closing');
  return { intro: intro, chapters: chapters, closing: closing ? plain(closing) : null };
}

// --------------------------------------------------
// LAYOUT: flow the text onto pages
// --------------------------------------------------
function wordsOf(runs, normal, italic) {
  const words = [];
  let cur = null;
  runs.forEach(function (r) {
    r.text.split(/(\s+)/).forEach(function (part) {
      if (!part) return;
      if (/^\s+$/.test(part)) {
        cur = null;
        return;
      }
      if (!cur) {
        cur = { pieces: [], w: 0 };
        words.push(cur);
      }
      const font = r.italic ? italic : normal;
      const w = measure(font, part);
      cur.pieces.push({ text: part, font: font, w: w });
      cur.w += w;
    });
  });
  return words;
}

function wrap(words, widthAt, space) {
  const lines = [];
  let line = { words: [], w: 0 };
  words.forEach(function (word) {
    const add = line.words.length ? space + word.w : word.w;
    if (line.words.length && line.w + add > widthAt(lines.length)) {
      lines.push(line);
      line = { words: [word], w: word.w };
    } else {
      line.words.push(word);
      line.w += add;
    }
  });
  if (line.words.length) lines.push(line);
  return lines;
}

function wrapPlain(text, font, maxW) {
  return wrap(wordsOf([{ text: text, italic: false }], font, font), function () {
    return maxW;
  }, measure(font, ' ')).map(function (l) {
    return l.words.map(function (w) {
      return w.pieces.map(function (p) {
        return p.text;
      }).join('');
    }).join(' ');
  });
}

function layoutBook(model) {
  const pages = [];
  let page;
  let y;
  const newPage = function (kind) {
    page = { kind: kind, ops: [], links: [] };
    pages.push(page);
    y = M.top;
    return page;
  };
  const fits = function (h) {
    return y + h <= TH - M.bottom;
  };
  const space = measure(F.body, ' ');

  function centered(text, font, color, lineH) {
    wrapPlain(text, font, CONTENT_W).forEach(function (line) {
      page.ops.push({ op: 'text', text: line, font: font, color: color, x: TW / 2, y: y, align: 'center' });
      y += lineH;
    });
  }

  function para(block, opts) {
    const words = wordsOf(block.runs, F.body, F.ital);
    if (!words.length) return;
    let capW = 0;
    let capCh = null;
    if (opts.cap) {
      const first = words[0].pieces[0];
      capCh = first.text.charAt(0);
      first.text = first.text.slice(1);
      first.w = measure(first.font, first.text);
      words[0].w = words[0].pieces.reduce(function (s, p) {
        return s + p.w;
      }, 0);
      capW = measure(F.cap, capCh) + 14;
    }
    const inset = function (i) {
      return (i < 2 && capCh ? capW : 0) + (i === 0 ? opts.indent : 0);
    };
    const lines = wrap(words, function (i) {
      return CONTENT_W - inset(i);
    }, space);
    lines.forEach(function (line, i) {
      if (!fits(LINE)) newPage('cont');
      const x = M.side + inset(i);
      const avail = CONTENT_W - inset(i);
      const gaps = line.words.length - 1;
      let gap = 0;
      if (i < lines.length - 1 && gaps > 0) {
        gap = (avail - line.w) / gaps;
        if (gap > space * 1.8) gap = 0;
      }
      page.ops.push({ op: 'words', x: x, y: y + BASE, words: line.words, space: space, gap: gap });
      if (i === 0 && capCh) page.ops.push({ op: 'cap', ch: capCh, x: M.side - 2, y: y + BASE + LINE });
      y += LINE;
    });
  }

  function lanternList(block) {
    const GAP = 24;
    const items = block.items.map(function (runs) {
      return wrap(wordsOf(runs, F.body, F.ital), function () {
        return CONTENT_W - 52;
      }, space);
    });
    const height = function (lines) {
      return lines.length * LINE + GAP;
    };
    // How many items fit on this page as things stand
    let room = 0;
    let used = 0;
    while (room < items.length && y + used + items[room].length * LINE <= TH - M.bottom) {
      used += height(items[room]);
      room++;
    }
    // A list that won't fit where it starts moves to the next page whole, if
    // it fits there. Only a list too long for any one page is split, and then
    // evenly across the two pages rather than leaving a few stragglers.
    let breakAfter = items.length;
    if (room < items.length) {
      const total = items.reduce(function (sum, lines) {
        return sum + height(lines);
      }, -GAP);
      if (total <= TH - M.bottom - M.top) {
        // Fill a large gap left behind with an engraving, so the page looks
        // finished rather than abandoned
        const left = TH - M.bottom - y;
        if (left >= 180) page.ops.push({ op: 'engraving', cx: TW / 2, cy: y + left / 2 + 4, h: Math.min(left - 40, 430) });
        newPage('cont');
        // On a page of its own, the list sits in the middle of the page
        y = M.top + Math.floor((TH - M.bottom - M.top - total) / 2);
      } else {
        breakAfter = Math.min(room, Math.ceil(items.length / 2));
      }
    }
    items.forEach(function (lines, i) {
      if (i === breakAfter || !fits(lines.length * LINE)) newPage('cont');
      page.ops.push({ op: 'diamond', x: M.side + 18, y: y + BASE - 12 });
      lines.forEach(function (line) {
        page.ops.push({ op: 'words', x: M.side + 52, y: y + BASE, words: line.words, space: space, gap: 0 });
        y += LINE;
      });
      y += GAP;
    });
  }

  // Title page
  newPage('title');
  y = 330;
  page.ops.push({ op: 'spaced', text: 'THE TEACHINGS OF THE CHURCH OF SANTA CLAUS', font: F.kick, color: SOFT, x: TW / 2, y: y, spacing: 5 });
  y = 440;
  centered('The Book of Claus', F.h1, INK, 90);
  page.ops.push({ op: 'ornament', y: y - 10 });
  y += 90;
  model.intro.forEach(function (text) {
    centered(text, F.intro, SOFT, 58);
  });

  // Contents (filled in once the chapters know their page numbers)
  const contents = newPage('contents');

  // Chapters, each on a fresh page
  model.chapters.forEach(function (ch) {
    newPage('chapter');
    ch.page = pages.length - 1;
    y = M.top + 120;
    centered(ch.title, F.h2, INK, 64);
    page.ops.push({ op: 'ornament', y: y - 6, small: true });
    y += 60;
    let first = true;
    ch.blocks.forEach(function (b) {
      if (b.type === 'p') {
        para(b, { cap: first, indent: first ? 0 : 46 });
        first = false;
        y += 4;
      } else {
        y += 12;
        lanternList(b);
        first = true;
      }
    });
  });

  // Closing saying
  if (model.closing) {
    newPage('closing');
    y = 600;
    page.ops.push({ op: 'ornament', y: y });
    y += 110;
    centered(model.closing, F.saying, SOFT, 62);
    page.ops.push({ op: 'ornament', y: y + 10 });
  }

  // Contents, with dotted leaders and page numbers
  page = contents;
  y = 250;
  page.ops.push({ op: 'spaced', text: 'CONTENTS', font: F.kick, color: SOFT, x: TW / 2, y: y, spacing: 6 });
  y = 340;
  const rowH = Math.min(74, Math.floor((TH - M.bottom - y) / Math.max(1, model.chapters.length)));
  model.chapters.forEach(function (ch) {
    const num = String(ch.page + 1);
    const left = M.side + 10;
    const right = TW - M.side - 10;
    const titleW = measure(F.body, ch.title);
    const numW = measure(F.body, num);
    page.ops.push({ op: 'text', text: ch.title, font: F.body, color: INK, x: left, y: y, align: 'left' });
    page.ops.push({ op: 'text', text: num, font: F.body, color: EMBER, x: right, y: y, align: 'right' });
    page.ops.push({ op: 'leader', x1: left + titleW + 14, x2: right - numW - 14, y: y - 6 });
    page.links.push({ x0: left - 10, x1: right + 10, y0: y - 42, y1: y + 16, page: ch.page });
    y += rowH;
  });

  // Page numbers (the title page goes without)
  pages.forEach(function (p, i) {
    if (i > 0) p.ops.push({ op: 'text', text: String(i + 1), font: F.num, color: SOFT, x: TW / 2, y: TH - 78, align: 'center' });
  });

  // Leaves have two sides
  if (pages.length % 2) pages.push({ kind: 'blank', ops: [], links: [] });
  return pages;
}

// --------------------------------------------------
// PAINTING PAGES
// --------------------------------------------------
const LANTERN_PATHS = {
  cap: new Path2D('M7 8.5h10l-2.2-3H9.2z'),
  flame: new Path2D('M12 11.5c2.4 3.2 2.4 6.4 0 8.6-2.4-2.2-2.4-5.4 0-8.6z'),
  base: new Path2D('M6.5 24h11l-1.6 3.2H8.1z'),
};

function drawLantern(ctx, x, y, s, metal, glass, flameColor) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = metal;
  ctx.beginPath();
  ctx.arc(12, 3.2, 2.2, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = metal;
  ctx.fill(LANTERN_PATHS.cap);
  ctx.fill(LANTERN_PATHS.base);
  ctx.fillStyle = glass;
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(6, 8.5, 12, 15.5, 2);
  else ctx.rect(6, 8.5, 12, 15.5);
  ctx.fill();
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.fillStyle = flameColor || '#e0782f';
  ctx.fill(LANTERN_PATHS.flame);
  ctx.restore();
}

// An old-book engraving of a lantern: ink line work with hatched shading,
// an ember flame, and rays of light around it
function drawEngraving(ctx, cx, cy, h) {
  const u = h / 100;
  const ink = '#3a2a1a';
  ctx.save();
  ctx.translate(cx, cy - h / 2);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = ink;

  function hatch(path, spacing) {
    ctx.save();
    ctx.clip(path);
    ctx.lineWidth = 0.35 * u;
    ctx.beginPath();
    for (let d = -60; d < 60; d += spacing) {
      ctx.moveTo((d - 30) * u, 0);
      ctx.lineTo((d + 70) * u, 100 * u);
    }
    ctx.stroke();
    ctx.restore();
  }
  function shape(points) {
    const p = new Path2D();
    points.forEach(function (pt, i) {
      if (i) p.lineTo(pt[0] * u, pt[1] * u);
      else p.moveTo(pt[0] * u, pt[1] * u);
    });
    p.closePath();
    return p;
  }

  // Rays of light, longer and shorter in turn, kept clear of the lantern itself
  ctx.lineWidth = 0.45 * u;
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    const x = Math.cos(a);
    const y = Math.sin(a);
    const inner = 34;
    const outer = i % 2 ? 41 : 47;
    ctx.globalAlpha = i % 2 ? 0.35 : 0.6;
    ctx.beginPath();
    ctx.moveTo(x * inner * u, (50 + y * inner) * u);
    ctx.lineTo(x * outer * u, (50 + y * outer) * u);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  // Ring and cap
  ctx.lineWidth = 0.8 * u;
  ctx.beginPath();
  ctx.arc(0, 6 * u, 4 * u, 0, Math.PI * 2);
  ctx.stroke();
  const cap = shape([[-9, 13], [9, 13], [15, 23], [-15, 23]]);
  hatch(cap, 1.6);
  ctx.stroke(cap);
  const brim = shape([[-17, 23], [17, 23], [17, 26.5], [-17, 26.5]]);
  hatch(brim, 1.1);
  ctx.stroke(brim);

  // Glass and its frame
  const glass = shape([[-13, 26.5], [13, 26.5], [13, 72], [-13, 72]]);
  // A soft shade down the far side of the glass
  ctx.save();
  ctx.clip(shape([[6, 26.5], [13, 26.5], [13, 72], [6, 72]]));
  hatch(glass, 2.2);
  ctx.restore();
  ctx.lineWidth = 0.9 * u;
  ctx.stroke(glass);
  ctx.lineWidth = 0.6 * u;
  ctx.beginPath();
  [-4.5, 4.5].forEach(function (x) {
    ctx.moveTo(x * u, 26.5 * u);
    ctx.lineTo(x * u, 72 * u);
  });
  ctx.moveTo(-13 * u, 49 * u);
  ctx.lineTo(-6.5 * u, 49 * u);
  ctx.moveTo(6.5 * u, 49 * u);
  ctx.lineTo(13 * u, 49 * u);
  ctx.stroke();

  // Flame
  const flame = new Path2D();
  flame.moveTo(0, 41 * u);
  flame.bezierCurveTo(5 * u, 47 * u, 5 * u, 54 * u, 0, 57 * u);
  flame.bezierCurveTo(-5 * u, 54 * u, -5 * u, 47 * u, 0, 41 * u);
  ctx.fillStyle = EMBER;
  ctx.fill(flame);
  ctx.lineWidth = 0.5 * u;
  ctx.stroke(flame);
  const wick = new Path2D();
  wick.moveTo(0, 57 * u);
  wick.lineTo(0, 61 * u);
  ctx.stroke(wick);

  // Base and foot
  const base = shape([[-17, 72], [17, 72], [17, 77], [-17, 77]]);
  hatch(base, 1.1);
  ctx.lineWidth = 0.9 * u;
  ctx.stroke(base);
  const foot = shape([[-13, 77], [13, 77], [15, 82], [-15, 82]]);
  hatch(foot, 1.6);
  ctx.stroke(foot);
  ctx.restore();
}

function drawOrnament(ctx, y, small, color) {
  const half = small ? 110 : 150;
  ctx.strokeStyle = color || 'rgba(122, 86, 40, 0.55)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(TW / 2 - half, y);
  ctx.lineTo(TW / 2 - 30, y);
  ctx.moveTo(TW / 2 + 30, y);
  ctx.lineTo(TW / 2 + half, y);
  ctx.stroke();
  drawLantern(ctx, TW / 2 - 18, y - 24, 1.5, '#3a2a1a', '#f1c56a');
}

const paperCache = {};
function paper(spineLeft) {
  const key = spineLeft ? 'L' : 'R';
  if (paperCache[key]) return paperCache[key];
  const c = document.createElement('canvas');
  c.width = TW;
  c.height = TH;
  const ctx = c.getContext('2d');
  const cx = spineLeft ? TW * 0.56 : TW * 0.44;
  const g = ctx.createRadialGradient(cx, TH * 0.42, 40, cx, TH * 0.42, TW * 1.0);
  g.addColorStop(0, '#f6ebd2');
  g.addColorStop(0.6, '#ecdcb8');
  g.addColorStop(1, '#dcc394');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, TW, TH);
  // Fibres and specks
  const rand = seeded(spineLeft ? 7 : 11);
  for (let i = 0; i < 14000; i++) {
    const dark = rand() < 0.6;
    ctx.fillStyle = dark ? 'rgba(90, 60, 25,' + (0.03 + rand() * 0.06) + ')' : 'rgba(255, 250, 235,' + (0.05 + rand() * 0.08) + ')';
    ctx.fillRect(rand() * TW, rand() * TH, 1 + rand() * 2.5, 1 + rand() * 1.2);
  }
  // A few age spots
  for (let i = 0; i < 9; i++) {
    const x = rand() * TW;
    const y = rand() * TH;
    const r = 20 + rand() * 70;
    const s = ctx.createRadialGradient(x, y, 0, x, y, r);
    s.addColorStop(0, 'rgba(150, 100, 40, 0.07)');
    s.addColorStop(1, 'rgba(150, 100, 40, 0)');
    ctx.fillStyle = s;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  // Shadow into the spine, and a darker outer edge
  const gx = spineLeft ? 0 : TW;
  const gutter = ctx.createLinearGradient(gx, 0, spineLeft ? 130 : TW - 130, 0);
  gutter.addColorStop(0, 'rgba(60, 38, 12, 0.42)');
  gutter.addColorStop(0.35, 'rgba(60, 38, 12, 0.12)');
  gutter.addColorStop(1, 'rgba(60, 38, 12, 0)');
  ctx.fillStyle = gutter;
  ctx.fillRect(0, 0, TW, TH);
  const ox = spineLeft ? TW : 0;
  const outer = ctx.createLinearGradient(ox, 0, spineLeft ? TW - 40 : 40, 0);
  outer.addColorStop(0, 'rgba(110, 75, 30, 0.22)');
  outer.addColorStop(1, 'rgba(110, 75, 30, 0)');
  ctx.fillStyle = outer;
  ctx.fillRect(0, 0, TW, TH);
  paperCache[key] = c;
  return c;
}

function paintPage(page, spineLeft) {
  const c = document.createElement('canvas');
  c.width = TW;
  c.height = TH;
  const ctx = c.getContext('2d');
  ctx.drawImage(paper(spineLeft), 0, 0);
  ctx.textBaseline = 'alphabetic';
  page.ops.forEach(function (op) {
    if (op.op === 'words') {
      ctx.fillStyle = INK;
      ctx.textAlign = 'left';
      let x = op.x;
      op.words.forEach(function (w) {
        w.pieces.forEach(function (p) {
          ctx.font = p.font;
          ctx.fillText(p.text, x, op.y);
          x += p.w;
        });
        x += op.space + op.gap;
      });
    } else if (op.op === 'text') {
      ctx.font = op.font;
      ctx.fillStyle = op.color;
      ctx.textAlign = op.align;
      ctx.fillText(op.text, op.x, op.y);
    } else if (op.op === 'spaced') {
      ctx.font = op.font;
      ctx.fillStyle = op.color;
      ctx.textAlign = 'left';
      const chars = op.text.split('');
      const total = chars.reduce(function (s, ch) {
        return s + measure(op.font, ch) + op.spacing;
      }, -op.spacing);
      let x = op.x - total / 2;
      chars.forEach(function (ch) {
        ctx.fillText(ch, x, op.y);
        x += measure(op.font, ch) + op.spacing;
      });
    } else if (op.op === 'cap') {
      ctx.font = F.cap;
      ctx.fillStyle = EMBER;
      ctx.textAlign = 'left';
      ctx.fillText(op.ch, op.x, op.y);
    } else if (op.op === 'ornament') {
      drawOrnament(ctx, op.y, op.small);
    } else if (op.op === 'engraving') {
      drawEngraving(ctx, op.cx, op.cy, op.h);
    } else if (op.op === 'diamond') {
      ctx.fillStyle = EMBER;
      ctx.beginPath();
      ctx.moveTo(op.x, op.y - 12);
      ctx.lineTo(op.x + 9, op.y);
      ctx.lineTo(op.x, op.y + 12);
      ctx.lineTo(op.x - 9, op.y);
      ctx.closePath();
      ctx.fill();
    } else if (op.op === 'leader') {
      ctx.fillStyle = 'rgba(106, 86, 64, 0.6)';
      for (let x = op.x1; x < op.x2; x += 14) ctx.fillRect(x, op.y, 3, 3);
    }
  });
  return c;
}

function leather(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(w * 0.5, h * 0.42, 30, w * 0.5, h * 0.42, w * 0.95);
  g.addColorStop(0, '#6a2218');
  g.addColorStop(1, '#3a110c');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  const rand = seeded(3);
  for (let i = 0; i < 26000; i++) {
    ctx.fillStyle = rand() < 0.5 ? 'rgba(0,0,0,' + rand() * 0.18 + ')' : 'rgba(255,190,150,' + rand() * 0.05 + ')';
    ctx.fillRect(rand() * w, rand() * h, 1 + rand() * 3, 1 + rand() * 3);
  }
  return c;
}

// The gold-stamped parts of the cover: border, lantern emblem, and title
function coverGoldShapes(ctx, w, h, color) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 7;
  ctx.strokeRect(44, 44, w - 88, h - 88);
  ctx.lineWidth = 2.5;
  ctx.strokeRect(64, 64, w - 128, h - 128);
  [[64, 64], [w - 64, 64], [64, h - 64], [w - 64, h - 64]].forEach(function (pt) {
    ctx.beginPath();
    ctx.moveTo(pt[0], pt[1] - 16);
    ctx.lineTo(pt[0] + 12, pt[1]);
    ctx.lineTo(pt[0], pt[1] + 16);
    ctx.lineTo(pt[0] - 12, pt[1]);
    ctx.closePath();
    ctx.fill();
  });
  // An outlined lantern: gold frame and flame, leather showing through the glass
  drawLantern(ctx, w / 2 - 54, h * 0.2, 4.5, color, 'rgba(0, 0, 0, 0)', color);
  ctx.textAlign = 'center';
  ctx.font = F.coverTitle;
  ctx.fillText('The Book', w / 2, h * 0.56);
  ctx.fillText('of Claus', w / 2, h * 0.56 + 124);
  ctx.restore();
}

// The gold shapes on their own layer, filled however `paint` likes, with the
// same specks of wear rubbed out of every layer so the maps line up
function goldLayer(w, h, paint) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  coverGoldShapes(ctx, w, h, '#fff');
  ctx.globalCompositeOperation = 'source-in';
  paint(ctx);
  ctx.globalCompositeOperation = 'destination-out';
  const rand = seeded(19);
  for (let i = 0; i < 3200; i++) {
    ctx.fillStyle = 'rgba(0, 0, 0,' + (0.25 + rand() * 0.6) + ')';
    ctx.fillRect(rand() * w, rand() * h, 1 + rand() * 2.5, 1 + rand() * 2.5);
  }
  return c;
}

function coverMaps(w, h) {
  // Colour: leather with worn gold leaf
  const color = leather(w, h);
  color.getContext('2d').drawImage(
    goldLayer(w, h, function (ctx) {
      const g = ctx.createLinearGradient(0, 0, w, h);
      g.addColorStop(0, '#ecc86e');
      g.addColorStop(0.5, '#c4943c');
      g.addColorStop(1, '#e4bb5e');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    }),
    0,
    0
  );

  // Roughness in green and metalness in blue, which is how three.js reads them:
  // the leather is soft and dull, the gold smooth and metallic
  const orm = document.createElement('canvas');
  orm.width = w;
  orm.height = h;
  const octx = orm.getContext('2d');
  octx.fillStyle = 'rgb(0, 160, 10)';
  octx.fillRect(0, 0, w, h);
  octx.drawImage(
    goldLayer(w, h, function (ctx) {
      ctx.fillStyle = 'rgb(0, 82, 245)';
      ctx.fillRect(0, 0, w, h);
    }),
    0,
    0
  );

  // Height: the gold is pressed down into a grainy leather (debossed), the way
  // titles were stamped into old bindings
  const bump = document.createElement('canvas');
  bump.width = w;
  bump.height = h;
  const bctx = bump.getContext('2d');
  bctx.fillStyle = 'rgb(170, 170, 170)';
  bctx.fillRect(0, 0, w, h);
  const rand = seeded(23);
  for (let i = 0; i < 30000; i++) {
    bctx.fillStyle = 'rgba(255, 255, 255,' + rand() * 0.12 + ')';
    bctx.fillRect(rand() * w, rand() * h, 1 + rand() * 2, 1 + rand() * 2);
  }
  const pressed = goldLayer(w, h, function (ctx) {
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, w, h);
  });
  bctx.filter = 'blur(2.5px)';
  bctx.drawImage(pressed, 0, 0);
  bctx.filter = 'none';
  bctx.globalAlpha = 0.5;
  bctx.drawImage(pressed, 0, 0);
  bctx.globalAlpha = 1;

  return { color: color, orm: orm, bump: bump };
}

function endpaper(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#1a2a38';
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = 'rgba(216, 176, 98, 0.28)';
  ctx.lineWidth = 2;
  for (let y = 0; y < h + 60; y += 60) {
    for (let x = (y / 60) % 2 ? 30 : 0; x < w + 60; x += 60) {
      ctx.beginPath();
      ctx.moveTo(x, y - 14);
      ctx.lineTo(x + 10, y);
      ctx.lineTo(x, y + 14);
      ctx.lineTo(x - 10, y);
      ctx.closePath();
      ctx.stroke();
    }
  }
  return c;
}

function wood() {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 1024;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#2b1a0f';
  ctx.fillRect(0, 0, 1024, 1024);
  const rand = seeded(5);
  for (let i = 0; i < 420; i++) {
    const y = rand() * 1024;
    ctx.strokeStyle = rand() < 0.5 ? 'rgba(15, 8, 3,' + (0.2 + rand() * 0.4) + ')' : 'rgba(90, 58, 32,' + (0.1 + rand() * 0.25) + ')';
    ctx.lineWidth = 0.6 + rand() * 2.6;
    ctx.beginPath();
    ctx.moveTo(0, y);
    for (let x = 0; x <= 1024; x += 64) ctx.lineTo(x, y + Math.sin(x / 140 + i) * 6 + (rand() - 0.5) * 3);
    ctx.stroke();
  }
  // Plank seams
  ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
  for (let y = 0; y < 1024; y += 256) ctx.fillRect(0, y, 1024, 3);
  return c;
}

function pageEdges() {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#ead9b3';
  ctx.fillRect(0, 0, 64, 64);
  for (let y = 0; y < 64; y += 2) {
    ctx.fillStyle = 'rgba(120, 90, 50,' + (0.06 + (y % 6 === 0 ? 0.12 : 0)) + ')';
    ctx.fillRect(0, y, 64, 1);
  }
  return c;
}

// --------------------------------------------------
// THE SCENE
// --------------------------------------------------
async function start() {
  if (!source || !area) return fallBack();
  const probe = document.createElement('canvas');
  if (!(probe.getContext('webgl2') || probe.getContext('webgl'))) return fallBack();

  await Promise.all([
    document.fonts.load(F.body),
    document.fonts.load(F.ital),
    document.fonts.load(F.h2),
    document.fonts.load(F.kick),
  ]);
  if (!root.classList.contains('js-book')) return; // the page already gave up waiting

  const model = readModel();
  const pages = layoutBook(model);
  const LEAVES = pages.length / 2;
  const chapterPage = {};
  model.chapters.forEach(function (ch) {
    chapterPage[ch.id] = ch.page;
  });

  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.2;
  area.appendChild(renderer.domElement);
  const maxAniso = renderer.capabilities.getMaxAnisotropy();

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x020203);
  scene.fog = new THREE.FogExp2(0x020203, 0.07);

  // Nothing is ever closer than ~2 units, so a far-off near plane keeps depth
  // precision for the book, where page and page block sit a hair apart
  const camera = new THREE.PerspectiveCamera(30, 1, 0.5, 30);

  // Barely any light except the lantern
  scene.add(new THREE.HemisphereLight(0x223344, 0x0a0604, 0.05));

  function canvasTexture(canvas, mirror) {
    const t = new THREE.CanvasTexture(canvas);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = maxAniso;
    if (mirror) {
      t.wrapS = THREE.RepeatWrapping;
      t.repeat.x = -1;
      t.offset.x = 1;
    }
    return t;
  }

  // Table
  const woodTex = canvasTexture(wood());
  woodTex.wrapS = woodTex.wrapT = THREE.RepeatWrapping;
  woodTex.repeat.set(3, 3);
  const table = new THREE.Mesh(
    new THREE.PlaneGeometry(14, 14),
    new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.78, metalness: 0 })
  );
  table.rotation.x = -Math.PI / 2;
  table.receiveShadow = true;
  scene.add(table);

  // Covers
  const BOARD_T = 0.026;
  const OVER = 0.03;
  const COVER_W = PAGE_W + OVER;
  const COVER_H = PAGE_H + OVER * 2;
  // A faint warm room for metal to reflect, so gold reads as gold between glints
  const envCanvas = document.createElement('canvas');
  envCanvas.width = 256;
  envCanvas.height = 128;
  const ectx = envCanvas.getContext('2d');
  ectx.fillStyle = '#060403';
  ectx.fillRect(0, 0, 256, 128);
  // Warm light falling on the room from above, for anything facing up
  const sky = ectx.createLinearGradient(0, 0, 0, 40);
  sky.addColorStop(0, 'rgba(255, 175, 90, 0.45)');
  sky.addColorStop(1, 'rgba(255, 175, 90, 0)');
  ectx.fillStyle = sky;
  ectx.fillRect(0, 0, 256, 40);
  [[70, 52, 38, 'rgba(255, 170, 80, 0.9)'], [190, 40, 60, 'rgba(120, 70, 30, 0.35)']].forEach(function (b) {
    const g = ectx.createRadialGradient(b[0], b[1], 0, b[0], b[1], b[2]);
    g.addColorStop(0, b[3]);
    g.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ectx.fillStyle = g;
    ectx.fillRect(0, 0, 256, 128);
  });
  const envTex = new THREE.CanvasTexture(envCanvas);
  envTex.mapping = THREE.EquirectangularReflectionMapping;
  envTex.colorSpace = THREE.SRGBColorSpace;
  const pmrem = new THREE.PMREMGenerator(renderer);
  const roomEnv = pmrem.fromEquirectangular(envTex).texture;
  envTex.dispose();
  pmrem.dispose();

  function dataTexture(canvas) {
    const t = new THREE.CanvasTexture(canvas);
    t.anisotropy = maxAniso;
    return t;
  }

  const leatherTex = canvasTexture(leather(256, 256));
  // A touch of glow so the cover's edges facing away from the lantern aren't pure black
  const leatherMat = new THREE.MeshStandardMaterial({ map: leatherTex, emissiveMap: leatherTex, emissive: 0x3a2018, roughness: 0.62, metalness: 0.05 });
  const endTex = canvasTexture(endpaper(512, Math.round(512 * COVER_H / COVER_W)));
  const coverTex = coverMaps(1024, Math.round((1024 * COVER_H) / COVER_W));
  const coverOrm = dataTexture(coverTex.orm);

  function flatPlane(w, h) {
    const g = new THREE.PlaneGeometry(w, h);
    g.rotateX(-Math.PI / 2);
    g.translate(w / 2, 0, 0);
    return g;
  }

  // Back cover, lying under the right-hand pages
  const backBoard = new THREE.Mesh(new THREE.BoxGeometry(COVER_W, BOARD_T, COVER_H), leatherMat);
  backBoard.position.set(COVER_W / 2, BOARD_T / 2, 0);
  backBoard.castShadow = backBoard.receiveShadow = true;
  scene.add(backBoard);
  // The lining paper runs from the hinge and stops short of the cover's edges,
  // leaving a border of leather where the cover overhangs the pages
  const LINING_W = PAGE_W - 0.012;
  const LINING_H = PAGE_H - 0.012;
  const backInside = new THREE.Mesh(flatPlane(LINING_W, LINING_H), new THREE.MeshStandardMaterial({ map: endTex, roughness: 0.85 }));
  backInside.position.set(0, BOARD_T + 0.0006, 0);
  backInside.receiveShadow = true;
  scene.add(backInside);

  // Spine
  const spine = new THREE.Mesh(new THREE.BoxGeometry(0.04, BOARD_T, COVER_H), leatherMat);
  spine.castShadow = spine.receiveShadow = true;
  scene.add(spine);

  // Front cover: a stiff leaf hinged at the spine
  const cover = new THREE.Group();
  const coverBox = new THREE.Mesh(new THREE.BoxGeometry(COVER_W, BOARD_T, COVER_H), leatherMat);
  coverBox.position.x = COVER_W / 2;
  coverBox.castShadow = coverBox.receiveShadow = true;
  const coverOut = new THREE.Mesh(
    flatPlane(COVER_W, COVER_H),
    new THREE.MeshStandardMaterial({
      map: canvasTexture(coverTex.color),
      roughnessMap: coverOrm,
      metalnessMap: coverOrm,
      roughness: 1,
      metalness: 1,
      bumpMap: dataTexture(coverTex.bump),
      bumpScale: 3,
      envMap: roomEnv,
      envMapIntensity: 1.2,
    })
  );
  coverOut.position.y = BOARD_T / 2 + 0.0006;
  const coverIn = new THREE.Mesh(
    flatPlane(LINING_W, LINING_H),
    new THREE.MeshStandardMaterial({ map: canvasTexture(endpaper(512, Math.round(512 * COVER_H / COVER_W)), true), roughness: 0.85, side: THREE.BackSide })
  );
  coverIn.position.set(0, -BOARD_T / 2 - 0.0006, 0);
  cover.add(coverBox, coverOut, coverIn);
  scene.add(cover);

  // Stacks of pages under the top leaves
  const EPS = 0.0045;
  const LOFT = 0.01;
  const GUTTER = 0.26; // how much of the page's width curves into the spine
  const SPINE_Y = BOARD_T + 0.0012;
  const edgeTex = canvasTexture(pageEdges());
  edgeTex.wrapS = edgeTex.wrapT = THREE.RepeatWrapping;
  // Same faint glow as the pages, so the edges of the page block don't go black
  // Both sides of each face are drawn, so the block's faces light correctly
  // whichever way round they were built
  const edgeMat = new THREE.MeshStandardMaterial({ map: edgeTex, emissiveMap: edgeTex, emissive: 0x4a3420, roughness: 0.9, side: THREE.DoubleSide });
  const paperTop = new THREE.MeshStandardMaterial({ color: 0xe6d3ab, emissive: 0x2a1a0c, roughness: 0.92, side: THREE.DoubleSide });
  const slabR = new THREE.Mesh(new THREE.BufferGeometry(), [edgeMat, paperTop]);
  const slabL = new THREE.Mesh(new THREE.BufferGeometry(), [edgeMat, paperTop]);
  slabR.userData.height = slabL.userData.height = -1;
  // The blocks sit under the pages, so they only receive shadows; casting them
  // would draw a thin shadow line up through the paper where each block starts
  slabR.receiveShadow = slabL.receiveShadow = true;
  scene.add(slabR, slabL);

  // --------------------------------------------------
  // LEAVES
  // --------------------------------------------------
  const SEG_X = 64;
  const SEG_Y = 10;
  const BEND = 1.25;
  const pageTextures = new Map();

  function pageTexture(index, spineLeft) {
    const key = index + (spineLeft ? 'f' : 'b');
    if (!pageTextures.has(key)) pageTextures.set(key, canvasTexture(paintPage(pages[index], spineLeft), !spineLeft));
    return pageTextures.get(key);
  }

  const leaves = [];
  for (let j = 0; j < LEAVES; j++) leaves.push({ index: j, p: 0, target: 0, mesh: null });

  function buildLeaf(leaf) {
    const geo = new THREE.PlaneGeometry(PAGE_W, PAGE_H, SEG_X, SEG_Y);
    geo.rotateX(-Math.PI / 2);
    geo.translate(PAGE_W / 2, 0, 0);
    // A faint glow of their own stands in for light bouncing around the room and
    // shining through the paper, so a page facing away from the lantern isn't black
    const paperMat = function (tex, side) {
      return new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: 0x2a1a0c, roughness: 0.92, side: side });
    };
    const front = new THREE.Mesh(geo, paperMat(pageTexture(leaf.index * 2, true), THREE.FrontSide));
    const back = new THREE.Mesh(geo, paperMat(pageTexture(leaf.index * 2 + 1, false), THREE.BackSide));
    // The front face alone casts the page's shadow (three draws it from the
    // far side); letting the back face cast too would shadow its own page
    front.castShadow = true;
    front.receiveShadow = back.receiveShadow = true;
    front.userData.leaf = back.userData.leaf = leaf;
    front.userData.side = 'front';
    back.userData.side = 'back';
    const group = new THREE.Group();
    group.add(front, back);
    scene.add(group);
    leaf.mesh = group;
    leaf.geo = geo;
    leaf.front = front;
    leaf.back = back;
    leaf.lastP = null;
  }

  function dropLeaf(leaf) {
    if (!leaf.mesh) return;
    scene.remove(leaf.mesh);
    leaf.geo.dispose();
    leaf.front.material.dispose();
    leaf.back.material.dispose();
    leaf.mesh = null;
  }

  function restY(leaf, side) {
    // Higher leaves sit on top; the stacks are built from EPS-thin sheets.
    // LOFT lifts every page a little, so even the top one curves into the spine
    return BOARD_T + LOFT + (side === 'right' ? (LEAVES - leaf.index) * EPS : (leaf.index + 1) * EPS);
  }

  // Every page is bound at the bottom of the spine and curves up out of the
  // gutter to its place in the stack, then lies flat. The thicker a side,
  // the steeper the curve.
  function gutterShape(u) {
    return u < GUTTER ? Math.pow(1 - u / GUTTER, 2) : 0;
  }

  const gutterAngles = new Map();
  function gutterAngle(rise) {
    // The angle at the spine that climbs exactly `rise` before the page goes
    // flat, found the same way shapeLeaf walks along the page
    const key = rise.toFixed(5);
    if (gutterAngles.has(key)) return gutterAngles.get(key);
    const du = PAGE_W / SEG_X;
    let lo = 0;
    let hi = 1.5;
    for (let n = 0; n < 30; n++) {
      const mid = (lo + hi) / 2;
      let climb = 0;
      for (let ix = 0; ix < SEG_X; ix++) climb += Math.sin(mid * gutterShape((ix + 0.5) / SEG_X)) * du;
      if (climb < rise) lo = mid;
      else hi = mid;
    }
    gutterAngles.set(key, lo);
    return lo;
  }

  // Bend the sheet: it pivots at the spine, and its far edge leads,
  // more so at the corner nearest the reader
  function shapeLeaf(leaf) {
    const p = leaf.p;
    if (leaf.lastP === p) return;
    leaf.lastP = p;
    const pos = leaf.geo.attributes.position;
    const theta = Math.PI * p;
    const curl = BEND * Math.sin(Math.PI * p);
    const lift = Math.sin(Math.PI * p) * 0.012;
    const y0 = SPINE_Y + lift;
    // Curve out of the gutter on whichever side the page is on, blending across as it turns
    const gutter = gutterAngle(restY(leaf, 'right') - SPINE_Y) * (1 - p) - gutterAngle(restY(leaf, 'left') - SPINE_Y) * p;
    const du = PAGE_W / SEG_X;
    for (let iy = 0; iy <= SEG_Y; iy++) {
      const z = -PAGE_H / 2 + (iy / SEG_Y) * PAGE_H;
      const lead = 1 + 0.4 * (iy / SEG_Y);
      let x = 0;
      let y = y0;
      for (let ix = 0; ix <= SEG_X; ix++) {
        const i = iy * (SEG_X + 1) + ix;
        pos.setXYZ(i, x, y, z);
        const u = (ix + 0.5) / SEG_X;
        let a = theta + curl * lead * Math.pow(u, 1.4) + gutter * gutterShape(u);
        a = Math.max(0, Math.min(Math.PI, a));
        x += Math.cos(a) * du;
        y += Math.sin(a) * du;
      }
    }
    pos.needsUpdate = true;
    leaf.geo.computeVertexNormals();
    leaf.geo.computeBoundingSphere();
  }

  // A block of page edges whose top follows the same curve out of the gutter
  // as the pages lying on it, so the edges run all the way into the spine.
  // dir is 1 for the right-hand block and -1 for the left.
  function shapeBlock(mesh, height, dir) {
    if (Math.abs(mesh.userData.height - height) < 1e-6) return;
    mesh.userData.height = height;
    const base = BOARD_T + 0.0002;
    const g = gutterAngle(Math.max(BOARD_T + height - base, 0));
    const du = PAGE_W / SEG_X;
    const profile = [];
    let x = 0;
    let y = base;
    for (let ix = 0; ix <= SEG_X; ix++) {
      profile.push([dir * x, y]);
      const a = g * gutterShape((ix + 0.5) / SEG_X);
      x += Math.cos(a) * du;
      y += Math.sin(a) * du;
    }
    const z0 = -(PAGE_H - 0.001) / 2;
    const z1 = -z0;
    const pos = [];
    const uv = [];
    const quad = function (a, b, c, d, ua, ub, uc, ud) {
      pos.push(...a, ...b, ...c, ...a, ...c, ...d);
      uv.push(...ua, ...ub, ...uc, ...ua, ...uc, ...ud);
    };
    const stripes = function (px, py) {
      return [Math.abs(px) / PAGE_W, (py - BOARD_T) * 60];
    };
    // Head and tail of the block: striped page edges, from the board up to the curve
    [z1, z0].forEach(function (z) {
      for (let i = 0; i < SEG_X; i++) {
        const p = profile[i];
        const q = profile[i + 1];
        quad([p[0], BOARD_T, z], [q[0], BOARD_T, z], [q[0], q[1], z], [p[0], p[1], z], stripes(p[0], BOARD_T), stripes(q[0], BOARD_T), stripes(q[0], q[1]), stripes(p[0], p[1]));
      }
    });
    // Fore edge, opposite the spine
    const e = profile[SEG_X];
    quad([e[0], BOARD_T, z1], [e[0], BOARD_T, z0], [e[0], e[1], z0], [e[0], e[1], z1], [0, 0], [1, 0], [1, (e[1] - BOARD_T) * 60], [0, (e[1] - BOARD_T) * 60]);
    const sideCount = pos.length / 3;
    // Top: plain paper, following the curve
    for (let i = 0; i < SEG_X; i++) {
      const p = profile[i];
      const q = profile[i + 1];
      quad([p[0], p[1], z1], [q[0], q[1], z1], [q[0], q[1], z0], [p[0], p[1], z0], [0, 0], [1, 0], [1, 1], [0, 1]);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.addGroup(0, sideCount, 0);
    geo.addGroup(sideCount, pos.length / 3 - sideCount, 1);
    geo.computeVertexNormals();
    mesh.geometry.dispose();
    mesh.geometry = geo;
  }

  // --------------------------------------------------
  // STATE
  // --------------------------------------------------
  const state = {
    cover: { p: 0, target: 0 },
    side: 'right', // which page a phone is looking at
    anims: [],
  };

  function turned() {
    // How many leaves are (or are about to be) on the left
    let k = 0;
    while (k < LEAVES && leaves[k].target === 1) k++;
    return k;
  }

  function isOpen() {
    return state.cover.target === 1;
  }

  function animate(obj, to, duration, delay) {
    obj.target = to;
    state.anims = state.anims.filter(function (a) {
      return a.obj !== obj;
    });
    state.anims.push({ obj: obj, from: obj.p, to: to, start: performance.now() + (delay || 0), dur: reduceMotion ? 250 : duration });
  }

  function ease(t) {
    return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  }

  function portrait() {
    return window.innerWidth / window.innerHeight < 0.95;
  }

  function next() {
    if (!isOpen()) {
      animate(state.cover, 1, 1100);
      state.side = 'right';
      return;
    }
    const k = turned();
    if (portrait() && state.side === 'left') {
      state.side = 'right';
      return;
    }
    if (k < LEAVES) {
      animate(leaves[k], 1, 950);
      state.side = 'left';
    }
  }

  function prev() {
    const k = turned();
    if (portrait() && state.side === 'right' && k > 0) {
      state.side = 'left';
      return;
    }
    if (k > 0) {
      animate(leaves[k - 1], 0, 950);
      state.side = 'right';
      return;
    }
    if (isOpen()) animate(state.cover, 0, 1100);
  }

  function goToPage(pageIndex, instant) {
    if (!isOpen()) {
      if (instant) {
        state.cover.p = state.cover.target = 1;
      } else {
        animate(state.cover, 1, 900);
      }
    }
    const k = pageIndex % 2 === 0 ? pageIndex / 2 : (pageIndex + 1) / 2;
    const now = turned();
    let n = 0;
    if (k > now) {
      for (let j = now; j < k; j++) {
        if (instant) leaves[j].p = leaves[j].target = 1;
        else animate(leaves[j], 1, 700, n++ * 140);
      }
    } else {
      for (let j = now - 1; j >= k; j--) {
        if (instant) leaves[j].p = leaves[j].target = 0;
        else animate(leaves[j], 0, 700, n++ * 140);
      }
    }
    state.side = pageIndex % 2 === 0 ? 'right' : 'left';
  }

  function updateLabel() {
    const k = turned();
    prevButton.disabled = !isOpen();
    nextButton.disabled = isOpen() && k >= LEAVES && (!portrait() || state.side === 'right');
    if (!isOpen()) pageLabel.textContent = 'The Book of Claus';
    else if (k >= LEAVES) pageLabel.textContent = 'The End';
    else if (portrait()) {
      const index = state.side === 'left' && k > 0 ? 2 * k - 1 : 2 * k;
      pageLabel.textContent = index === 0 ? 'Title page' : 'Page ' + (index + 1);
    } else if (k === 0) pageLabel.textContent = 'Title page';
    else pageLabel.textContent = 'Pages ' + 2 * k + '–' + (2 * k + 1);
  }

  // --------------------------------------------------
  // THE LANTERN
  // --------------------------------------------------
  const lantern = new THREE.Group();
  // Gilded brass
  const metal = new THREE.MeshStandardMaterial({ color: 0xc09040, roughness: 0.34, metalness: 1, envMap: roomEnv, envMapIntensity: 1.1 });
  const lBase = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.11, 0.035, 24), metal);
  lBase.position.y = 0.0175;
  const lGlass = new THREE.Mesh(
    new THREE.CylinderGeometry(0.075, 0.075, 0.2, 24, 1, true),
    new THREE.MeshStandardMaterial({ color: 0xffd9a0, emissive: 0xffa040, emissiveIntensity: 0.35, transparent: true, opacity: 0.28, roughness: 0.1, side: THREE.DoubleSide })
  );
  lGlass.position.y = 0.135;
  const lCap = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.075, 24), metal);
  lCap.position.y = 0.272;
  const lRing = new THREE.Mesh(new THREE.TorusGeometry(0.028, 0.006, 8, 24), metal);
  lRing.position.y = 0.335;
  lantern.add(lBase, lGlass, lCap, lRing);
  for (let i = 0; i < 4; i++) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.2, 0.008), metal);
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    post.position.set(Math.cos(a) * 0.078, 0.135, Math.sin(a) * 0.078);
    lantern.add(post);
  }
  const flame = new THREE.Mesh(new THREE.SphereGeometry(0.016, 12, 12), new THREE.MeshBasicMaterial({ color: 0xffd27a }));
  flame.scale.set(1, 2.3, 1);
  flame.position.y = 0.12;
  lantern.add(flame);
  const glowCanvas = document.createElement('canvas');
  glowCanvas.width = glowCanvas.height = 128;
  const gctx = glowCanvas.getContext('2d');
  const gg = gctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  gg.addColorStop(0, 'rgba(255, 210, 140, 1)');
  gg.addColorStop(0.25, 'rgba(255, 160, 70, 0.45)');
  gg.addColorStop(1, 'rgba(255, 120, 40, 0)');
  gctx.fillStyle = gg;
  gctx.fillRect(0, 0, 128, 128);
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(glowCanvas), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
  glow.scale.set(0.42, 0.42, 1);
  glow.position.y = 0.13;
  lantern.add(glow);
  // Only the solid base casts a shadow; the thin posts would throw spokes across the table
  lBase.castShadow = true;
  scene.add(lantern);

  const LIGHT = 10;
  const light = new THREE.PointLight(0xffa24d, LIGHT, 0, 2);
  light.castShadow = true;
  light.shadow.mapSize.set(1024, 1024);
  light.shadow.bias = -0.002;
  light.shadow.normalBias = 0.02;
  light.shadow.camera.near = 0.02;
  light.shadow.camera.far = 8;
  scene.add(light);

  // The reader's own glow, following the cursor or finger
  const reading = new THREE.PointLight(0xffc68f, 0, 3, 2);
  scene.add(reading);

  // --------------------------------------------------
  // CAMERA
  // --------------------------------------------------
  const TILT = THREE.MathUtils.degToRad(32);
  const cam = { x: 0.55, dist: 4, ready: false };

  function placeLantern() {
    if (portrait()) lantern.position.set(-0.32, 0, -PAGE_H / 2 - 0.42);
    else lantern.position.set(-PAGE_W - 0.42, 0, -0.62);
  }

  function cameraGoal() {
    const aspect = window.innerWidth / window.innerHeight;
    const vfov = THREE.MathUtils.degToRad(camera.fov);
    const hfov = 2 * Math.atan(Math.tan(vfov / 2) * aspect);
    let x;
    let needW;
    let needH;
    if (portrait()) {
      x = !isOpen() ? PAGE_W / 2 + 0.01 : state.side === 'left' ? -PAGE_W / 2 : PAGE_W / 2;
      needW = PAGE_W + 0.1;
      needH = PAGE_H + 0.34;
    } else {
      // Same view closed or open, so the lantern is always in the scene
      x = 0;
      needW = 2 * PAGE_W + 0.36;
      needH = PAGE_H + 0.42;
    }
    const byH = needH / 2 / Math.tan(vfov / 2);
    const byW = needW / 2 / Math.tan(hfov / 2);
    return { x: x, dist: Math.max(byH, byW) * 1.02 };
  }

  function resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    renderer.setSize(w, h);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    placeLantern();
  }
  window.addEventListener('resize', resize);
  resize();

  // --------------------------------------------------
  // INPUT
  // --------------------------------------------------
  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const tablePlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.05);
  let pointer = null;
  let drag = null;

  function toNdc(e) {
    const r = renderer.domElement.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
  }

  function onPlane(e) {
    toNdc(e);
    const hit = new THREE.Vector3();
    return raycaster.ray.intersectPlane(tablePlane, hit) ? hit : null;
  }

  // Was a link on the page tapped? (The contents page has some.)
  function linkAt(e) {
    toNdc(e);
    const targets = [];
    leaves.forEach(function (l) {
      if (l.mesh) targets.push(l.front, l.back);
    });
    const hit = raycaster.intersectObjects(targets, false)[0];
    if (!hit || !hit.uv) return null;
    const leaf = hit.object.userData.leaf;
    const front = hit.object.userData.side === 'front';
    const index = leaf.index * 2 + (front ? 0 : 1);
    const px = (front ? hit.uv.x : 1 - hit.uv.x) * TW;
    const py = (1 - hit.uv.y) * TH;
    const link = (pages[index].links || []).find(function (l) {
      return px >= l.x0 && px <= l.x1 && py >= l.y0 && py <= l.y1;
    });
    return link || null;
  }

  const el = renderer.domElement;
  el.style.touchAction = 'none';

  el.addEventListener('pointerdown', function (e) {
    const hit = onPlane(e);
    pointer = hit;
    drag = { x: e.clientX, y: e.clientY, t: performance.now(), hit: hit, leaf: null, moved: false };
    el.setPointerCapture(e.pointerId);
  });

  el.addEventListener('pointermove', function (e) {
    const hit = onPlane(e);
    pointer = hit;
    if (!drag) return;
    if (!drag.moved && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 8) {
      drag.moved = true;
      // Grab the page under the finger
      if (isOpen() && drag.hit) {
        const k = turned();
        if (drag.hit.x > 0 && k < LEAVES) drag.leaf = leaves[k];
        else if (drag.hit.x < 0 && k > 0) drag.leaf = leaves[k - 1];
        if (drag.leaf) {
          drag.startP = drag.leaf.target;
          state.anims = state.anims.filter(function (a) {
            return a.obj !== drag.leaf;
          });
          if (!drag.leaf.mesh) buildLeaf(drag.leaf);
        }
      }
    }
    if (drag.leaf && hit) {
      const p = Math.max(0, Math.min(1, (PAGE_W - hit.x) / (2 * PAGE_W)));
      drag.leaf.p = p;
      drag.leaf.target = drag.startP; // still counts as where it started until let go
    }
  });

  function endDrag(e) {
    if (!drag) return;
    const d = drag;
    drag = null;
    if (e.pointerType !== 'mouse') pointer = null;
    if (d.leaf) {
      const forward = d.startP === 0;
      const done = forward ? d.leaf.p > 0.22 : d.leaf.p < 0.78;
      const to = forward ? (done ? 1 : 0) : done ? 0 : 1;
      animate(d.leaf, to, 500 + 400 * Math.abs(to - d.leaf.p));
      if (done) state.side = forward ? 'left' : 'right';
      return;
    }
    if (d.moved) {
      // A swipe that didn't grab a page
      if (e.clientX - d.x < -40) next();
      else if (e.clientX - d.x > 40) prev();
      return;
    }
    const link = isOpen() ? linkAt(e) : null;
    if (link) {
      goToPage(link.page);
      return;
    }
    if (portrait()) {
      if (e.clientX > window.innerWidth / 2) next();
      else prev();
    } else if (!isOpen() || (d.hit && d.hit.x >= 0)) next();
    else prev();
  }
  el.addEventListener('pointerup', endDrag);
  el.addEventListener('pointercancel', endDrag);
  el.addEventListener('pointerleave', function (e) {
    if (e.pointerType === 'mouse' && !drag) pointer = null;
  });

  prevButton.addEventListener('click', prev);
  nextButton.addEventListener('click', next);
  document.addEventListener('keydown', function (e) {
    if (e.key === 'ArrowRight') next();
    else if (e.key === 'ArrowLeft') prev();
  });

  // Open straight to a chapter from a link like teachings.html#the-herders
  const hash = location.hash.slice(1);
  if (hash && chapterPage[hash] !== undefined) goToPage(chapterPage[hash], true);

  // --------------------------------------------------
  // RENDER LOOP
  // --------------------------------------------------
  function noise(t) {
    return Math.sin(t * 1.7) * 0.5 + Math.sin(t * 3.1 + 1.3) * 0.3 + Math.sin(t * 7.3 + 0.7) * 0.2;
  }

  const readTarget = new THREE.Vector3();

  function frame(now) {
    const t = now / 1000;

    // Page and cover animations
    state.anims = state.anims.filter(function (a) {
      const k = Math.max(0, Math.min(1, (now - a.start) / a.dur));
      a.obj.p = a.from + (a.to - a.from) * ease(k);
      return k < 1;
    });

    // Cover: stiff, hinged at the spine, resting right on the top page when closed
    const cp = state.cover.p;
    const stackTop = BOARD_T + LOFT + LEAVES * EPS + 0.0008;
    cover.rotation.z = Math.PI * cp;
    cover.position.set(0, (stackTop + BOARD_T / 2) * (1 - cp) + (BOARD_T / 2) * cp + Math.sin(Math.PI * cp) * 0.02, 0);

    // The spine wraps the closed book from the back board up to the front cover,
    // and settles flat under the gutter as the book opens
    const spineH = (stackTop + BOARD_T) * (1 - cp) + BOARD_T * 0.9 * cp;
    spine.scale.y = spineH / BOARD_T;
    spine.position.set(-0.012, spineH / 2, 0);

    // Which leaves are worth drawing: whatever is actually lying on top of each
    // side right now (and the one beneath it, revealed when it lifts), plus
    // anything in flight. Going by where the book is headed instead would skip
    // pages that have already landed while you flip quickly.
    const k = turned();
    const resting = function (leaf, side) {
      const still = leaf.p === leaf.target && !(drag && drag.leaf === leaf);
      return still && leaf.target === (side === 'right' ? 0 : 1);
    };
    let r = 0;
    while (r < LEAVES && !resting(leaves[r], 'right')) r++;
    let l = -1;
    while (l + 1 < LEAVES && resting(leaves[l + 1], 'left')) l++;
    leaves.forEach(function (leaf) {
      const moving = leaf.p !== leaf.target || (drag && drag.leaf === leaf);
      const near = leaf.index === r || leaf.index === r + 1 || leaf.index === l || leaf.index === l - 1;
      if (near || moving) {
        if (!leaf.mesh) buildLeaf(leaf);
        leaf.mesh.visible = true;
        shapeLeaf(leaf);
      } else if (leaf.mesh) {
        if (Math.abs(leaf.index - k) > 4) dropLeaf(leaf);
        else leaf.mesh.visible = false;
      }
    });
    // Free textures for pages far from where we're reading
    pageTextures.forEach(function (tex, key) {
      const index = parseInt(key, 10);
      const leaf = leaves[Math.floor(index / 2)];
      if (!leaf.mesh && Math.abs(leaf.index - k) > 5) {
        tex.dispose();
        pageTextures.delete(key);
      }
    });

    // The page blocks reach right up under the top page resting on each side,
    // so no gaps show between the layers at the book's edges
    const rightH = r < LEAVES ? restY(leaves[r], 'right') - BOARD_T - 0.007 : 0;
    const leftH = l >= 0 ? restY(leaves[l], 'left') - BOARD_T - 0.007 : 0;
    slabR.visible = rightH > 0.0005;
    slabL.visible = leftH > 0.0005 && cp > 0.99;
    if (slabR.visible) shapeBlock(slabR, rightH, 1);
    if (slabL.visible) shapeBlock(slabL, leftH, -1);

    // Lantern flicker
    const n = reduceMotion ? 0 : noise(t * 2.4);
    const n2 = reduceMotion ? 0 : noise(t * 5.1 + 3);
    const flamePos = new THREE.Vector3(0, 0.13, 0).add(lantern.position);
    light.position.set(flamePos.x + n2 * 0.004, flamePos.y + 0.02 + n * 0.003, flamePos.z);
    light.intensity = LIGHT * (0.86 + 0.1 * n + 0.04 * n2);
    flame.scale.set(1 + n2 * 0.08, 2.3 + n * 0.25, 1 + n2 * 0.08);
    glow.material.opacity = 0.85 + 0.15 * n;
    glow.scale.setScalar(0.42 * (1 + 0.06 * n));

    // Reading light: rests softly on the open pages, and follows the cursor or finger
    let readLevel = 0;
    if (pointer) {
      // High above the page, so a lifted page passing under it doesn't flare
      readTarget.set(pointer.x, 0.85, pointer.z);
      readLevel = 1.5;
    } else if (isOpen()) {
      readTarget.set(portrait() ? cam.x : cam.x + 0.25, 0.9, -0.1);
      readLevel = 0.95;
    } else {
      // Closed: a little light on the cover's title
      readTarget.set(PAGE_W / 2, 0.9, 0);
      readLevel = 0.9;
    }
    reading.intensity += (readLevel - reading.intensity) * 0.06;
    reading.position.lerp(readTarget, 0.1);

    // Camera eases toward the page being read
    const goal = cameraGoal();
    if (!cam.ready) {
      cam.x = goal.x;
      cam.dist = goal.dist;
      cam.ready = true;
    }
    cam.x += (goal.x - cam.x) * 0.06;
    cam.dist += (goal.dist - cam.dist) * 0.06;
    // On a tall phone screen, aim a little farther up the table so the page sits centred
    const lookZ = portrait() ? -0.14 : 0.02;
    camera.position.set(cam.x, Math.cos(TILT) * cam.dist, Math.sin(TILT) * cam.dist + lookZ);
    camera.lookAt(cam.x, 0, lookZ);

    updateLabel();
    renderer.render(scene, camera);
    requestAnimationFrame(frame);
  }

  requestAnimationFrame(function (now) {
    frame(now);
    root.classList.add('book-ready');
    if (status) status.hidden = true;
  });
}

start().catch(fallBack);
