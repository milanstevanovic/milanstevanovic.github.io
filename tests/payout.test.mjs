// Run with `npm test`. Cases are section 12 of the calculator spec.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PARAMS, calculate, fromGross, grossFromNet, annualTax, parseAmount, formatAmount,
} from '../src/lib/payout.ts';

const p = PARAMS[2026];
const base = { avg: 1_950_000, dependants: 0, under40: true };
const near = (actual, expected, label) =>
  assert.ok(Math.abs(actual - expected) <= 1, `${label}: got ${actual}, expected ${expected}`);
const check = (actual, expected, name) => {
  for (const [key, value] of Object.entries(expected)) near(actual[key], value, `${name}.${key}`);
};

test('A: default, 30.000 EUR at 116,5, regular net 100.000', () => {
  const input = { ...base, regularNet: 100_000, totalCost: 30_000 * 116.5 };
  const r = calculate(input, p);
  check(r.total, { b2: 3_495_000, employer: 111_022, b1: 3_383_978, employee: 145_831, tax: 334_976, net: 2_903_171 }, 'total');
  check(r.regular, { b2: 158_644, employer: 20_872, b1: 137_772, employee: 27_417, tax: 10_355, net: 100_000 }, 'regular');
  check(r.bonus, { b2: 3_336_356, employer: 90_150, b1: 3_246_206, employee: 118_415, tax: 324_621, net: 2_803_171 }, 'bonus');
  assert.equal(r.aboveCap, true);
  assert.equal(r.annual.extraTax, 0);
  assert.equal(calculate({ ...input, under40: false }, p).annual.extraTax, 0);
});

test('B: 10.000 EUR', () => {
  const r = calculate({ ...base, regularNet: 100_000, totalCost: 1_165_000 }, p);
  check(r.total, { b1: 1_053_978, employee: 145_831, tax: 101_976, net: 806_171 }, 'total');
  check(r.bonus, { net: 706_171, b2: 1_006_356 }, 'bonus');
});

test('C: below the cap', () => {
  const r = calculate({ ...base, regularNet: 100_000, totalCost: 500_000 }, p);
  check(r.total, { b1: 434_216, employer: 65_784, employee: 86_409, tax: 40_000, net: 307_808 }, 'total');
  check(r.bonus, { net: 207_808, b2: 341_356 }, 'bonus');
  assert.equal(r.aboveCap, false);
});

test('D: exactly at the cap', () => {
  const r = calculate({ ...base, regularNet: 100_000, totalCost: 843_842.23 }, p);
  check(r.total, { b1: 732_820, employer: 111_022, employee: 145_831, tax: 69_860, net: 517_129 }, 'total');
});

test('E: large payout, 100.000 EUR, regular net 300.000', () => {
  const input = { ...base, regularNet: 300_000, totalCost: 11_650_000 };
  const r = calculate(input, p);
  check(r.total, { b1: 11_538_978, employer: 111_022, employee: 145_831, tax: 1_150_476, net: 10_242_671 }, 'total');
  check(r.regular, { b1: 423_078, b2: 487_175, employee: 84_193, tax: 38_886 }, 'regular');
  check(r.bonus, { net: 9_942_671, b2: 11_162_825 }, 'bonus');
  near(r.annual.extraTax, 106_267, 'extraTax under 40');
  near(calculate({ ...input, under40: false }, p).annual.extraTax, 691_267, 'extraTax over 40');
});

test('annual tax: 15% applies above 6 times the average, not 3', () => {
  const o = { avg: 1_000_000, dependants: 0, under40: false };
  // income 3.4M over the threshold, deduction 0.4M, taxable 3M: all in the 10% band
  near(annualTax(6_400_000, o), 300_000, 'inside 10% band');
  // taxable 7M: 6M at 10% and 1M at 15%
  near(annualTax(10_400_000, o), 750_000, 'above 10% band');
});

test('net to bruto 1 to net round trip', () => {
  for (const net of [0, 20_000, 100_000, 900_000]) near(fromGross(grossFromNet(net, p), p).net, net, `net ${net}`);
});

test('state is what the company pays minus what the person gets', () => {
  const t = calculate({ ...base, regularNet: 100_000, totalCost: 3_495_000 }, p).total;
  near(t.state, t.employer + t.employee + t.tax, 'state');
});

test('currency conversion follows the rate', () => {
  assert.equal(formatAmount(30_000 * 116.5), '3.495.000');
  assert.equal(formatAmount(30_000 * 117), '3.510.000');
});

test('parse and format Serbian numbers', () => {
  assert.equal(parseAmount('30.000'), 30000);
  assert.equal(parseAmount('30000'), 30000);
  assert.equal(parseAmount('3.495.000'), 3495000);
  assert.equal(parseAmount('116,5'), 116.5);
  assert.equal(parseAmount('116.5'), 116.5);
  assert.equal(parseAmount('1.234,56'), 1234.56);
  assert.equal(parseAmount(' 1 000 '), 1000);
  assert.equal(parseAmount(''), null);
  assert.equal(parseAmount('abc'), null);
  assert.equal(parseAmount('-5'), null);
  assert.equal(formatAmount(3495000), '3.495.000');
  assert.equal(formatAmount(30000, 2), '30.000,00');
  assert.equal(formatAmount(83.07, 1), '83,1');
  assert.equal(formatAmount(999.6), '1.000');
  assert.equal(formatAmount(-0.2), '0');
});
