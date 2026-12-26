import { t } from '../../core/shared/i18n';
import { html, nothing } from 'lit';
import type { TemplateResult } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { advise } from '../../core/ops/advisor';
import { DIFFICULTY, atDifficulty } from '../../core/ops/difficulty';
import { currentHint } from '../../core/ops/hints';
import { History } from '../../core/ops/history';
import { LEVELS } from '../../core/ops/levels';
import type { Lesson, Level, Scenario } from '../../core/ops/level';
import { OpsSim } from '../../core/ops/sim';
import { namesOn, takeSteps } from '../../core/ops/solution';
import type { Names, Solution } from '../../core/ops/solution';
import { SOLUTIONS } from '../../core/ops/solutions';
import { BOARD_COLS, DIFFICULTIES, TICKS_PER_SECOND } from '../../core/ops/types';
import type {
  Difficulty,
  OpsEvent,
  TrafficKind,
  ComponentKind,
  NodeId,
} from '../../core/ops/types';
import type { Result } from '../../core/shared/result';
import { money } from '../ui/format';
import { icon } from '../ui/icons';
import { LightElement } from '../ui/light-element';
import {
  TOUCH,
  canTurn,
  fillScreen,
  isPhoneOnItsSide,
  isPhoneUpright,
  leaveFullScreen,
} from '../ui/device';
import { sound } from '../ui/sound';
import { loadSave, recordWin, SPEED_RANGE, updateSave } from '../ui/storage';
import '../ui/dialog';
import { hasHood } from '../../core/ops/flat';
import { insideView } from './inside-view';
import { BoardRenderer } from './board-renderer';
import type { BoardView } from './board-renderer';
import { BoardCursor } from './board-cursor';
import { BoardInput } from './board-input';
import { briefing, debrief } from './dialogs';
import type { DebriefActions } from './dialogs';
import { offeredParts } from '../../core/ops/offer';
import { PALETTE_KEYS } from './palette';
import {
  advisorPanel,
  forecastPanel,
  inspectorPanel,
  legend,
  palette,
  partInfo,
  quickPanel,
} from './panels';
import type { InspectorActions, Tracing } from './panels';
import { phoneHud, settingsSheet, turnPhone } from './phone-hud';
import type { Sheet } from './phone-hud';
import { solutionView } from './solution-view';
import { forgetLevel, keepLevel, unfinishedLevel } from './unfinished-level';
import { topBar } from './top-bar';

const TICK_MS = 1000 / TICKS_PER_SECOND;
/** Panels refresh less often than the board: numbers stay readable. */
const PANEL_REFRESH_MS = 120;
const TOAST_MS = 3200;
/** How often a bug is clicked while the solution plays, in ticks. */
const SQUASH_INTERVAL = 8;
/** How often the solution looks at its pager, in ticks. */
const SHOW_REACTION = 30;
/** Until the tab is closed. */
const UPRIGHT_KEY = 'five-nines-upright';
/** Where typing means text, not shortcuts. */
const FORM_FIELDS = 'input:not([type=range]), textarea, select';
/** What Space presses, for those who came to it with the Tab key. */
const PRESSABLE = 'button, a, summary';
/** Leaves the last moments of a load test on screen. */
const RESULT_DELAY_MS = 900;

/** The stage builder's own panels, around a board where nothing runs and money is no concern. */
export interface Design {
  bar: TemplateResult;
  side: TemplateResult;
  /** The player changed the board. */
  changed(sim: OpsSim): void;
}

interface Toast {
  text: string;
  tone: 'info' | 'danger';
  until: number;
}

@customElement('ops-screen')
export class OpsScreen extends LightElement {
  @property({ attribute: false }) level!: Lesson | Scenario;
  /** Set during an interview: no lesson, no advisor, and the caller takes over at the end. */
  @property({ attribute: false }) onResult: ((sim: OpsSim) => void) | null = null;
  @property({ attribute: false }) design: Design | null = null;
  @property() exit = '#/campaign';

