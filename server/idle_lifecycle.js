/**
 * 统一的「按需待命 + 闲置自动释放 + 单飞冷启动」生命周期工具。
 *
 * 供 ttf_service（maple / qwen-qa）、asr_service、ocr_service、
 * translate_service、embed_service 共用，消除各服务各自手写 setTimeout / setInterval 的重复逻辑。
 */

export class IdleUnloadController {
  /**
   * @param {object} opts
   * @param {string} opts.name                  日志前缀
   * @param {() => number} opts.getTimeoutMin   返回当前闲置卸载分钟数（0 表示永不自动释放）
   * @param {() => boolean} opts.isRunning      返回底层进程是否存活
   * @param {() => void | Promise<void>} opts.onIdle  到点且无在途请求时触发释放
   * @param {() => number} [opts.getExternalInFlight] 额外的在途计数（如 pending Map size）
   */
  constructor({ name, getTimeoutMin, isRunning, onIdle, getExternalInFlight }) {
    this.name = name || 'Service';
    this.getTimeoutMin = getTimeoutMin;
    this.isRunning = isRunning;
    this.onIdle = onIdle;
    this.getExternalInFlight = getExternalInFlight || (() => 0);
    this.inFlight = 0;
    this.lastUsedAt = 0;
    this.timer = null;
  }

  activeCount() {
    return this.inFlight + Math.max(0, Number(this.getExternalInFlight()) || 0);
  }

  beginRequest() {
    this.inFlight += 1;
    this.lastUsedAt = Date.now();
    this.cancel();
  }

  endRequest() {
    this.inFlight = Math.max(0, this.inFlight - 1);
    this.lastUsedAt = Date.now();
    if (this.activeCount() === 0) {
      this.touch();
    }
  }

  /** 刷新闲置计时器；若当前有在途请求或 timeoutMin <= 0 则不安排卸载 */
  touch() {
    this.lastUsedAt = Date.now();
    this.cancel();
    const minutes = Number(this.getTimeoutMin()) || 0;
    if (minutes <= 0) return;

    const delayMs = minutes * 60_000;
    this.timer = setTimeout(() => {
      this.timer = null;
      if (!this.isRunning()) return;
      if (this.activeCount() > 0) {
        this.touch();
        return;
      }
      const idleMs = Date.now() - (this.lastUsedAt || 0);
      if (idleMs < delayMs) {
        this.touch();
        return;
      }
      console.log(`[${this.name}] 闲置 ${minutes} 分钟，自动释放进程回到待命状态 (standby)`);
      Promise.resolve(this.onIdle()).catch((err) => {
        console.warn(`[${this.name}] 闲置释放失败:`, err?.message || err);
      });
    }, delayMs);
    this.timer.unref?.();
  }

  /** 修改超时配置后立即重排计时器 */
  reschedule() {
    if (this.isRunning() && this.activeCount() === 0) {
      this.touch();
    } else if ((Number(this.getTimeoutMin()) || 0) <= 0) {
      this.cancel();
    }
  }

  cancel() {
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
  }
}

/**
 * 并发单飞（singleflight）冷启动控制器：
 * 多个并发请求同时到达待命服务时，共享同一个启动 Promise，避免重复拉起进程。
 */
export class SingleflightRunner {
  constructor() {
    this.inflight = new Map();
  }

  run(key, fn) {
    const k = String(key || 'default');
    const existing = this.inflight.get(k);
    if (existing) return existing;
    const p = Promise.resolve()
      .then(() => fn())
      .finally(() => {
        if (this.inflight.get(k) === p) {
          this.inflight.delete(k);
        }
      });
    this.inflight.set(k, p);
    return p;
  }

  isRunning(key) {
    return this.inflight.has(String(key || 'default'));
  }
}
