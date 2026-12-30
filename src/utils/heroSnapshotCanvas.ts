import { WATER_CONFIG } from './waterRipple';

export interface HeroSnapshotResult {
  canvas: HTMLCanvasElement;
  bgColorRgb: [number, number, number];
}

export interface HeroSnapshotOptions {
  /** Skip opaque body fill and exclude .hero-topo-canvas so live ribbons can composite behind */
  excludeHeroCanvas?: boolean;
}

function parseColorToRgba(raw: string): [number, number, number, number] {
  const m = raw.match(/rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:[,\s/]+([\d.]+))?\s*\)/i);
  if (!m) return [9, 9, 11, 1];
  const r = Math.min(255, Math.max(0, parseFloat(m[1])));
  const g = Math.min(255, Math.max(0, parseFloat(m[2])));
  const b = Math.min(255, Math.max(0, parseFloat(m[3])));
  const a = m[4] !== undefined ? Math.min(1, Math.max(0, parseFloat(m[4]))) : 1;
  return [r, g, b, a];
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const rad = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

function intersectsViewport(rect: DOMRect, vw: number, vh: number): boolean {
  return rect.width > 0 && rect.height > 0 && rect.right > 0 && rect.left < vw && rect.bottom > 0 && rect.top < vh;
}

function parseLengthPx(raw: string, fontSizePx: number, fallbackRatio: number): number {
  const val = raw.trim();
  if (!val || val === 'auto' || val === 'from-font' || val === 'normal') {
    return fontSizePx * fallbackRatio;
  }
  const num = parseFloat(val);
  if (!Number.isFinite(num)) return fontSizePx * fallbackRatio;
  if (val.endsWith('em')) return num * fontSizePx;
  return num;
}

function applyCanvasFont(ctx: CanvasRenderingContext2D, cs: CSSStyleDeclaration) {
  const style = cs.fontStyle || 'normal';
  const family = cs.fontFamily || 'sans-serif';
  // Instrument Serif ships only weight 400; Canvas 2D ignores font-synthesis: none
  const isInstrumentSerif = /instrument\s+serif/i.test(family);
  const weight = isInstrumentSerif ? '400' : cs.fontWeight || '400';
  const size = cs.fontSize || '16px';
  ctx.font = `${style} ${weight} ${size} ${family}`;
  // Apply computed letter-spacing when supported by the browser canvas API
  const letterCtx = ctx as CanvasRenderingContext2D & { letterSpacing?: string };
  if ('letterSpacing' in letterCtx) {
    letterCtx.letterSpacing = cs.letterSpacing && cs.letterSpacing !== 'normal' ? cs.letterSpacing : '0px';
  }
}

function getLineBaselineY(
  ctx: CanvasRenderingContext2D,
  lineRect: DOMRect,
  text: string,
  fontSizePx: number
): number {
  const metrics = ctx.measureText(text) as TextMetrics & {
    fontBoundingBoxAscent?: number;
    fontBoundingBoxDescent?: number;
  };
  const ascent =
    metrics.fontBoundingBoxAscent && metrics.fontBoundingBoxAscent > 0
      ? metrics.fontBoundingBoxAscent
      : metrics.actualBoundingBoxAscent || fontSizePx * 0.78;
  const descent =
    metrics.fontBoundingBoxDescent && metrics.fontBoundingBoxDescent >= 0
      ? metrics.fontBoundingBoxDescent
      : metrics.actualBoundingBoxDescent || fontSizePx * 0.22;
  return lineRect.top + (lineRect.height + ascent - descent) / 2;
}

function drawUnderlineForRect(
  ctx: CanvasRenderingContext2D,
  lineRect: DOMRect,
  baselineY: number,
  cs: CSSStyleDeclaration,
  fontSizePx: number
) {
  const thickness = Math.max(1, parseLengthPx(cs.textDecorationThickness, fontSizePx, 0.09));
  const offset = parseLengthPx(cs.textUnderlineOffset, fontSizePx, 0.14);
  const color = cs.textDecorationColor || cs.color || '#c8ff00';
  ctx.save();
  ctx.fillStyle = color;
  ctx.fillRect(lineRect.left, baselineY + offset, lineRect.width, thickness);
  ctx.restore();
}