  @state() private dialog: 'briefing' | 'debrief' | 'solution' | null = null;
  /** Under the hood: every machine, where the simple view draws them as one part. */
  @state() private flat = false;
  /** The part whose inside is shown. The game waits meanwhile. */
  @state() private explained: ComponentKind | null = null;
  @state() private paused = false;
  /** Power of two: 0 is normal speed. */
  @state() private speed = loadSave().speed;
  /** The solution is being played on this board: a show, which wins no stars. */
  @state() private show: { solution: Solution; names: Names } | null = null;
  /** Traffic whose path stays lit without pointing at it. */
  private pinned: TrafficKind | null = null;
  @state() private answered: number | null = null;
  /** The answer to the estimate in the briefing. */
  @state() private estimated: number | null = null;
  @state() private toast: Toast | null = null;
  @state() private muted = sound.muted;
  /** On a phone, what lies over the board. */
  @state() private sheet: Sheet = null;
  /** They were asked to turn their phone, and prefer not to. */
  @state() private staysUpright = sessionStorage.getItem(UPRIGHT_KEY) !== null;

  private sim!: OpsSim;
  private history!: History;
  private renderer: BoardRenderer | null = null;
  private frame = 0;
  private lastFrame = 0;
  private lastPanelRefresh = 0;
  private accumulator = 0;
  private resizeObserver: ResizeObserver | null = null;
  private readonly input = new BoardInput({
    sim: () => this.sim,
    renderer: () => this.renderer!,
    canvas: () => this.querySelector('canvas'),
    attempt: (result, success) => this.attempt(result, success),
    notify: (text, tone) => this.notify(text, tone),
    changed: () => this.requestUpdate(),
  });

  private readonly cursor = new BoardCursor(
    { sim: () => this.sim, canvas: () => this.querySelector('canvas') },
    this.input,
  );

  private get view(): BoardView {
    return this.input.view;
  }

  override connectedCallback(): void {
    super.connectedCallback();
    this.dialog = this.lesson ? 'briefing' : null;
    this.reset();
    this.unfinished = this.campaignLevel
      ? unfinishedLevel(this.campaignLevel.id, this.difficulty)
      : null;
    window.addEventListener('keydown', this.onKey);
    window.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointerup', this.input.onWindowPointerUp);
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    window.removeEventListener('keydown', this.onKey);
    window.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointerup', this.input.onWindowPointerUp);
    cancelAnimationFrame(this.frame);
    this.resizeObserver?.disconnect();
    leaveFullScreen();
  }

  protected override firstUpdated(): void {
    const canvas = this.querySelector('canvas')!;
    this.renderer = new BoardRenderer(canvas);
    this.renderer.resize();
    this.resizeObserver = new ResizeObserver(() => this.renderer?.resize());
    this.resizeObserver.observe(canvas);
    this.lastFrame = performance.now();
    this.frame = requestAnimationFrame(this.onFrame);
  }

  /** What the side panel is about. When that changes, it is read from the top. */
  private subject: ComponentKind | NodeId | null = null;

  protected override updated(): void {
    if (!this.input.isMoving && this.history.note()) this.keep();
    const subject = this.view.placing ?? this.view.selectedNode;
    if (subject === this.subject) return;
    this.subject = subject;
    if (subject === null) return;
    // Only one of them scrolls: which one depends on the screen.
    for (const panel of this.querySelectorAll('.ops__panels, .ops__side')) panel.scrollTop = 0;
  }

  /** A phone may reload the page at any time, so each change of the board is kept at once. */
  private keep(): void {
    const { campaignLevel, sim } = this;
    if (!campaignLevel || this.show || sim.phase !== 'build') return;
    keepLevel(campaignLevel.id, this.difficulty, sim.save());
  }

  /** What is left of an earlier visit, until they choose to go on with it or to start over. */
  private unfinished: string | null = null;
  private readonly resume = (): void => {
    this.sim.load(this.unfinished!);
    this.history = new History(this.sim);
    this.dismissDialog();
  };

  /** Only the campaign has difficulties. */
  private difficulty: Difficulty = 'normal';

  /** The level being taught, or null during an interview and in the stage builder. */
  private get lesson(): Lesson | null {
    return 'lesson' in this.level && !this.design ? this.level : null;
  }

  /** Set when this is a level of the campaign, and not a stage that somebody built. */
  private get campaignLevel(): Level | undefined {
    return LEVELS.find((level) => level === this.level);
  }

  private get solution(): Solution | undefined {
    return this.campaignLevel && SOLUTIONS[this.campaignLevel.id];
  }

  private reset(): void {
    this.show = null;
    this.difficulty = this.campaignLevel ? loadSave().difficulty : 'normal';
    this.setUp();
  }

