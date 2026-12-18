import type { ReactiveController, ReactiveControllerHost } from 'lit';
import { DismissController } from './dismiss-controller';
import { PositioningController, type PositioningOptions } from './positioning-controller';

export interface PopupHost extends ReactiveControllerHost, HTMLElement {
  open: boolean;
  closeOnScroll: boolean;
}

export interface PopupOptions extends PositioningOptions {
  /** What the panel is placed against. */
  anchor: () => HTMLElement | null | undefined;
  panel: () => HTMLElement | null | undefined;
  /** Where focus goes back when the panel closes with focus inside it. */
  returnFocus: () => HTMLElement | null | undefined;
  /** Runs when the panel opens and again once it is rendered; `byTouch` says a finger or a pen opened it. */
  onOpen?: (rendered: boolean, byTouch: boolean) => void;
}

/**
 * Opens and closes a panel: places it next to its anchor, closes it on anything outside
 * (DismissController), sends focus back, and remembers whether a finger opened it, so a
 * field can skip what would raise the phone keyboard over the panel.
 */
export class PopupController implements ReactiveController {
  private host: PopupHost;
  private opts: PopupOptions;
  private positioning: PositioningController;
  private dismiss: DismissController;
  private wasOpen = false;
  private restoreFocus = false;
  private byTouch = false;

  constructor(host: PopupHost, opts: PopupOptions) {
    this.host = host;
    this.opts = opts;
    this.positioning = new PositioningController(host, opts);
    this.dismiss = new DismissController(host, {
      onDismiss: () => this.close(),
      closeOnScroll: () => host.closeOnScroll, // live read, not a one-time snapshot
    });
    host.addController(this);
  }

  /** Bind to `pointerdown` on whatever opens the panel. */
  notePointer = (e: PointerEvent) => {
    this.byTouch = e.pointerType === 'touch' || e.pointerType === 'pen';
  };

  close(returnFocus = false) {
    if (returnFocus) this.restoreFocus = true;
    this.host.open = false;
  }

  hostUpdate() {
    // Closing removes whatever has focus inside the panel; it would otherwise fall to <body>.
    // Focus elsewhere in the field (the date's box) stays where it is.
    if (this.wasOpen && !this.host.open && this.opts.panel()?.contains(this.host.shadowRoot?.activeElement ?? null)) this.restoreFocus = true;
  }

  hostUpdated() {
    const open = this.host.open;
    if (open === this.wasOpen) return;
    this.wasOpen = open;
    if (open) this.opened();
    else this.closed();
  }

  hostDisconnected() {
    this.wasOpen = false;
  }

  private opened() {
    const byTouch = this.byTouch;
    this.byTouch = false;
    this.dismiss.activate();
    this.opts.onOpen?.(false, byTouch);
    void this.host.updateComplete.then(() => {
      const anchor = this.opts.anchor();
      const panel = this.opts.panel();
      if (!this.host.open || !anchor || !panel) return;
      // Only a scroll the user asks for closes it (DismissController); when the page moves
      // on its own (a phone keyboard, a focus) the panel follows its anchor instead.
      this.positioning.followScroll = true;
      this.positioning.start(anchor, panel);
      this.opts.onOpen?.(true, byTouch);
    });
    this.emit('open');
  }

  private closed() {
    // a finger that closed it says nothing about how the next open will be
    this.byTouch = false;
    this.positioning.stop();
    this.dismiss.deactivate();
    if (this.restoreFocus) {
      this.restoreFocus = false;
      this.opts.returnFocus()?.focus({ preventScroll: true });
    }
    this.emit('close');
  }

  private emit(type: string) {
    this.host.dispatchEvent(new CustomEvent(type, { bubbles: true, composed: true }));
  }
}