function paintElementBox(
  ctx: CanvasRenderingContext2D,
  rect: DOMRect,
  cs: CSSStyleDeclaration
) {
  const [, , , bgAlpha] = parseColorToRgba(cs.backgroundColor);
  const radius = parseFloat(cs.borderTopLeftRadius) || 0;

  if (bgAlpha > 0.01) {
    ctx.save();
    ctx.fillStyle = cs.backgroundColor;
    if (radius > 0.5) {
      drawRoundedRectPath(ctx, rect.left, rect.top, rect.width, rect.height, radius);
      ctx.fill();
    } else {
      ctx.fillRect(rect.left, rect.top, rect.width, rect.height);
    }
    ctx.restore();
  }

  const bt = parseFloat(cs.borderTopWidth) || 0;
  const br = parseFloat(cs.borderRightWidth) || 0;
  const bb = parseFloat(cs.borderBottomWidth) || 0;
  const bl = parseFloat(cs.borderLeftWidth) || 0;
  const [, , , tA] = parseColorToRgba(cs.borderTopColor);
  const [, , , rA] = parseColorToRgba(cs.borderRightColor);
  const [, , , bA] = parseColorToRgba(cs.borderBottomColor);
  const [, , , lA] = parseColorToRgba(cs.borderLeftColor);

  const uniformBorder =
    bt > 0 &&
    bt === br &&
    bt === bb &&
    bt === bl &&
    cs.borderTopColor === cs.borderRightColor &&
    cs.borderTopColor === cs.borderBottomColor &&
    cs.borderTopColor === cs.borderLeftColor &&
    tA > 0.01;

  if (uniformBorder) {
    ctx.save();
    ctx.strokeStyle = cs.borderTopColor;
    ctx.lineWidth = bt;
    const inset = bt / 2;
    if (radius > 0.5) {
      drawRoundedRectPath(
        ctx,
        rect.left + inset,
        rect.top + inset,
        Math.max(0, rect.width - bt),
        Math.max(0, rect.height - bt),
        Math.max(0, radius - inset)
      );
      ctx.stroke();
    } else {
      ctx.strokeRect(
        rect.left + inset,
        rect.top + inset,
        Math.max(0, rect.width - bt),
        Math.max(0, rect.height - bt)
      );
    }
    ctx.restore();
    return;
  }

  if (bt > 0 && tA > 0.01) {
    ctx.fillStyle = cs.borderTopColor;
    ctx.fillRect(rect.left, rect.top, rect.width, bt);
  }
  if (bb > 0 && bA > 0.01) {
    ctx.fillStyle = cs.borderBottomColor;
    ctx.fillRect(rect.left, rect.bottom - bb, rect.width, bb);
  }
  if (bl > 0 && lA > 0.01) {
    ctx.fillStyle = cs.borderLeftColor;
    ctx.fillRect(rect.left, rect.top, bl, rect.height);
  }
  if (br > 0 && rA > 0.01) {
    ctx.fillStyle = cs.borderRightColor;
    ctx.fillRect(rect.right - br, rect.top, br, rect.height);
  }
}

function findUnderlineStyle(el: Element): CSSStyleDeclaration | null {
  let curr: Element | null = el;
  while (curr && curr !== document.body) {
    const cs = window.getComputedStyle(curr);
    if (cs.textDecorationLine && cs.textDecorationLine.includes('underline')) {
      return cs;
    }
    curr = curr.parentElement;
  }
  return null;
}

function splitTextNodeIntoVisualLines(
  node: Text,
  vw: number,
  vh: number
): Array<{ text: string; rect: DOMRect }> {
  const raw = node.nodeValue || '';
  if (!raw || raw.trim().length === 0) return [];

  const range = document.createRange();
  range.selectNodeContents(node);
  const fullRects = Array.from(range.getClientRects()).filter((r) => intersectsViewport(r, vw, vh));
  if (fullRects.length === 0) return [];

  // Single-line text node fast path
  if (fullRects.length === 1) {
    return [{ text: raw.replace(/\s+/g, ' '), rect: fullRects[0] }];
  }

  // Multi-line wrapped text node: group character ranges by top coordinate
  const lines: Array<{ text: string; rect: DOMRect }> = [];
  let lineStart = 0;
  let currentLineTop: number | null = null;
  let lineLeft = 0;
  let lineRight = 0;
  let lineBottom = 0;

  const pushLine = (endIdx: number) => {
    if (currentLineTop === null || endIdx <= lineStart) return;
    const chunk = raw.slice(lineStart, endIdx).replace(/\s+/g, ' ').trim();
    if (!chunk) return;
    lines.push({
      text: chunk,
      rect: new DOMRect(lineLeft, currentLineTop, lineRight - lineLeft, lineBottom - currentLineTop),
    });
  };

  for (let i = 0; i < raw.length; i += 1) {
    const ch = raw[i];
    if (ch === '\n' || ch === '\r') {
      pushLine(i);
      lineStart = i + 1;
      currentLineTop = null;
      continue;
    }
    range.setStart(node, i);
    range.setEnd(node, i + 1);
    const charRect = range.getBoundingClientRect();
    if (charRect.width === 0 && charRect.height === 0) continue;

    if (currentLineTop === null) {
      currentLineTop = charRect.top;
      lineLeft = charRect.left;
      lineRight = charRect.right;
      lineBottom = charRect.bottom;
      lineStart = i;
    } else if (Math.abs(charRect.top - currentLineTop) > charRect.height * 0.45) {
      pushLine(i);
      currentLineTop = charRect.top;
      lineLeft = charRect.left;
      lineRight = charRect.right;
      lineBottom = charRect.bottom;
      lineStart = i;
    } else {
      lineLeft = Math.min(lineLeft, charRect.left);
      lineRight = Math.max(lineRight, charRect.right);
      lineBottom = Math.max(lineBottom, charRect.bottom);
    }
  }
  pushLine(raw.length);
  return lines;
}

