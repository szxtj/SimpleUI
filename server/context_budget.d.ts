export type CalibrationProvider = 'ttf' | 'watershed' | 'maple' | 'qwen-qa' | 'deepseek';

export const CALIBRATION_PROVIDERS: readonly CalibrationProvider[];

export function createDefaultCalibrationFactors(): Record<CalibrationProvider, number>;
export function normalizeBudgetProvider(provider?: string): CalibrationProvider;
export function supportsVisionForProvider(provider?: string): boolean;

export interface PromptBudgetInfo {
  maxContext: number;
  reservedOutputTokens: number;
  availablePromptBudget: number;
  triggerThreshold: number;
  targetThreshold: number;
}

export function computePromptBudget(maxContext: number, maxTokens?: number): PromptBudgetInfo;
export function updateCalibrationFactor(
  prevFactor: number | undefined,
  realTokens: number,
  rawEstimatedTokens: number
): number;
export function applyCalibration(
  tokens: number,
  provider?: string,
  factors?: Partial<Record<CalibrationProvider, number>> | null
): number;
export function estimateTextTokens(text: string, provider?: string): number;
export function estimateImageTokens(imageCount: number, provider?: string): number;
export function estimateHistoryTokens(
  messages: Array<{ role?: string; content?: string; images?: string[] } | null | undefined>,
  systemPrompt?: string,
  provider?: string
): number;

export interface ActiveContextOptions {
  systemPrompt?: string;
  maxContext?: number;
  maxTokens?: number;
  provider?: string;
  calibrationFactors?: Partial<Record<CalibrationProvider, number>> | null;
}

export function selectActiveContextMessages<T extends { role?: string; content?: string; images?: string[] }>(
  messages: T[],
  opts?: ActiveContextOptions
): T[];

export function truncateTextToTokenBudget(
  text: string,
  maxTokens: number,
  provider?: string
): string;
