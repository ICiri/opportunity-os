import {describe, expect, it} from 'vitest';
import {orderReviewQueue} from '../src/lib/applications/review-order';
import {APPLICATION_BATCH_LIMIT, assessFractionalTarget} from '../src/lib/applications/targeting';
import type {CvDecision} from '../src/lib/cv-agent/role-fit';

function candidate(id: string, hours: number | null = 10, cvScore = 80, decision: CvDecision = 'GOOD_MATCH') {
  return {
    id,
    target: {eligible: true, track: 'ADDITIONAL_FREELANCE' as const, weeklyHours: hours},
    roleFit: {decision, cvScore},
    roleFitOverridden: false,
    previouslyContacted: false,
  };
}

describe('application review order', () => {
  it('surfaces a ready role before paginating past 20 blocked or contacted listings', () => {
    const blocked = Array.from({length: APPLICATION_BATCH_LIMIT}, (_, i) => ({
      ...candidate(String(i), 5, 99, 'BLOCKED_HARD_GAP'),
      previouslyContacted: i % 2 === 0,
      roleFitOverridden: i % 2 === 0,
    }));
    const jobs = [...blocked, candidate('ready', 30)];
    expect(orderReviewQueue(jobs, 'ADDITIONAL_FREELANCE', 10)[0].id).toBe('ready');
    expect(jobs[0].id).toBe('0');
  });
  it('orders stated hours within budget, unknown and over budget, with evidence breaking ties', () => {
    const jobs = [
      candidate('twenty', 20, 95),
      candidate('unknown', null, 99),
      candidate('ten', 10, 80),
      candidate('five', 5, 90),
    ];
    const ids = (budget: number) => orderReviewQueue(jobs, 'ADDITIONAL_FREELANCE', budget).map((job) => job.id);
    expect(ids(10)).toEqual(['five', 'ten', 'unknown', 'twenty']);
    expect(ids(20)).toEqual(['twenty', 'five', 'ten', 'unknown']);
  });
  it('honours exact overrides, keeps upstream tie order and separates full-time jobs', () => {
    const overridden = {...candidate('override', 8, 80, 'BLOCKED_HARD_GAP'), roleFitOverridden: true};
    const full = {...candidate('full', 40), target: {eligible: true, track: 'FULL_TIME' as const, weeklyHours: 40}};
    const jobs = [candidate('blocked', 8, 99, 'BORDERLINE'), overridden, candidate('tie', 10), full];
    expect(orderReviewQueue(jobs, 'ADDITIONAL_FREELANCE', 10).map((job) => job.id)).toEqual([
      'override',
      'tie',
      'blocked',
    ]);
    expect(
      orderReviewQueue(
        [
          full,
          {...full, id: 'better', roleFit: {...full.roleFit, cvScore: 90}, target: {...full.target, weeklyHours: 50}},
        ],
        'FULL_TIME',
        5,
      )[0].id,
    ).toBe('better');
  });
  it('reads compact hour ranges and fractional hours without treating daily hours as weekly', () => {
    const hours = (description: string) =>
      assessFractionalTarget({description, title: 'Developer', location: 'Remote'}).weeklyHours;
    expect(hours('8–12 h/week')).toBe(12);
    expect(hours('7,5 hours a week')).toBe(7.5);
    expect(hours('4 hrs/day')).toBeNull();
  });
});