/**
 * Renders the currently visible hero viewport (background, header, nav,
 * headings, underlines, buttons, index links, and borders) directly onto a 2D
 * canvas using real DOM positions and computed styles. Zero html2canvas.
 */
export function buildHeroSnapshotCanvas(
  rootEl: HTMLElement,
  viewportWidth: number,
  viewportHeight: number,
  options?: HeroSnapshotOptions
): HeroSnapshotResult {
  const vw = Math.max(1, Math.round(viewportWidth));
  const vh = Math.max(1, Math.round(viewportHeight));
  const dpr = Math.min(window.devicePixelRatio || 1, WATER_CONFIG.maxPixelRatio);
  const excludeHeroCanvas = Boolean(options?.excludeHeroCanvas);

  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.floor(vw * dpr));
  canvas.height = Math.max(1, Math.floor(vh * dpr));

  const ctx = canvas.getContext('2d');
  const bodyCs = window.getComputedStyle(document.body);
  const [br, bg, bb] = parseColorToRgba(bodyCs.backgroundColor || 'rgb(9, 9, 11)');
  const bgColorRgb: [number, number, number] = [br / 255, bg / 255, bb / 255];

  if (!ctx) {
    return { canvas, bgColorRgb };
  }

  ctx.save();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  // Solid base background (omitted when building transparent foreground overlay)
  if (!excludeHeroCanvas) {
    ctx.fillStyle = bodyCs.backgroundColor || '#09090b';
    ctx.fillRect(0, 0, vw, vh);
  }

  const walk = (node: Node, parentOpacity: number) => {
    if (node.nodeType === Node.ELEMENT_NODE) {
      const el = node as HTMLElement;
      const tag = el.tagName;
      if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'TEMPLATE') return;
      if (el.classList.contains('skip-link') || el.classList.contains('intro-overlay')) return;

      const cs = window.getComputedStyle(el);
      if (cs.display === 'none') return;
      const isHeroGap = el.hasAttribute('data-testid') && el.getAttribute('data-testid')?.startsWith('hero-s-gap-');
      if (cs.visibility === 'hidden' && !isHeroGap) return;

      const elOpacity = parentOpacity * (parseFloat(cs.opacity) || 0);
      if (elOpacity <= 0.01) return;

      // Skip elements transformed completely off-screen (e.g. .skip-link)
      const rect = el.getBoundingClientRect();
      if (rect.width === 0 && rect.height === 0 && el.children.length === 0) return;

      const insideViewport = intersectsViewport(rect, vw, vh);
      if (insideViewport) {
        ctx.save();
        ctx.globalAlpha = elOpacity;
        paintElementBox(ctx, rect, cs);
        if (tag === 'CANVAS') {
          const srcCanvas = el as HTMLCanvasElement;
          const isLiveHeroBg = srcCanvas.classList.contains('hero-topo-canvas');
          if (!(excludeHeroCanvas && isLiveHeroBg) && srcCanvas.width > 0 && srcCanvas.height > 0) {
            try {
              ctx.drawImage(srcCanvas, rect.left, rect.top, rect.width, rect.height);
            } catch {
              // Ignore tainted or uninitialized canvases gracefully
            }
          }
        }
        ctx.restore();
      } else if (cs.overflow === 'hidden' || cs.overflowY === 'hidden') {
        return;
      }

      if (tag === 'CANVAS') return;

      // Do not recurse into closed <details> non-summary children
      if (tag === 'DETAILS' && !(el as HTMLDetailsElement).open) {
        const summary = el.querySelector(':scope > summary');
        if (summary) walk(summary, elOpacity);
        return;
      }

      for (let i = 0; i < el.childNodes.length; i += 1) {
        walk(el.childNodes[i], elOpacity);
      }
      return;
    }

    if (node.nodeType === Node.TEXT_NODE) {
      const textNode = node as Text;
      const parent = textNode.parentElement;
      if (!parent) return;

      const cs = window.getComputedStyle(parent);
      const isHeroGap =
        parent.hasAttribute('data-testid') &&
        parent.getAttribute('data-testid')?.startsWith('hero-s-gap-');
      if (cs.display === 'none' || (cs.visibility === 'hidden' && !isHeroGap)) return;

      const lines = splitTextNodeIntoVisualLines(textNode, vw, vh);
      if (lines.length === 0) return;

      const fontSizePx = parseFloat(cs.fontSize) || 16;
      const underlineCs = findUnderlineStyle(parent);

      ctx.save();
      ctx.globalAlpha = parentOpacity;
      applyCanvasFont(ctx, cs);
      ctx.fillStyle = cs.color || '#f4f4ef';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';

      for (let i = 0; i < lines.length; i += 1) {
        const line = lines[i];
        const baselineY = getLineBaselineY(ctx, line.rect, line.text, fontSizePx);
        if (underlineCs) {
          drawUnderlineForRect(ctx, line.rect, baselineY, underlineCs, fontSizePx);
        }
        ctx.fillText(line.text, line.rect.left, baselineY);
      }

      ctx.restore();
    }
  };

  walk(rootEl, 1);
  ctx.restore();

  return { canvas, bgColorRgb };
}
