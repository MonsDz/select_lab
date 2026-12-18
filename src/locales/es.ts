import type { SelectLabTexts } from '../core/types';
import type { DateTexts } from '../date/texts';

/** Spanish texts for the selects: `select.texts = select` (the default is English). */
export const select: SelectLabTexts = {
  loading: 'Cargando…',
  error: 'No se pudo cargar',
  retry: 'Reintentar',
  empty: 'Sin resultados',
  remove: 'Quitar',
  required: 'Elige una opción.',
};

/** Spanish texts for `<select-lab-date>`: `dateField.texts = date`. */
export const date: DateTexts = {
  openCalendar: 'Elegir fecha',
  prevMonth: 'Mes anterior',
  nextMonth: 'Mes siguiente',
  prevYear: 'Año anterior',
  nextYear: 'Año siguiente',
  today: 'Hoy',
  thisWeek: 'Esta semana',
  thisMonth: 'Este mes',
  last30Days: 'Últimos 30 días',
  chooseEnd: 'Ahora elige la fecha final.',
  loading: 'Cargando los días disponibles…',
  error: 'No se pudieron cargar los días disponibles',
  retry: 'Reintentar',
  day: 'dd',
  month: 'mm',
  year: 'aaaa',
  required: 'Escribe una fecha.',
  badInput: 'Escribe una fecha válida.',
  rangeUnderflow: 'Elige una fecha a partir del {date}.',
  rangeOverflow: 'Elige una fecha hasta el {date}.',
  unavailable: 'Ese día no está disponible.',
};
