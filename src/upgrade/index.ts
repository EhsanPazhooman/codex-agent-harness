import { observeUpgrade } from './planner';
import type { UpgradePlan } from './types';

export async function planUpgrade(root: string): Promise<UpgradePlan> {
  return (await observeUpgrade(root)).plan;
}

export { assessCompatibility, COMPATIBILITY_REGISTRY, validateCompatibilityRegistry } from './compatibility';
export { compareReleaseVersions, parseReleaseVersion } from './versions';
export { applyUpgrade } from './executor';
export { inspectUpgradeRecovery, recoverUpgrade } from './recovery';
export { UpgradeRefusal } from './journal';
export type { CompatibilityDecision, CompatibilityRegistry, DataProfile, ReleaseDefinition,
  ReleaseRelation, UpgradeEdge } from './compatibility';
export type { ReleaseVersion } from './versions';
export type { UpgradePlan, UpgradeResource, UpgradeReview, UpgradeResult, UpgradeRecoveryAction,
  UpgradeRecoveryDecision, UpgradeRecoveryReport, UpgradeRecoveryResult } from './types';