  /** Plays the solution, with the money that players have at the normal difficulty. */
  private watch(solution: Solution): void {
    this.difficulty = 'normal';
    this.setUp();
    this.show = { solution, names: namesOn(this.sim, solution) };
    this.dialog = null;
    this.buildForShow();
  }

  /** What the solution builds before the coming wave. */
  private buildForShow(): void {
    if (!this.show) return;
    const { solution, names } = this.show;
    takeSteps(this.sim, names, solution, this.sim.waveIndex);
  }

  private setUp(): void {
    // Interviews and stages keep the money that they were written with.
    const level = this.campaignLevel ? atDifficulty(this.level, this.difficulty) : this.level;
    this.sim = new OpsSim(level, 1 + Math.floor(Math.random() * 1_000_000));
    this.history = new History(this.sim);
    this.accumulator = 0;
    this.answered = this.estimated = null;
    this.paused = false;
    this.input.moving = null;
    this.input.clearSelection();
    this.cursor.reset();
    this.view.placing = null;
    this.pinned = this.view.traced = null;
    if (import.meta.env.DEV) Object.assign(window, { ninesSim: this.sim });
  }

  // -------------------------------------------------------------- game loop

  private readonly onFrame = (now: number): void => {
    // After a hidden tab or a long stall, resume instead of fast-forwarding.
    const elapsed = Math.min(100, now - this.lastFrame);
    this.lastFrame = now;
    if (!this.paused && !this.dialog && !this.explained && this.sim.phase === 'wave') {
      this.accumulator += elapsed * 2 ** this.speed;
      while (this.accumulator >= TICK_MS) {
        this.accumulator -= TICK_MS;
        this.sim.step();
        if (this.show && this.sim.tick % SQUASH_INTERVAL === 0) {
          const bug = this.sim.bugs.first;
          if (bug) this.sim.squash(bug.nodeId);
        }
        if (this.show && this.sim.tick % SHOW_REACTION === 0 && this.sim.waitingForYou)
          this.sim.promote();
      }
    }
    this.handleEvents(this.sim.drainEvents());
    this.input.scrollAtEdge();
    // Without anything left to take apart, the simple view is back, and stays.
    if (this.flat && !this.canUnfold) this.flat = false;
    this.view.flat = this.flat && !this.input.isBuilding;
    this.renderer?.draw(this.sim, this.view, this.accumulator / TICK_MS);
    if (now - this.lastPanelRefresh > PANEL_REFRESH_MS) {
      this.lastPanelRefresh = now;
      if (this.toast && now > this.toast.until) this.toast = null;
      this.requestUpdate();
    }
    this.frame = requestAnimationFrame(this.onFrame);
  };

  private handleEvents(events: OpsEvent[]): void {
    if (events.length === 0) return;
    this.renderer?.addEvents(this.sim, events);
    for (const event of events) {
      switch (event.type) {
        case 'success':
          sound.play('cash');
          break;
        case 'fail':
          sound.play('fail');
          break;
        case 'crash':
          sound.play('crash');
          break;
        case 'breach':
          sound.play('alert');
          break;
        case 'squash':
          sound.play('squash');
          break;
        case 'announce':
          this.notify(event.text, event.tone);
          if (event.tone === 'danger') sound.play('alert');
          break;
        case 'waveEnd':
          this.onWaveEnd(event.index);
          break;
        case 'finished':
          this.onFinished(event.won);
          break;
      }
    }
  }

  private onWaveEnd(index: number): void {
    const { waves } = this.sim.level;
    const wave = waves[index];
    if (!wave || index === waves.length - 1) return;
    sound.play('start');
    this.buildForShow();
    this.history.note();
    this.keep();
    const isPaid = this.sim.cash !== Infinity && wave.bonus > 0;
    const { name, bonus } = wave;
    this.notify(
      isPaid
        ? t('“{name}” survived. Investors wire you {money}.', { name, money: money(bonus) })
        : t('“{name}” survived.', { name }),
      'info',
    );
  }

  private onFinished(won: boolean): void {
    sound.play(won ? 'win' : 'lose');
    this.view.placing = null;
    if (this.lesson) {
      if (won && this.campaignLevel && !this.show) {
        recordWin(this.lesson.id, this.sim.stars().count, this.difficulty);
      }
      if (won && !this.show) forgetLevel();
      this.dialog = 'debrief';
    } else {
      setTimeout(() => this.onResult?.(this.sim), RESULT_DELAY_MS);
    }
  }

