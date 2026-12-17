import { describe, expect, it } from 'vitest';
import { mealForTime } from './FoodLog';
import { doctorReasons } from './StoolLog';

describe('meal guess', () => {
  it('guesses the meal from the time', () => {
    expect(mealForTime('07:45')).toBe('breakfast');
    expect(mealForTime('12:15')).toBe('lunch');
    expect(mealForTime('18:30')).toBe('dinner');
    expect(mealForTime('22:00')).toBe('snack');
    expect(mealForTime('02:00')).toBe('snack');
  });
});

describe('blood thinner reminder', () => {
  it('fires for black, red, or any blood, and not otherwise', () => {
    expect(doctorReasons({ color: 'brown', blood: 'none' })).toEqual([]);
    expect(doctorReasons({ color: 'black', blood: 'none' })).toEqual(['it was black']);
    expect(doctorReasons({ color: 'red', blood: 'mixed' })).toEqual(['it was red or maroon', 'there was blood mixed in']);
    expect(doctorReasons({ color: 'green', blood: 'tar' })).toEqual(['it was black and sticky (tar)']);
  });
});
