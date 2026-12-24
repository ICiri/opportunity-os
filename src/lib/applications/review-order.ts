import type {CvDecision, RoleFitAnalysis} from '../cv-agent/role-fit';
import type {TargetDecision} from './targeting';

type ReviewCandidate = {
  target: Pick<TargetDecision, 'eligible' | 'track' | 'weeklyHours'>;
  roleFit: Pick<RoleFitAnalysis, 'decision' | 'cvScore'>;
  roleFitOverridden: boolean;
  previouslyContacted: boolean;
};

export function canEnterApplicationBatch(decision: CvDecision, hasExactAuditedOverride: boolean) {
  return ['EXCELLENT_MATCH', 'GOOD_MATCH'].includes(decision) || hasExactAuditedOverride;
}

export function readyForReview(candidate: ReviewCandidate) {
  return (
    candidate.target.eligible &&
    !candidate.previouslyContacted &&
    canEnterApplicationBatch(candidate.roleFit.decision, candidate.roleFitOverridden)
  );
}

function hoursRank(hours: number | null, budget: number) {
  if (hours === null) return 1;
  return hours <= budget ? 0 : 2;
}

export function orderReviewQueue<T extends ReviewCandidate>(
  candidates: T[],
  track: 'FULL_TIME' | 'ADDITIONAL_FREELANCE',
  weeklyBudget: number,
) {
  return candidates
    .filter((candidate) => candidate.target.track === track)
    .sort((left, right) => {
      const leftReady = readyForReview(left);
      const rightReady = readyForReview(right);
      if (leftReady !== rightReady) return leftReady ? -1 : 1;
      if (!leftReady) return 0;
      const capacityOrder =
        track === 'ADDITIONAL_FREELANCE'
          ? hoursRank(left.target.weeklyHours, weeklyBudget) - hoursRank(right.target.weeklyHours, weeklyBudget)
          : 0;
      return capacityOrder || right.roleFit.cvScore - left.roleFit.cvScore;
    });
}