  // ---------------------------------------------------------------- actions

  private notify(text: string, tone: Toast['tone']): void {
    this.toast = { text, tone, until: performance.now() + TOAST_MS };
  }

  /** Runs a command, giving feedback either way. */
  private attempt(result: Result, success: 'place' | 'link' | 'remove'): boolean {
    if (result.ok) {
      sound.play(success);
      this.design?.changed(this.sim);
    } else {
      sound.play('denied');
      this.notify(result.reason, 'danger');
    }
    this.requestUpdate();
    return result.ok;
  }

  private startWave(): void {
    const result = this.sim.startWave();
    if (!result.ok) {
      this.notify(result.reason, 'danger');
      sound.play('denied');
      return;
    }
    this.paused = false;
    this.input.moving = null;
    sound.play('start');
    this.requestUpdate();
  }

  private playOrPause(): void {
    if (this.sim.phase === 'build') this.startWave();
    else this.paused = !this.paused;
  }

  private upgradeSelected(): void {
    if (this.view.selectedNode === null) return;
    this.attempt(this.sim.upgrade(this.view.selectedNode), 'place');
  }

  private evolveSelected(): void {
    if (this.view.selectedNode === null) return;
    this.attempt(this.sim.evolve(this.view.selectedNode), 'place');
  }

  private promote(): void {
    if (this.sim.waitingForYou && !this.show) this.attempt(this.sim.promote(), 'place');
  }

  /** You carry the pager: a database is down, and its copy waits. */
  private renderPager(): TemplateResult | typeof nothing {
    const call = this.sim.waitingForYou;
    if (!call || this.show) return nothing;
    const { primary, copy, ticks } = call;
    return html`<div class="guide guide--pager" role="alert" data-testid="pager">
      ${
        ticks > 0
          ? html`${t('{name} is down, and you are asleep. Awake in {seconds} s.', { name: primary.name, seconds: Math.ceil(ticks / TICKS_PER_SECOND) })}`
          : html`<span>${t('{name} is down. Nobody can write.', { name: primary.name })}</span>
              <button class="btn" data-testid="promote" @click=${() => this.promote()}>
                ${icon('up', 16)} ${t('Promote {name} (P)', { name: copy.name })}
              </button>`
      }
    </div>`;
  }

  /** A button keeps the focus after a click, and Space must not press it again. */
  private isTabbing = false;
  private readonly onPointerDown = (): void => {
    this.isTabbing = false;
  };

  private readonly onKey = (event: KeyboardEvent): void => {
    const { target } = event;
    if (!(target instanceof HTMLElement) || target.closest(FORM_FIELDS)) return;
    if (this.dialog || this.explained || event.altKey) return;
    const key = event.key.toLowerCase();
    if (event.ctrlKey || event.metaKey) return this.command(event, key);
    if (key === 'tab') this.isTabbing = true;
    if (key === ' ' && (this.design || (this.isTabbing && target.closest(PRESSABLE)))) return;
    // Arrows and Enter belong to whatever has the focus. Without any, that is the board.
    const isOnBoard = target === document.body || target instanceof HTMLCanvasElement;
    if ((isOnBoard || key === 'c') && this.cursor.press(key, event.shiftKey)) {
      event.preventDefault();
      this.focusBoard();
    } else if (key === ' ') {
      event.preventDefault();
      this.playOrPause();
    } else this.shortcut(key);
    this.requestUpdate();
  };

  /** The browser keeps every other key that is held with Ctrl or Cmd. */
  private command(event: KeyboardEvent, key: string): void {
    if (key !== 'z' && key !== 'y') return;
    event.preventDefault();
    this.travel(key === 'y' || event.shiftKey ? 'redo' : 'undo');
  }

  /** Back to an earlier board, or forth again. */
  private travel(way: 'undo' | 'redo'): void {
    // What the solution builds is not the player's to undo.
    if (this.show) return;
    this.view.placing = null;
    this.input.clearSelection();
    if (this.attempt(this.history[way](), 'remove')) this.keep();
  }

