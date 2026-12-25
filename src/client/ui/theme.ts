import { COMPONENTS } from '../../core/ops/components';
import { FLOW_OF } from '../../core/ops/flows';
import type { ComponentKind, Flow, TrafficKind } from '../../core/ops/types';

/** Colours used on canvas. The CSS custom properties in styles/tokens.css mirror them. */
export const THEME = {
  paper: '#e8eef2',
  grid: '#d3dde4',
  panel: '#ffffff',
  /** Other continents, on the campaign board. */
  abroad: '#f7fafb',
  ink: '#16243b',
  muted: '#5b6b80',
  wire: '#8495a6',
  ok: '#1a9c74',
  busy: '#f0a202',
  danger: '#d42a3c',
  accent: '#f5b700',
  /** Whatever the cloud provider runs. */
  cloud: '#2b3f8f',
} as const;

/**
 * One colour code for the whole campaign: colour tells the kind of traffic.
 * Green, amber and red outlines are kept for health. Mirrored in tokens.css.
 */
export const FLOW_COLORS: Record<Flow, string> = {
  files: '#0a8a96',
  reads: '#2466d1',
  writes: '#e8740c',
  live: '#7b3fc4',
  attacks: '#d42a3c',
};

export const trafficColor = (kind: TrafficKind): string => FLOW_COLORS[FLOW_OF[kind]];

/** Parts that serve all traffic stay neutral. */
export const componentColor = (kind: ComponentKind): string => {
  const flow = COMPONENTS[kind].helps;
  return flow ? FLOW_COLORS[flow] : THEME.ink;
};

export const FONT_SANS = '"Overpass Variable", "Overpass", system-ui, sans-serif';
export const FONT_MONO = '"Overpass Mono Variable", "Overpass Mono", ui-monospace, monospace';

export function healthColor(load: number): string {
  if (load > 0.95) return THEME.danger;
  if (load > 0.75) return THEME.busy;
  return THEME.ok;
}
