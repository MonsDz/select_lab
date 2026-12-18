/** Every text the date field shows or announces, for translation. `{date}` stands for a date. */
export interface DateTexts {
  /** The button that opens the calendar. */
  openCalendar: string;
  prevMonth: string;
  nextMonth: string;
  prevYear: string;
  nextYear: string;
  /** Range shortcuts. */
  today: string;
  thisWeek: string;
  thisMonth: string;
  last30Days: string;
  /** Announced after the first day of a range is chosen. */
  chooseEnd: string;
  /** While the available days of a month load, and when they fail. */
  loading: string;
  error: string;
  retry: string;
  /** The letters of the format hint, «dd/mm/aaaa». */
  day: string;
  month: string;
  year: string;
  /** Validation messages. */
  required: string;
  badInput: string;
  rangeUnderflow: string;
  rangeOverflow: string;
  unavailable: string;
}

export const DATE_TEXTS: DateTexts = {
  openCalendar: 'Choose date',
  prevMonth: 'Previous month',
  nextMonth: 'Next month',
  prevYear: 'Previous year',
  nextYear: 'Next year',
  today: 'Today',
  thisWeek: 'This week',
  thisMonth: 'This month',
  last30Days: 'Last 30 days',
  chooseEnd: 'Now choose the end date.',
  loading: 'Loading the available days…',
  error: 'Could not load the available days',
  retry: 'Retry',
  day: 'dd',
  month: 'mm',
  year: 'yyyy',
  required: 'Please enter a date.',
  badInput: 'Enter a valid date.',
  rangeUnderflow: 'Choose a date on or after {date}.',
  rangeOverflow: 'Choose a date on or before {date}.',
  unavailable: 'That day is not available.',
};
