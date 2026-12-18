import type { ReactiveController, ReactiveControllerHost } from 'lit';
import { computePosition, autoUpdate, offset, flip, shift, size, type Placement } from '@floating-ui/dom';

export interface PositioningOptions {
  placement?: Placement;
  /** Tallest the panel may grow, in px; it also shrinks to the space available. */
  maxHeight?: number;
  /** Make the panel at least as wide as its anchor (a list), or let it keep its own width (a calendar). */
  matchWidth?: boolean;
}

/**
 * Places the dropdown panel with Floating UI using a fixed strategy so it
 * escapes ancestor `overflow: hidden`/scroll clipping, and keeps it glued to
 * the control on scroll/resize (no manual "close on scroll" hack needed).
 */
export class PositioningController implements ReactiveController {
  private host: ReactiveControllerHost;
  private cleanup?: () => void;

  placement: Placement;
  maxHeight: number;
  matchWidth: boolean;
  /** Whether to keep repositioning while an ancestor scrolls. Set false when the
   *  consumer closes on outside scroll instead (the default) — no point chasing
   *  an anchor the panel is about to be dismissed from. */
  followScroll = true;

  constructor(host: ReactiveControllerHost, { placement = 'bottom-start', maxHeight = 320, matchWidth = true }: PositioningOptions = {}) {
    this.host = host;
    this.placement = placement;
    this.maxHeight = maxHeight;
    this.matchWidth = matchWidth;
    host.addController(this);
  }

  hostDisconnected() {
    this.stop();
  }

  start(reference: HTMLElement, floating: HTMLElement) {
    this.stop();
    this.cleanup = autoUpdate(reference, floating, () => this.reposition(reference, floating), {
      ancestorScroll: this.followScroll,
    });
  }

  private async reposition(reference: HTMLElement, floating: HTMLElement) {
    const { x, y } = await computePosition(reference, floating, {
      strategy: 'fixed',
      placement: this.placement,
      middleware: [
        offset(4),
        flip({ padding: 8 }),
        shift({ padding: 8 }),
        size({
          padding: 8,
          apply: ({ availableHeight, rects }) => {
            floating.style.maxHeight = `${Math.max(160, Math.min(this.maxHeight, availableHeight))}px`;
            if (this.matchWidth) floating.style.minWidth = `${rects.reference.width}px`;
          },
        }),
      ],
    });
    Object.assign(floating.style, {
      position: 'fixed',
      left: `${x}px`,
      top: `${y}px`,
    });
  }

  stop() {
    this.cleanup?.();
    this.cleanup = undefined;
  }
}
