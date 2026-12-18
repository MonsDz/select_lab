import { css } from 'lit';

/**
 * The box and the calendar. Borders use longhands, as in the select (see styles.ts). The day
 * grid keeps room for six weeks whatever the month, so nothing jumps while paging.
 */
export const dateStyles = css`
  :host {
    display: inline-block;
    width: 100%;
    font-family: var(--sl-font);
    color: var(--sl-text);
    box-sizing: border-box;
  }
  :host([inline]) {
    width: auto;
  }
  :host([disabled]),
  :host(:disabled) {
    opacity: 0.6;
    pointer-events: none;
  }
  * {
    box-sizing: border-box;
  }

  .control {
    display: flex;
    align-items: center;
    gap: 4px;
    min-height: var(--sl-control-min-height);
    padding: 0 4px 0 10px;
    background: var(--sl-control-bg);
    border-width: 1px;
    border-style: solid;
    border-color: var(--sl-control-border);
    border-radius: var(--sl-radius);
    transition: border-color 0.15s ease, box-shadow 0.15s ease;
  }
  .control:hover {
    border-color: var(--sl-control-border-hover);
  }
  .control:focus-within,
  :host([open]) .control {
    border-color: var(--sl-accent);
    box-shadow: 0 0 0 3px var(--sl-focus-ring);
  }
  .control:has(.input:focus-visible) {
    outline: var(--sl-focus-outline, 2px solid var(--sl-accent));
    outline-offset: 2px;
  }
  :host([invalid]) .control {
    border-color: var(--sl-invalid-border, #dc2626);
  }
  .input {
    flex: 1 1 auto;
    min-width: 0;
    padding: 6px 0;
    border: none;
    outline: none;
    background: transparent;
    color: inherit;
    font: inherit;
  }
  .input::placeholder {
    color: var(--sl-placeholder);
    opacity: 1;
  }

  button {
    border: none;
    background: transparent;
    color: inherit;
    font: inherit;
    cursor: pointer;
  }
  button:focus-visible,
  .day:focus-visible {
    outline: var(--sl-focus-outline, 2px solid var(--sl-accent));
    outline-offset: -2px;
  }
  .affix {
    flex: none;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 32px;
    height: 32px;
    border-radius: 8px;
    color: var(--sl-affix-text);
  }
  .affix:hover,
  .nav:hover,
  .shortcut:hover {
    background: var(--sl-day-hover-bg);
  }

  .calendar {
    position: fixed;
    z-index: 2147483000;
    overflow: auto;
    padding: 8px;
    background: var(--sl-panel-bg);
    border-width: 1px;
    border-style: solid;
    border-color: var(--sl-panel-border);
    border-radius: var(--sl-panel-radius);
    box-shadow: var(--sl-panel-shadow);
    color: var(--sl-text);
  }
  :host([inline]) .calendar {
    position: static;
    display: inline-block;
    box-shadow: none;
  }
  .header {
    display: flex;
    align-items: center;
    gap: 2px;
    margin-bottom: 4px;
  }
  .title {
    flex: 1;
    min-width: 0;
    text-align: center;
    font-weight: 600;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .nav {
    width: 32px;
    height: 32px;
    border-radius: 8px;
    font-size: 1.1rem;
    line-height: 1;
  }
  [aria-disabled='true'] {
    opacity: 0.4;
    cursor: default;
  }
  .shortcuts {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 4px;
    margin-bottom: 6px;
  }
  .shortcut {
    padding: 6px 8px;
    border-width: 1px;
    border-style: solid;
    border-color: var(--sl-panel-border);
    border-radius: 8px;
    font-size: 0.82rem;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .days {
    min-height: calc(28px + 6 * var(--sl-day-size));
  }
  .grid {
    border-collapse: collapse;
  }
  th {
    height: 28px;
    padding: 0;
    font-size: 0.75rem;
    font-weight: 500;
    color: var(--sl-muted);
  }
  .day {
    position: relative;
    width: var(--sl-day-size);
    height: var(--sl-day-size);
    padding: 0;
    border-radius: var(--sl-day-radius);
    text-align: center;
    font-size: 0.875rem;
    cursor: pointer;
  }
  .day:hover {
    background: var(--sl-day-hover-bg);
  }
  .day.today {
    box-shadow: inset 0 0 0 1px var(--sl-day-today-border);
  }
  .day.in-range {
    border-radius: 0;
    background: var(--sl-day-range-bg);
    color: var(--sl-day-range-text);
  }
  .day.selected {
    background: var(--sl-day-selected-bg);
    color: var(--sl-day-selected-text);
  }
  .day.disabled {
    background: none;
    color: var(--sl-day-disabled-text);
    opacity: 1;
  }
  .day.available::after {
    content: '';
    position: absolute;
    left: 50%;
    bottom: 5px;
    width: 4px;
    height: 4px;
    margin-left: -2px;
    border-radius: 50%;
    background: var(--sl-day-available-mark);
  }
  .day.selected::after {
    background: currentColor;
  }
  .status {
    min-height: 1.5em;
    padding-top: 4px;
    font-size: 0.8rem;
    color: var(--sl-muted);
    text-align: center;
  }
  .retry {
    padding: 2px 4px;
    border-radius: 4px;
    text-decoration: underline;
  }
  @media (prefers-reduced-motion: reduce) {
    .control {
      transition: none;
    }
  }
`;
