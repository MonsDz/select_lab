import { LitElement } from 'lit';
import { property, state } from 'lit/decorators.js';

/**
 * What every field shares with a native form control: its value and validity in the
 * surrounding `<form>`, the accessible name, focus and `<label for>`, and the three form
 * callbacks — `form.reset()`, a disabled `<fieldset>` around it, and the value the browser
 * restores when the user comes back to the page.
 */
export abstract class FormElement extends LitElement {
  static formAssociated = true;

  @property({ type: Boolean, reflect: true }) disabled = false;
  @property({ type: Boolean, reflect: true }) required = false;
  @property({ type: Boolean, reflect: true }) invalid = false;
  @property({ type: String, reflect: true }) name?: string;
  /** Accessible name. Falls back to an associated <label>, then to a field-specific text. */
  @property({ type: String }) label?: string;
  /** Space-separated ids of elements, next to this one, that describe it (a hint or an error). */
  @property({ type: String, attribute: 'described-by' }) describedBy?: string;

  /** Disabled by its own attribute or by a `<fieldset disabled>` around it (formDisabledCallback). */
  @state() protected formDisabled = false;
  protected internals: ElementInternals;

  constructor() {
    super();
    this.internals = this.attachInternals();
    this.addEventListener('click', this.onHostClick);
  }

  get isDisabled(): boolean {
    return this.disabled || this.formDisabled;
  }

  get form() {
    return this.internals.form;
  }
  get validity() {
    return this.internals.validity;
  }
  get validationMessage() {
    return this.internals.validationMessage;
  }
  get willValidate() {
    return this.internals.willValidate;
  }
  checkValidity() {
    return this.internals.checkValidity();
  }
  reportValidity() {
    return this.internals.reportValidity();
  }

  /** What receives focus, from `focus()` and from a click on the field's `<label>`. */
  protected abstract get focusTarget(): HTMLElement | null | undefined;
  /** The name used when there is neither a `label` nor a `<label>`. */
  protected abstract get fallbackName(): string;
  /** Back to the value it started with, for `form.reset()`. */
  protected abstract resetValue(): void;
  /** The value the browser kept for this field when the user left the page. */
  protected abstract restoreValue(state: string): void;

  focus(options?: FocusOptions) {
    if (!this.isDisabled) this.focusTarget?.focus(options);
  }

  // A <label for> activates the host itself; clicks inside the field start in the shadow root.
  private onHostClick = (e: Event) => {
    if (e.composedPath()[0] === this) this.focus();
  };

  formDisabledCallback(disabled: boolean) {
    this.formDisabled = disabled;
  }

  formResetCallback() {
    this.resetValue();
  }

  formStateRestoreCallback(state: unknown) {
    if (typeof state === 'string') this.restoreValue(state);
  }

  protected get accessibleName(): string {
    if (this.label) return this.label;
    const fromLabels = Array.from(this.internals.labels ?? [])
      .map((label) => label.textContent ?? '')
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim();
    return fromLabels || this.fallbackName;
  }

  /** The elements `described-by` names. aria-describedby cannot cross the shadow boundary, but
   *  element references to an enclosing scope can. Looked up each time: the page may replace them. */
  protected describedByElements(): Element[] {
    const root = this.getRootNode() as Document | ShadowRoot;
    return (this.describedBy ?? '')
      .split(/\s+/)
      .map((id) => (id ? root.getElementById(id) : null))
      .filter((el): el is HTMLElement => !!el);
  }

  protected emit(type: string, detail?: unknown) {
    this.dispatchEvent(new CustomEvent(type, { detail, bubbles: true, composed: true }));
  }
}
