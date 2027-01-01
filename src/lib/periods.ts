import { isMonth, monthTitle } from './dates.ts';

/** Un resumen es de un año, «2026», o de un mes, «2026-12». */
export const isPeriod = (value: string) => isMonth(value.length === 4 ? `${value}-01` : value);
export const isYear = (period: string) => period.length === 4;

export const periodTitle = (period: string) => (isYear(period) ? `Año ${period}` : monthTitle(period));
/** Para usarlo dentro de una frase: «diciembre de 2026», «2026». */
export const periodName = (period: string) => (isYear(period) ? period : monthTitle(period).toLowerCase());