  private shortcut(key: string): void {
    switch (key) {
      case 'escape':
        this.view.placing = null;
        this.cursor.stopConnecting();
        this.input.clearSelection();
        break;
      case 'delete':
      case 'backspace':
        this.input.removeSelected();
        break;
      case '-':
        this.setSpeed(Math.ceil(this.speed) - 1);
        break;
      case '+':
      case '=':
        this.setSpeed(Math.floor(this.speed) + 1);
        break;
      case 'p':
        this.promote();
        break;
      case 'u':
        this.upgradeSelected();
        break;
      case 'm':
        this.input.toggleMove();
        break;
      case 'g':
        this.input.pickTape();
        break;
      default: {
        const kind = offeredParts(this.sim)[PALETTE_KEYS.indexOf(key)];
        if (kind) this.input.pickPart(kind);
        if (this.view.cursor) this.cursor.show();
      }
    }
  }

  private focusBoard(): void {
    this.querySelector('canvas')?.focus();
  }

  private readonly onBoardFocus = (event: FocusEvent): void => {
    if ((event.target as HTMLElement).matches(':focus-visible')) this.cursor.show();
    this.requestUpdate();
  };

  /** A tap on the board also puts away what lies over it. */
  private readonly onBoardDown = (event: PointerEvent): void => {
    this.sheet = null;
    this.input.onPointerDown(event);
  };

  private readonly onBoardBlur = (): void => {
    this.cursor.hide();
    this.requestUpdate();
  };

  // -------------------------------------------------------------- rendering

  protected override render(): TemplateResult {
    const { sim } = this;
    const onItsSide = !this.design && isPhoneOnItsSide();
    const look = this.design ? 'ops--design' : onItsSide ? 'ops--phone' : '';
    return html`<div class="ops ${look}">
        ${this.design?.bar ?? (onItsSide ? nothing : this.renderTopBar())}
        <main class="ops__board">
          <div class="ops__scroll">
            <canvas
              class=${this.view.placing || this.input.moving !== null ? 'is-placing' : ''}
              tabindex="0"
              role="application"
              aria-label=${t('Architecture board')}
              aria-description=${t('Arrow keys choose a square, Enter selects or places, C connects or cuts, M moves, Delete sells.')}
              @focus=${this.onBoardFocus}
              @blur=${this.onBoardBlur}
              @pointerdown=${this.onBoardDown}
              @pointermove=${this.input.onPointerMove}
              @pointerup=${this.input.onPointerUp}
              @pointercancel=${this.input.onPointerCancel}
              @pointerleave=${this.input.onPointerLeave}
            ></canvas>
          </div>
          <p class="sr-only" role="status" data-testid="spoken">${this.cursor.spoken}</p>
          ${onItsSide ? nothing : legend(sim)}
          ${sim.waitingForYou && !this.show ? this.renderPager() : this.renderGuide()}
          ${this.renderSelection()} ${onItsSide ? this.renderHud() : this.renderTools()}
          ${
            this.toast
              ? html`<div class="toast toast--${this.toast.tone}" role="status">
                  ${this.toast.text}
                </div>`
              : nothing
          }
        </main>
        ${onItsSide ? this.renderCard() : this.renderPanels()}
        ${palette(sim, this.view.placing, {
          taping: this.input.isTaping,
          tape: () => this.input.pickTape(),
          pick: (kind, from) => {
            this.input.pickPart(kind, from);
            // Chosen with the keyboard, so the square is too.
            if (kind && !from) this.focusBoard();
          },
        })}
      </div>
      ${this.isAskedToTurn ? turnPhone(this.stayUpright) : nothing}
      <nines-dialog .content=${this.renderDialog()} .onDismiss=${this.dismissDialog}></nines-dialog>
      <nines-dialog
        .content=${this.explained && insideView(this.explained, this.closeInside)}
        .onDismiss=${this.closeInside}
      ></nines-dialog>`;
  }

  private readonly closeInside = (): void => {
    this.explained = null;
  };

  private get isAskedToTurn(): boolean {
    return !this.design && !this.dialog && !this.staysUpright && isPhoneUpright();
  }

  private readonly stayUpright = (): void => {
    sessionStorage.setItem(UPRIGHT_KEY, '');
    this.staysUpright = true;
  };

