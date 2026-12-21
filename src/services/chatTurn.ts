// 会话级参数装配 + 上下文窗口修剪（主窗口与 Spotlight 浮窗共用的问答辅助逻辑）。
//
// 核心计算与服务端共用 server/context_budget.js，保证两端 100% 一致。

import { AppSettings, ChatMessage } from '../types/chat';
import { selectActiveContextMessages } from '../../server/context_budget.js';
import { getCalibrationFactorsSnapshot } from '../utils/token';

/** 会话级参数装配：把会话级的思考 / 知识库开关覆盖到全局设置上。 */
export function buildSessionSettings(
  settings: AppSettings,
  enableThinking: boolean,
  enableWikiSearch: boolean
): AppSettings {
  return { ...settings, enableThinking, enableWikiSearch };
}

export interface SlidingWindowOptions {
  systemPrompt?: string;
  maxContext?: number;
  maxTokens?: number;
  provider?: string;
}

/**
 * 获取活跃上下文消息窗口（委托 server/context_budget.js 统一实现）。
 */
export function getActiveContextMessages(
  messages: ChatMessage[],
  opts?: SlidingWindowOptions
): ChatMessage[] {
  if (!messages || messages.length === 0 || !opts?.maxContext) {
    return messages;
  }
  return selectActiveContextMessages(messages, {
    ...opts,
    calibrationFactors: getCalibrationFactorsSnapshot(),
  });
}
