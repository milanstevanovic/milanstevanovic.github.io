// Year-end payout calculator for the owner-director of a Serbian DOO.
// Pure functions, no DOM access. All amounts are in RSD at full precision; round only for display.

export interface YearParams {
  /** Payroll tax rate, applied to bruto 1 minus the non-taxable amount. */
  taxRate: number;
  /** Neoporezivi iznos: monthly part of bruto 1 exempt from payroll tax. */
  nonTaxable: number;
  /** Employee contributions (PIO 14% + health 5.15% + unemployment 0.75%), up to the cap. */
  employeeRate: number;
  /** Employer contributions (PIO 10% + health 5.15%), up to the cap. */
  employerRate: number;
  /** Najviša mesečna osnovica: highest monthly base for contributions. */
  cap: number;
  /** Default RSD per EUR. The user's bank rate, not the NBS middle rate. */
  defaultRate: number;
  /** Average annual salary for the annual income tax. An estimate until the official figure is out. */
  avgAnnualSalary: number;
}

// These change every January. Add a year here, nowhere else.
// 2027: neoporezivi iznos rises to 37.369. The cap was projected at about 816.775 (confirm the
// official figure). Income tax changes adopted in 2026 apply from 1 January 2027: check them first.
export const PARAMS: Record<number, YearParams> = {
  2026: {
    taxRate: 0.1,
    nonTaxable: 34_221,
    employeeRate: 0.199,
    employerRate: 0.1515,
    cap: 732_820,
    defaultRate: 116.5,
    avgAnnualSalary: 1_950_000,
  },
};

export const CURRENT_YEAR = 2026;

export interface Breakdown {
  /** Bruto 2: total cost to the company. */
  b2: number;
  employer: number;
  /** Bruto 1: gross salary. */
  b1: number;
  employee: number;
  tax: number;
  net: number;
  /** Employer and employee contributions plus payroll tax. */
  state: number;
}

/** Everything else from bruto 1. */
export function fromGross(b1: number, p: YearParams): Breakdown {
  const base = Math.min(b1, p.cap);
  const employer = p.employerRate * base;
  const employee = p.employeeRate * base;
  const tax = Math.max(0, p.taxRate * (b1 - p.nonTaxable));
  const net = b1 - employee - tax;
  const b2 = b1 + employer;
  return { b2, employer, b1, employee, tax, net, state: b2 - net };
}

/** Bruto 1 from bruto 2 (the money leaving the company account). */
export function grossFromCost(b2: number, p: YearParams): number {
  const b1 = b2 / (1 + p.employerRate);
  return b1 > p.cap ? b2 - p.employerRate * p.cap : b1;
}

/** Bruto 1 from net pay. */
export function grossFromNet(net: number, p: YearParams): number {
  const { taxRate: tx, employeeRate: ee, nonTaxable: nt, cap } = p;
  let b1 = (net - tx * nt) / (1 - ee - tx);
  if (b1 > cap) b1 = (net + ee * cap - tx * nt) / (1 - tx);
  if (b1 < nt) b1 = net / (1 - ee);
  return b1;
}

export function subtract(a: Breakdown, b: Breakdown): Breakdown {
  return {
    b2: a.b2 - b.b2,
    employer: a.employer - b.employer,
    b1: a.b1 - b.b1,
    employee: a.employee - b.employee,
    tax: a.tax - b.tax,
    net: a.net - b.net,
    state: a.state - b.state,
  };
}

export interface AnnualOptions {
  /** Average annual salary. */
  avg: number;
  dependants: number;
  /** Under 40 on 31 December of the tax year. */
  under40: boolean;
}

/** Net income up to this amount carries no annual income tax. */
export function annualThreshold({ avg, under40 }: AnnualOptions): number {
  return (under40 ? 6 : 3) * avg;
}

/** Godišnji porez na dohodak građana, for a person whose only income is salary. */
export function annualTax(netIncome: number, o: AnnualOptions): number {
  const income = Math.max(0, netIncome - annualThreshold(o));
  const deduction = Math.min(0.5 * income, o.avg * (0.4 + 0.15 * o.dependants));
  const taxable = income - deduction;
  const band = 6 * o.avg;
  return taxable <= band ? 0.1 * taxable : 0.1 * band + 0.15 * (taxable - band);
}

export interface PayoutInput extends AnnualOptions {
  /** Regular monthly net salary. */
  regularNet: number;
  /** Bruto 2 of the whole payout month: salary and bonus together. */
  totalCost: number;
}

export interface PayoutResult {
  total: Breakdown;
  regular: Breakdown;
  /** Total minus regular, line by line: the marginal cost and yield of the bonus. */
  bonus: Breakdown;
  /** True when the total bruto 1 is above the contribution cap. */
  aboveCap: boolean;
  annual: {
    /** 11 regular net salaries plus the net of the payout month. */
    netIncome: number;
    threshold: number;
    /** Extra annual tax the following year, caused by the bonus. */
    extraTax: number;
    netAfter: number;
    stateAfter: number;
  };
}

export function calculate(input: PayoutInput, p: YearParams): PayoutResult {
  const total = fromGross(grossFromCost(input.totalCost, p), p);
  const regular = fromGross(grossFromNet(input.regularNet, p), p);
  const netIncome = 11 * regular.net + total.net;
  const extraTax = Math.max(0, annualTax(netIncome, input) - annualTax(12 * regular.net, input));
  return {
    total,
    regular,
    bonus: subtract(total, regular),
    aboveCap: total.b1 > p.cap,
    annual: {
      netIncome,
      threshold: annualThreshold(input),
      extraTax,
      netAfter: total.net - extraTax,
      stateAfter: total.state + extraTax,
    },
  };
}

// Serbian number format: dot for thousands, comma for decimals.

/** Parses what a person types: "30.000", "30000", "116,5", "116.5", "1.234,56". Null if not a number. */
export function parseAmount(text: string): number | null {
  let s = text.replace(/\s/g, '');
  if (s === '') return null;
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
  if (!/^\d*\.?\d+$|^\d+\.$/.test(s)) return null;
  return Number(s);
}

export function formatAmount(value: number, decimals = 0): string {
  const fixed = Math.abs(value).toFixed(decimals);
  const [int = '0', frac] = fixed.split('.');
  const grouped = int.replace(/\B(?=(\d{3})+$)/g, '.');
  const sign = value < 0 && Number(fixed) !== 0 ? '-' : '';
  return sign + grouped + (frac ? ',' + frac : '');
}
