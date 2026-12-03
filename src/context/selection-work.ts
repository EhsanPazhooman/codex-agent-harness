import { QUERY_WORK_LIMIT, type QueryBudget } from './budget';

export const workRefused = Symbol('selection work refused');

export function reserve(admitted: boolean): void {
 if (!admitted) throw workRefused;
}

export function reserveUnits(budget: QueryBudget, units: number, rate: number): void {
 reserve(units <= Math.floor((QUERY_WORK_LIMIT - budget.work) / rate));
 reserve(budget.charge(units * rate));
}