  private renderTools(): TemplateResult {
    return html`<div class="board-tools">
      ${this.canUnfold ? this.renderHood() : nothing}
      ${
        this.history.canUndo && !this.show
          ? html`<button
              class="btn undo"
              data-testid="undo"
              title=${t('Undo (Ctrl Z). Ctrl Shift Z does it again.')}
              @click=${() => this.travel('undo')}
            >
              ${icon('undo', 18)} ${t('Undo')}
            </button>`
          : nothing
      }
    </div>`;
  }

  private renderPanels(): TemplateResult {
    return html`<div class="ops__panels">
      ${
        this.design
          ? nothing
          : html`<aside class="ops__wave" aria-label=${t('The wave')}>
              ${this.renderForecast()}
            </aside>`
      }
      <aside class="ops__side" aria-label=${t('Details and advice')}>
        ${this.renderShow()} ${this.renderPart()} ${this.design?.side ?? this.renderAdvice()}
      </aside>
    </div>`;
  }

  /** On a phone, the big button is always there. */
  private renderForecast(hasButton = true): TemplateResult {
    return forecastPanel(this.sim, this.tracing, hasButton ? () => this.startWave() : null);
  }

  /** The part in hand, or the one that is selected. */
  private renderPart(): TemplateResult | typeof nothing {
    const { sim, view } = this;
    if (view.placing) return partInfo(view.placing, sim.level, () => this.input.pickPart(null));
    const selected = sim.topology.nodes.get(view.selectedNode ?? -1);
    if (!selected) return nothing;
    return inspectorPanel(sim, selected, this.input.moving !== null, this.actionsOn(selected.id));
  }

  private actionsOn(id: NodeId): InspectorActions {
    const { sim } = this;
    return {
      upgrade: () => this.upgradeSelected(),
      evolve: () => this.evolveSelected(),
      setCeiling: (ceiling) => this.attempt(sim.setCeiling(id, ceiling), 'place'),
      setScaling: (minimum, scaleAt) => this.attempt(sim.setScaling(id, minimum, scaleAt), 'place'),
      setSafe: (safe) => this.attempt(sim.setSafe(id, safe), 'place'),
      sell: () => this.input.removeSelected(),
      move: () => this.input.toggleMove(),
      explain: () => (this.explained = this.sim.topology.nodes.get(id)?.kind ?? null),
      close: () => {
        this.input.clearSelection();
        this.requestUpdate();
      },
    };
  }

  private renderHud(): TemplateResult {
    const { sim, paused, speed, sheet, lesson } = this;
    const advised = lesson && DIFFICULTY[this.difficulty].help && !this.show;
    return phoneHud(
      sim,
      {
        paused,
        speed,
        sheet,
        canUndo: this.history.canUndo && !this.show,
        alerts: advised ? Math.min(3, advise(sim).length) : 0,
      },
      {
        playOrPause: () => {
          this.sheet = null;
          this.playOrPause();
        },
        setSpeed: (value) => this.setSpeed(value),
        open: (next) => {
          this.sheet = next;
          this.input.clearSelection();
          this.view.placing = null;
        },
        undo: () => this.travel('undo'),
      },
    );
  }

  /** What floats over the board of a phone: a sheet, or the part that was touched. */
  private renderCard(): TemplateResult | typeof nothing {
    const { sim, view, sheet } = this;
    // A finger that draws an arrow, or looks for a square, needs to see where it goes.
    if (view.dragging || this.input.moving !== null) return nothing;
    if (view.placing) return html`<aside class="card card--strip">${this.renderPart()}</aside>`;
    const selected = sim.topology.nodes.get(view.selectedNode ?? -1);
    if (selected && sheet !== 'part')
      return html`<aside class="card card--quick">
        ${quickPanel(sim, selected, this.actionsOn(selected.id), () => (this.sheet = 'part'))}
      </aside>`;
    if (selected) {
      const side = selected.x < BOARD_COLS / 2 ? 'right' : 'left';
      return html`<aside class="card card--${side}">${this.renderPart()}</aside>`;
    }
    if (sheet === 'settings')
      return html`<aside class="card card--right">${this.renderSettings()}</aside>`;
    if (sheet === 'wave')
      return html`<aside class="card card--right card--wide">
        ${this.renderShow()} ${this.renderForecast(false)} ${this.renderAdvice()}
      </aside>`;
    return nothing;
  }

