import type { Page } from '@playwright/test';
import type { ComponentKind } from '../../src/core/ops/types';

const COLS = 18;
const ROWS = 10;

/** Drives the campaign board with real mouse input, as a player would. */
export class Board {
  constructor(private readonly page: Page) {}

  async pixel(x: number, y: number): Promise<{ x: number; y: number }> {
    const box = await this.page.locator('.ops__board canvas').boundingBox();
    if (!box) throw new Error('Board not visible');
    const cell = Math.min(box.width / COLS, box.height / ROWS);
    return {
      x: box.x + (box.width - cell * COLS) / 2 + (x + 0.5) * cell,
      y: box.y + (box.height - cell * ROWS) / 2 + (y + 0.5) * cell,
    };
  }

  async click(x: number, y: number): Promise<void> {
    const p = await this.pixel(x, y);
    await this.page.mouse.click(p.x, p.y);
  }

  async place(kind: ComponentKind, x: number, y: number): Promise<void> {
    await this.page.locator(`[data-kind=${kind}]`).click();
    await this.click(x, y);
  }

  /** Draws a connection, starting from the dot on the component's right edge. */
  async link(from: [number, number], to: [number, number]): Promise<void> {
    await this.drag([from[0] + 0.37, from[1]], to);
  }

  async drag(from: [number, number], to: [number, number]): Promise<void> {
    const a = await this.pixel(...from);
    const b = await this.pixel(...to);
    await this.page.mouse.move(a.x, a.y);
    await this.page.mouse.down();
    await this.page.mouse.move((a.x + b.x) / 2, (a.y + b.y) / 2, { steps: 4 });
    await this.page.mouse.move(b.x, b.y, { steps: 4 });
    await this.page.mouse.up();
  }

  async startWave(): Promise<void> {
    await this.page.getByTestId('start-wave').click();
  }
}
