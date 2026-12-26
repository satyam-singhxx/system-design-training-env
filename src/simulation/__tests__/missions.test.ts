import { describe, expect, it } from 'vitest';
import { computeReplicaLagSec } from '../engine';
import { evaluateMission, MISSIONS } from '../missions';

describe('Mission solvability proofs (Milestone 3)', () => {
  it('proves replica lag formula 0.1 / (1 - min(util, 0.95))', () => {
    expect(computeReplicaLagSec(0, false)).toBeCloseTo(0.1, 5);
    expect(computeReplicaLagSec(0.5, false)).toBeCloseTo(0.2, 5);
    expect(computeReplicaLagSec(0.95, false)).toBeCloseTo(2.0, 5);
    expect(computeReplicaLagSec(1.2, false)).toBeCloseTo(2.0, 5);
    expect(computeReplicaLagSec(0.95, true)).toBe(0);
  });

  for (const mission of MISSIONS) {
    it(`Mission ${mission.id} (${mission.title}): starter fails and reference solution PASSES`, () => {
      const starterRes = evaluateMission(mission.id, mission.starterTopology);
      expect(starterRes.passed).toBe(false);

      const solRes = evaluateMission(mission.id, mission.referenceSolution);
      expect(solRes.passed).toBe(true);
      expect(solRes.checks.every((c) => c.pass)).toBe(true);
    });
  }

  it('Mission 3 starter fails clearly (>= 15% peak errors) and passes with request coalescing', () => {
    const m3 = MISSIONS.find((m) => m.id === 3)!;
    const starterRes = evaluateMission(3, m3.starterTopology);
    expect(starterRes.passed).toBe(false);
    const peakPct = parseFloat(starterRes.checks[0]!.actual.replace('%', ''));
    expect(peakPct).toBeGreaterThanOrEqual(15);

    const solRes = evaluateMission(3, m3.referenceSolution);
    expect(solRes.passed).toBe(true);
    const solPeakPct = parseFloat(solRes.checks[0]!.actual.replace('%', ''));
    expect(solPeakPct).toBe(0);
  });

  it('Mission 5 specifically fails with 5 workers (1,000/s) and passes with 6 workers (1,200/s)', () => {
    const m5 = MISSIONS.find((m) => m.id === 5)!;
    const fiveWorkers = evaluateMission(5, { ...m5.referenceSolution, worker: 5 });
    expect(fiveWorkers.passed).toBe(false);
    const sixWorkers = evaluateMission(5, { ...m5.referenceSolution, worker: 6 });
    expect(sixWorkers.passed).toBe(true);
  });
});