  private renderSettings(): TemplateResult {
    const { sim, speed, muted } = this;
    const { title, company } = sim.level;
    const flat = this.canUnfold ? this.flat : null;
    return settingsSheet(
      { title, company, speed, muted, flat, legend: legend(sim) },
      {
        setSpeed: (value) => this.setSpeed(value),
        toggleSound: () => (this.muted = sound.toggle()),
        toggleFlat: () => (this.flat = !this.flat),
        brief: this.lesson ? () => (this.dialog = 'briefing') : null,
        leave: () => this.leave(),
        close: () => (this.sheet = null),
      },
    );
  }

  private renderTopBar(): TemplateResult {
    const { paused, muted, speed, difficulty } = this;
    return topBar(
      this.sim,
      { paused, muted, speed, difficulty },
      {
        leave: () => this.leave(),
        playOrPause: () => this.playOrPause(),
        setSpeed: (value) => this.setSpeed(value),
        toggleSound: () => (this.muted = sound.toggle()),
        brief: this.lesson ? () => (this.dialog = 'briefing') : null,
      },
    );
  }

  /** What to do with the arrows or the tape that are selected. */
  private renderSelection(): TemplateResult | typeof nothing {
    const { selectedLinks, selectedTape } = this.view;
    if (selectedLinks.length === 0 && selectedTape === null) return nothing;
    return html`<div class="link-bar">
      ${this.describeSelection()}
      ${
        this.view.selectedLinks.length > 0
          ? html`<button class="btn" @click=${() => this.input.tapeSelected()}>
              ${icon('tape', 16)} ${t('Tape')}
            </button>`
          : nothing
      }
      <button class="btn" @click=${() => this.input.removeSelected()}>
        ${icon('trash', 16)} ${t('Remove')}
      </button>
    </div>`;
  }

  private renderAdvice(): TemplateResult {
    const { sim, lesson } = this;
    const { help, label } = DIFFICULTY[this.difficulty];
    if (!lesson || !help)
      return html`<section class="panel">
        <p class="quiet">
          ${
            lesson
              ? t('No advisor on {label}. Select a component to read its numbers.', { label })
              : t('No advisor in an interview. Select a component to read its numbers.')
          }
        </p>
      </section>`;
    return advisorPanel(
      advise(sim),
      { live: sim.phase === 'wave', unwarned: sim.level.unwarned ?? false },
      (id) => {
        this.sheet = null;
        this.input.clearSelection();
        this.view.selectedNode = id;
        this.requestUpdate();
      },
      this.solution && !this.show ? () => this.openSolution() : null,
    );
  }

  private setSpeed(speed: number): void {
    this.speed = Math.min(SPEED_RANGE, Math.max(-SPEED_RANGE, speed));
    updateSave({ speed: this.speed });
  }

  private openSolution(): void {
    this.dialog = 'solution';
  }

  /** Next to the board while the solution plays: what it did before this wave, and why. */
  private renderShow(): TemplateResult | typeof nothing {
    if (!this.show) return nothing;
    return html`<section class="panel" data-testid="show">
      <span class="eyebrow">${t('You are watching the solution')}</span>
      <p>${this.show.solution.why[this.sim.waveIndex]}</p>
      <button class="btn" data-testid="your-turn" @click=${() => this.reset()}>
        ${icon('retry', 16)} ${t('My turn')}
      </button>
    </section>`;
  }

  private describeSelection(): string {
    const { selectedTape, selectedLinks } = this.view;
    const tape = this.sim.tapes.get(selectedTape ?? -1);
    if (tape)
      return t('{count} connections on one tape', { count: tape.from.length * tape.to.length });
    return selectedLinks.length > 1
      ? t('{count} connections selected', { count: selectedLinks.length })
      : TOUCH
        ? t('Connection selected')
        : t('Connection selected. Shift-click adds more.');
  }

