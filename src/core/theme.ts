import { css, type CSSResult } from 'lit';

/**
 * One set of tokens in light and dark. The dark values are written once and apply with
 * `theme="dark"`, an ancestor `.dark` class or the system setting.
 */
const themed = (light: CSSResult, dark: CSSResult) => css`
  :host {
    ${light}
  }
  :host([theme='dark']),
  :host-context(.dark) {
    ${dark}
  }
  @media (prefers-color-scheme: dark) {
    :host(:not([theme='light'])) {
      ${dark}
    }
  }
`;

/**
 * Every color and size of every field, as CSS custom properties, so consumers theme them
 * without `!important`. Set them on the element itself: its own values win over inherited ones.
 */
export const themeStyles = themed(
  css`
    --sl-font: inherit;
    --sl-radius: 10px;
    --sl-control-bg: #ffffff;
    --sl-control-border: #d4d4d8;
    --sl-control-border-hover: #a1a1aa;
    --sl-control-min-height: 40px;
    --sl-text: #18181b;
    --sl-muted: #71717a;
    --sl-placeholder: #6b7280;
    --sl-accent: #6366f1;
    --sl-focus-ring: rgba(99, 102, 241, 0.35);
    --sl-panel-bg: #ffffff;
    --sl-panel-border: #e4e4e7;
    --sl-panel-radius: 12px;
    --sl-panel-shadow: 0 10px 30px rgba(0, 0, 0, 0.12);
    --sl-option-hover-bg: #f4f4f5;
    --sl-option-selected-bg: rgba(99, 102, 241, 0.1);
    --sl-option-selected-text: #4338ca;
    --sl-icon-color: currentColor;
    --sl-chip-bg: rgba(99, 102, 241, 0.12);
    --sl-chip-text: #4338ca;
  `,
  css`
    --sl-control-bg: #18181b;
    --sl-control-border: #3f3f46;
    --sl-control-border-hover: #52525b;
    --sl-text: #f4f4f5;
    --sl-muted: #a1a1aa;
    --sl-placeholder: #a1a1aa;
    --sl-panel-bg: #18181b;
    --sl-panel-border: #27272a;
    --sl-panel-shadow: 0 12px 34px rgba(0, 0, 0, 0.5);
    --sl-option-hover-bg: #27272a;
    --sl-option-selected-bg: rgba(129, 140, 248, 0.16);
    --sl-option-selected-text: #c7d2fe;
    --sl-chip-bg: rgba(129, 140, 248, 0.18);
    --sl-chip-text: #c7d2fe;
  `
);

/**
 * The tokens of the fields that show days and an affix (the calendar button, a currency symbol).
 * A function, so a page that only uses the select does not carry them.
 */
export const fieldThemeStyles = () =>
  themed(
    css`
      --sl-affix-text: var(--sl-muted);
      --sl-day-size: 40px;
      --sl-day-radius: 8px;
      --sl-day-hover-bg: var(--sl-option-hover-bg);
      --sl-day-selected-bg: #4f46e5;
      --sl-day-selected-text: #ffffff;
      --sl-day-today-border: var(--sl-accent);
      --sl-day-range-bg: var(--sl-option-selected-bg);
      --sl-day-range-text: var(--sl-option-selected-text);
      --sl-day-disabled-text: #a1a1aa;
      --sl-day-available-mark: var(--sl-accent);
    `,
    css`
      --sl-day-selected-bg: #818cf8;
      --sl-day-selected-text: #18181b;
      --sl-day-disabled-text: #71717a;
    `
  );
