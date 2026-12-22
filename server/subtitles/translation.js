// Index-Translate-2B Q4_K_M 官方基准单句翻译引擎 (via llama-server)

import http from 'http';
import { SubtitleError } from './ml_helper.js';

const SOURCE_NAMES = { en: '英语', zh: '中文', ja: '日文' };
const TARGET_NAMES = { en: '英文', zh: '中文', ja: '日文' };

function cleanTranslation(text) {
  if (!text || typeof text !== 'string') return '';
  let out = text.replace(/<think>[\s\S]*?<\/think>/gi, '');
  if (out.includes('</think>')) {
    out = out.split('</think>').pop();
  }
  return out.replace(/^<think>/i, '').trim();
}


export class TranslationEngine {
  constructor({ port = 1249, timeoutMs = 15000, maxTokens = 128, slotId = null } = {}) {
    this.port = port;
    this.timeoutMs = timeoutMs;
    // 字幕是逐句翻译，128 足够；快速翻译整段选区时按块长度放大这个上限。
    this.maxTokens = maxTokens;
    // 共享双槽 llama-server 时的槽位编号（字幕 0 / 快速翻译 1），避免互相冲掉前缀缓存。
    this.slotId = Number.isInteger(slotId) && slotId >= 0 ? slotId : null;
  }

  translate(text, sourceLang, targetLang, options = {}) {
    const source = String(text || '').trim();
    if (!source) return Promise.reject(new SubtitleError('translation', 'EMPTY_SOURCE', '空句子'));
    if (targetLang === 'none') return Promise.resolve('');
    const sourceName = SOURCE_NAMES[sourceLang];
    const targetName = TARGET_NAMES[targetLang];
    if (!sourceName || !targetName) {
      return Promise.reject(
        new SubtitleError('translation', 'UNSUPPORTED_LANGUAGE', `${sourceLang}->${targetLang}`)
      );
    }

    // Index-Translate-2B 官方基准翻译提示词（无幻觉、200ms 高速、无 prompt 指令反刍）
    const prompt =
      `请将以下${sourceName}文本翻译为${targetName}，直接输出翻译结果，不要进行任何解释。\n\n` +
      source;

    const slotId =
      Number.isInteger(options.slotId) && options.slotId >= 0 ? options.slotId : this.slotId;
    const payload = {
      messages: [{ role: 'user', content: prompt }],
      max_tokens: options.maxTokens || this.maxTokens,
      temperature: 0,
      chat_template_kwargs: { enable_thinking: false },
    };
    if (slotId !== null) {
      payload.id_slot = slotId;
    }
    const body = JSON.stringify(payload);

    return new Promise((resolve, reject) => {
      const req = http.request(
        {
          hostname: '127.0.0.1',
          port: this.port,
          path: '/v1/chat/completions',
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Content-Length': Buffer.byteLength(body),
          },
          timeout: this.timeoutMs,
        },
        (res) => {
          let data = '';
          res.on('data', (c) => (data += c));
          res.on('end', () => {
            if (res.statusCode !== 200) {
              reject(
                new SubtitleError(
                  'translation',
                  'TRANSLATION_HTTP_ERROR',
                  `翻译服务 HTTP ${res.statusCode}: ${data.slice(0, 300)}`
                )
              );
              return;
            }
            let json;
            try {
              json = JSON.parse(data);
            } catch {
              reject(
                new SubtitleError('translation', 'TRANSLATION_BAD_JSON', data.slice(0, 300))
              );
              return;
            }
            const choice = json.choices?.[0];
            const rawContent = choice?.message?.content;
            if (choice?.finish_reason !== 'stop') {
              reject(
                new SubtitleError(
                  'translation',
                  'TRANSLATION_TRUNCATED',
                  `finish_reason=${choice?.finish_reason ?? 'missing'}`
                )
              );
              return;
            }
            const cleaned = cleanTranslation(rawContent);
            if (!cleaned) {
              reject(new SubtitleError('translation', 'TRANSLATION_EMPTY', '翻译结果为空'));
              return;
            }
            resolve(cleaned);
          });
        }
      );
      req.on('error', (err) =>
        reject(new SubtitleError('translation', 'TRANSLATION_REQUEST_FAILED', err.message))
      );
      req.setTimeout(this.timeoutMs, () => {
        req.destroy();
        reject(new SubtitleError('translation', 'TRANSLATION_TIMEOUT', '翻译请求超时'));
      });
      req.write(body);
      req.end();
    });
  }
}