  private renderGuide(): TemplateResult | typeof nothing {
    if (this.input.isTaping)
      return html`<div class="guide">
        ${t('Pull a strip of tape across the arrows. Then drag from its yellow dot: one arrow serves them all.')}
      </div>`;
    if (this.input.moving !== null)
      return html`<div class="guide">${t('Choose a free spot to move it there.')}</div>`;
    if (this.cursor.isConnecting)
      return html`<div class="guide">
        ${t('Go to another part and press Enter. If they are connected already, that cuts the connection.')}
      </div>`;
    if (this.paused) return html`<div class="guide">${t('Paused. You can still build.')}</div>`;
    const step = this.dialog || this.show ? null : currentHint(this.sim);
    if (!step && this.view.cursor)
      return html`<div class="guide guide--keys" data-testid="keys">
        ${t('Arrows choose a square. Enter selects or places. C connects.')}
      </div>`;
    if (!step) return nothing;
    return html`<div class="guide" role="status" data-testid="hint">
      <b class="mono">${step.index + 1}/${step.total}</b> ${step.hint.text}
    </div>`;
  }

  private get canUnfold(): boolean {
    return hasHood(this.sim);
  }

  private renderHood(): TemplateResult {
    const label = this.flat ? t('Simple view') : t('Under the hood');
    return html`<button
      class="btn ${this.flat ? 'is-on' : ''}"
      data-testid="under-the-hood"
      aria-label=${label}
      title=${t('Shows the machines behind each cloud component')}
      @click=${() => {
        this.flat = !this.flat;
        // Chosen squares belong to the simple view.
        this.cursor.hide();
      }}
    >
      ${icon('layers', 16)} <span>${label}</span>
    </button>`;
  }

  private renderDialog(): TemplateResult | null {
    const { lesson, sim } = this;
    if (!lesson || !this.dialog) return null;
    if (this.dialog === 'solution')
      return solutionView(this.campaignLevel!, this.solution!, {
        watch: () => this.watch(this.solution!),
        close: this.dismissDialog,
      });
    if (this.dialog === 'briefing')
      return briefing(
        lesson,
        sim.level,
        this.difficulty,
        {
          answered: this.estimated,
          answer: (option) => {
            this.estimated = option;
            sound.play(option === lesson.estimate?.answer ? 'win' : 'denied');
          },
        },
        this.dismissDialog,
        this.unfinished ? this.resume : null,
      );
    const { campaignLevel } = this;
    const next = campaignLevel && LEVELS[LEVELS.indexOf(campaignLevel) + 1];
    return debrief(lesson, this.sim, this.answered, {
      retry: () => {
        this.reset();
        this.dialog = null;
      },
      rewind: () => {
        this.sim.rewind();
        this.accumulator = 0;
        this.paused = false;
        this.input.clearSelection();
        this.dialog = null;
      },
      harder: this.show ? null : this.harder,
      solution: this.solution ? () => this.openSolution() : null,
      isShow: this.show !== null,
      next: next ? () => (location.hash = `#/level/${next.id}`) : null,
      endOfAct: campaignLevel !== undefined && next?.act !== lesson.act,
      menu: () => this.leave(),
      menuLabel: campaignLevel ? t('Campaign map') : t('Leave'),
      answer: (option) => {
        this.answered = option;
        sound.play(option === lesson.quiz?.answer ? 'win' : 'denied');
      },
    });
  }

  /** Plays the same level again, one difficulty up. */
  private get harder(): DebriefActions['harder'] {
    const harder = this.campaignLevel && DIFFICULTIES[DIFFICULTIES.indexOf(this.difficulty) + 1];
    if (!harder) return null;
    return {
      label: DIFFICULTY[harder].label,
      play: () => {
        updateSave({ difficulty: harder });
        this.reset();
        this.dialog = 'briefing';
      },
    };
  }

  private get tracing(): Tracing {
    const trace = (kind: TrafficKind | null) => {
      this.view.traced = kind;
      this.requestUpdate();
    };
    return {
      traced: this.view.traced,
      point: (kind) => trace(kind ?? this.pinned),
      pin: (kind) => {
        this.pinned = this.pinned === kind ? null : kind;
        trace(this.pinned);
      },
    };
  }

  private readonly dismissDialog = (): void => {
    if (this.dialog === 'debrief') return;
    this.unfinished = null;
    // The tap that begins a level is the moment to ask for the whole screen.
    if (
      this.dialog === 'briefing' &&
      canTurn() &&
      (isPhoneUpright() || isPhoneOnItsSide()) &&
      TOUCH
    )
      void fillScreen();
    // The solution may be read after the game, and leads back to its result.
    this.dialog = this.dialog === 'solution' && this.sim.finished ? 'debrief' : null;
    this.lastFrame = performance.now();
  };

  private leave(): void {
    location.hash = this.exit;
  }
}
