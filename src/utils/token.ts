import { ChatMessage } from '../types/chat';
import {
  type CalibrationProvider,
  createDefaultCalibrationFactors,
  normalizeBudgetProvider,
  computePromptBudget,
  updateCalibrationFactor,
  applyCalibration,
  estimateTextTokens as sharedEstimateTextTokens,
  estimateImageTokens as sharedEstimateImageTokens,
  estimateHistoryTokens as sharedEstimateHistoryTokens,
} from '../../server/context_budget.js';

export type { CalibrationProvider };
export { computePromptBudget, normalizeBudgetProvider };

/**
 * 5 个模型源完全独立隔离的校准系数（无 local 共享回落、无已移除的 custom）。
 */
const calibrationFactors: Record<CalibrationProvider, number> = createDefaultCalibrationFactors();

export function setTokenCalibration(
  realTokens: number,
  rawEstimatedTokens: number,
  provider: string = 'ttf'
): void {
  const key = normalizeBudgetProvider(provider);
  calibrationFactors[key] = updateCalibrationFactor(
    calibrationFactors[key],
    realTokens,
    rawEstimatedTokens
  );
}

export function getTokenCalibration(provider: string = 'ttf'): number {
  const key = normalizeBudgetProvider(provider);
  return calibrationFactors[key] || 1.0;
}

export function getCalibrationFactorsSnapshot(): Record<CalibrationProvider, number> {
  return { ...calibrationFactors };
}

/** 从服务端快照同步各 Provider 的分词器校准系数（忽略旧版 local/custom 键） */
export function syncCalibrationFactors(
  factors?: Partial<Record<string, number>>
): void {
  if (!factors || typeof factors !== 'object') return;
  for (const key of Object.keys(calibrationFactors) as CalibrationProvider[]) {
    const v = factors[key];
    if (typeof v === 'number' && v >= 0.5 && v <= 2.5) {
      calibrationFactors[key] = v;
    }
  }
}

export function applyTokenCalibration(tokens: number, provider: string = 'ttf'): number {
  return applyCalibration(tokens, provider, calibrationFactors);
}

export function estimateTextTokens(text: string, provider: string = 'ttf'): number {
  return sharedEstimateTextTokens(text, provider);
}

export function estimateImageTokens(imageCount: number, provider: string = 'ttf'): number {
  return sharedEstimateImageTokens(imageCount, provider);
}

export function estimateHistoryTokens(
  messages: Array<Partial<ChatMessage>>,
  systemPrompt?: string,
  provider: string = 'ttf'
): number {
  return sharedEstimateHistoryTokens(messages, systemPrompt, provider);
}
