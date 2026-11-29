import test from 'node:test';
import assert from 'node:assert/strict';
import { ResolutionBudget } from '../src/lib/render-quality';

test('automatic resolution uses sustained frame time with bounded hysteresis', () => {
  const budget = new ResolutionBudget(2, 'auto');
  assert.equal(budget.ratio, 1.5); assert.equal(budget.sample(30, true), false);
  assert.equal(budget.sample(30, true), true); assert.equal(budget.ratio, 1.35);
  for (let i = 0; i < 30; i++) budget.sample(40, true);
  assert.equal(budget.ratio, .75);
  for (let i = 0; i < 50; i++) budget.sample(16.7, true);
  assert.equal(budget.ratio, 1.25);
});

test('paused/transition samples and manual quality never change the resolution budget', () => {
  const auto = new ResolutionBudget(1, 'auto');
  for (let i = 0; i < 20; i++) auto.sample(200, false);
  assert.equal(auto.ratio, 1);
  for (const quality of ['detail', 'light'] as const) {
    const budget = new ResolutionBudget(2, quality), initial = budget.ratio;
    for (let i = 0; i < 20; i++) budget.sample(40, true);
    assert.equal(budget.ratio, initial);
  }
});
