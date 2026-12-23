/**
 * 统一的 Chat Model 请求协议层 —— 供对话（session_service.js）与
 * 快速翻译详解模式（translate_service.js）共用同一份底层映射。
 *
 * 新增或修改任意模型引擎的 model 字段 / 思考开关协议时，只需改这一处，
 * 彻底避免「对话修了、翻译漏改」的问题。
 */

export function normalizeProtocolTarget(providerOrEngine) {
  const raw = String(providerOrEngine || '').toLowerCase();
  if (raw === 'deepseek') return 'deepseek';
  if (raw === 'qwen-qa') return 'qwen-qa';
  if (raw === 'maple' || raw === 'maple-mlx') return 'maple';
  if (raw === 'watershed') return 'watershed';
  if (raw === 'ttf' || raw === 'turbo-fieldfare') return 'ttf';
  return 'qwen-qa';
}

export const DEFAULT_WIRE_MODELS = {
  ttf: 'gemma-4-26b-a4b-it',
  watershed: 'qwen4-35b-a3b-4bit',
  maple: 'default_model',
  'qwen-qa': 'Qwen3.5-9B-MLX-4bit',
  deepseek: 'deepseek-flash',
};

/**
 * 解析发给各上游服务的 `model` 字段：
 *  - maple / maple-mlx: 单模型服务，固定发 'default_model'
 *  - qwen-qa (mlx_vlm.server): 把 model 当加载凭据，必须发本地权重目录绝对路径
 *    （否则会被当成 HuggingFace repo id 联网拉取，触发 401/404）
 *  - 其它: 使用传入 modelId，缺失时回落默认值
 */
export function resolveWireModel(providerOrEngine, requestedModelId = '', ttfService = null) {
  const target = normalizeProtocolTarget(providerOrEngine);
  if (target === 'maple') return 'default_model';
  if (target === 'qwen-qa') {
    const localDir = ttfService?.qwenQaDirs?.()?.modelDir;
    if (localDir) return localDir;
    return requestedModelId || DEFAULT_WIRE_MODELS['qwen-qa'];
  }
  return requestedModelId || DEFAULT_WIRE_MODELS[target];
}

/**
 * 按各引擎真实协议写入「思考开关 / 推理强度」字段：
 *  - deepseek: thinking.type = 'enabled'|'disabled' (+ reasoning_effort: low|high|max)
 *  - qwen-qa (mlx_vlm.server): 仅认顶层 enable_thinking 布尔值（不认 reasoning_effort）
 *  - maple (mlx_lm.server): 模板写死 <think>，不发思考控制字段
 *  - ttf / watershed: chat_template_kwargs.enable_thinking + reasoning_effort
 */
export function applyThinkingProtocol(
  payload,
  providerOrEngine,
  { enabled = false, reasoningEffort = undefined } = {}
) {
  const target = normalizeProtocolTarget(providerOrEngine);

  if (target === 'deepseek') {
    if (enabled) {
      payload.thinking = { type: 'enabled' };
      payload.reasoning_effort =
        reasoningEffort === 'low' || reasoningEffort === 'high' || reasoningEffort === 'max'
          ? reasoningEffort
          : 'high';
    } else {
      payload.thinking = { type: 'disabled' };
    }
    return payload;
  }

  if (target === 'qwen-qa') {
    payload.enable_thinking = Boolean(enabled);
    return payload;
  }

  if (target === 'maple') {
    // Maple 的 chat template 无条件写死 <think>，服务端只读已知字段，不发无效字段
    return payload;
  }

  const watershedMode = target === 'watershed';
  if (enabled) {
    payload.chat_template_kwargs = { enable_thinking: true };
    if (watershedMode) {
      payload.reasoning_effort =
        reasoningEffort === 'low' || reasoningEffort === 'high' || reasoningEffort === 'xhigh'
          ? reasoningEffort
          : reasoningEffort === 'medium'
          ? 'high'
          : 'low';
    } else {
      payload.reasoning_effort = reasoningEffort || 'high';
    }
  } else {
    payload.chat_template_kwargs = { enable_thinking: false };
    payload.reasoning_effort = 'none';
  }
  return payload;
}

/** 剥离 <think>...</think> 及未闭合的 <think> 尾部 */
export function stripThinkTags(text) {
  let out = String(text || '');
  out = out.replace(/<think>[\s\S]*?<\/think>/gi, '');
  if (out.includes('</think>')) {
    out = out.split('</think>').pop() || '';
  }
  // 若仍残留未闭合的 <think>（例如被 max_tokens 截断在思考阶段），直接剔除以免泄露出译文区
  const openIdx = out.search(/<think>/i);
  if (openIdx !== -1) {
    out = out.slice(0, openIdx);
  }
  return out.trim();
}
