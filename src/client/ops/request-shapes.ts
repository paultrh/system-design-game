import type { TrafficKind } from '../../core/ops/types';

/** Each kind of traffic has its own shape, so colour is never the only cue. */
export function traceShape(
  ctx: CanvasRenderingContext2D,
  kind: TrafficKind,
  x: number,
  y: number,
  r: number,
): void {
  switch (kind) {
    case 'page':
      // Points down, as a download does.
      polygon(ctx, x, y, -r * 1.35, 3);
      break;
    case 'read':
      ctx.arc(x, y, r, 0, Math.PI * 2);
      break;
    case 'write':
      ctx.rect(x - r * 0.9, y - r * 0.9, r * 1.8, r * 1.8);
      break;
    case 'photo':
      // A plus sign: something is added.
      ctx.rect(x - r * 0.4, y - r * 1.1, r * 0.8, r * 2.2);
      ctx.rect(x - r * 1.1, y - r * 0.4, r * 2.2, r * 0.8);
      break;
    case 'upload':
      polygon(ctx, x, y, r * 1.35, 3);
      break;
    case 'stream':
      polygon(ctx, x, y, r * 1.2, 4);
      break;
    case 'search':
      polygon(ctx, x, y, r * 1.15, 6);
      break;
    case 'cart':
      // Wide at the top, as a basket is.
      ctx.moveTo(x - r * 1.2, y - r * 0.9);
      ctx.lineTo(x + r * 1.2, y - r * 0.9);
      ctx.lineTo(x + r * 0.7, y + r * 0.9);
      ctx.lineTo(x - r * 0.7, y + r * 0.9);
      ctx.closePath();
      break;
    case 'feed':
      ctx.rect(x - r, y - r * 0.9, r * 2, r * 0.7);
      ctx.rect(x - r, y + r * 0.2, r * 2, r * 0.7);
      break;
    case 'post':
      polygon(ctx, x, y, r * 1.2, 5);
      break;
    case 'chat':
      ctx.arc(x, y, r * 1.05, 0, Math.PI * 2);
      ctx.arc(x, y, r * 0.4, 0, Math.PI * 2, true);
      break;
    case 'sale':
      // A label with a corner: something happened.
      ctx.moveTo(x - r, y - r);
      ctx.lineTo(x + r, y - r);
      ctx.lineTo(x + r, y + r * 0.4);
      ctx.lineTo(x, y + r * 0.4);
      ctx.lineTo(x - r * 0.5, y + r * 1.1);
      ctx.lineTo(x - r * 0.5, y + r * 0.4);
      ctx.lineTo(x - r, y + r * 0.4);
      ctx.closePath();
      break;
    case 'report':
      ctx.rect(x - r * 1.1, y + r * 0.1, r * 0.6, r * 0.9);
      ctx.rect(x - r * 0.3, y - r * 0.5, r * 0.6, r * 1.5);
      ctx.rect(x + r * 0.5, y - r * 1.1, r * 0.6, r * 2.1);
      break;
    case 'flood':
      star(ctx, x, y, r * 1.35, r * 0.65, 6);
      break;
    case 'inject':
      star(ctx, x, y, r * 1.7, r * 0.6, 4);
      break;
  }
}

function polygon(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  sides: number,
): void {
  for (let i = 0; i < sides; i++) {
    const angle = (i / sides) * Math.PI * 2 - Math.PI / 2;
    ctx.lineTo(x + Math.cos(angle) * r, y + Math.sin(angle) * r);
  }
  ctx.closePath();
}

function star(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  outer: number,
  inner: number,
  spikes: number,
): void {
  for (let i = 0; i < spikes * 2; i++) {
    const angle = (i / (spikes * 2)) * Math.PI * 2 - Math.PI / 2;
    const r = i % 2 === 0 ? outer : inner;
    ctx.lineTo(x + Math.cos(angle) * r, y + Math.sin(angle) * r);
  }
  ctx.closePath();
}
