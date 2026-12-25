import Cocoa
import AVFoundation
import ApplicationServices
import CoreGraphics

/// 语音输入状态（驱动屏幕底部悬浮 UI 的外观）
enum VoiceInputState: String {
    case idle
    case recording
    case transcribing
    case done
    case error
}

/// 全局语音输入（长按右侧 Command 键）
///
/// 交互契约（用户需求）：
///   - 在**全系统任何输入框**长按右 ⌘ → 录音 → 转写 → 直接写入该输入框；
///   - 焦点**不在**输入框时 → 转写后直接复制到剪贴板（一键复制）；
///   - 录音 / 转写 / 完成 的状态实时推给屏幕底部居中的悬浮胶囊 UI。
///
/// 实现要点：
///   1. 右 ⌘ 是**修饰键**，不是普通热键，因此不能用 RegisterEventHotKey；
///      改为在会话级事件流上挂一个只读 CGEventTap，监听 flagsChanged（keyCode 54）
///      与 keyDown——长按超过阈值即进入录音；若期间按下了任何其它键（说明是 ⌘C 这类
///      组合键）则立刻取消，绝不抢用户的组合键。
///   2. 录音用 AVAudioEngine，硬件格式经 AVAudioConverter 转 16kHz 单声道 Int16，
///      再封装成 WAV 交给本地代理的 /api/asr/transcribe（Node 侧再转给 audiocpp）。
///      **每次采集都新建一个 AVAudioEngine**：tap 是挂在 node 上的，而 installTap 在
///      「bus 0 已存在 tap」时会抛 ObjC 异常（`nullptr == Tap()`），Swift 抓不到直接 abort。
///      采集结束就把整个引擎丢掉，tap 随 engine 一起消亡 —— 不依赖任何 flag 记账。
///      （2026-10-25 崩溃复盘：重试第二次在 installTap 处 abort。）
///   3. 是否「在输入框中」用辅助功能（AXUIElement）判定：先看角色是否文本类控件，
///      否则回退到「有选中文本范围且 value 可写」。
///   4. 写入方式：把文本放剪贴板后合成 ⌘V —— 与系统听写一致，兼容所有 App；
///      不在输入框时只放剪贴板（即「一键复制」）。
///
/// 权限（三件套，缺一不可）：
///   - 麦克风（AVCaptureDevice）：录音；
///   - 辅助功能（AXIsProcessTrusted）：读焦点控件 + 合成 ⌘V；
///   - 输入监控（CGPreflightListenEventAccess）：挂全局只读事件监听。
class VoiceInputManager {
    static let shared = VoiceInputManager()

    /// 把转写结果插入本 App 自身输入框时，由 MainWindowController 监听并桥给前端
    static let insertTextNotification = Notification.Name("SimpleUIVoiceInsertText")

    /// 状态变化回调：(状态, 音量 0~1, 文本/错误信息, 落点 paste|copy|insert)
    var onStateChange: ((VoiceInputState, Float, String?, String?) -> Void)?

    /// 右 ⌘ 长按触发阈值（秒）——低于此值视为普通修饰键，不触发
    private let holdThreshold: TimeInterval = 0.35
    /// 录音时长下限：过短（误触）直接丢弃
    private let minRecordingDuration: TimeInterval = 0.3

    private let rightCommandKeyCode: Int64 = 54

    // 事件监听
    private var eventTap: CFMachPort?
    private var runLoopSource: CFRunLoopSource?
    private var globalMonitors: [Any] = []

    // 长按与延时状态机
    private var rightCommandDown = false
    private var holdWorkItem: DispatchWorkItem?
    private var trailingStopWorkItem: DispatchWorkItem?
    private var isCapturing = false
    private var recordingStartedAt: Date?

    // 录音（预分配 100 秒 @ 16kHz 单声道 Int16 = 1,600,000 采样点，~3.2 MB）
    private static let maxSampleCapacity = 100 * 16000
    private var pcmBuffer = [Int16](repeating: 0, count: maxSampleCapacity)
    private var pcmSampleCount: Int = 0
    /// 当前这次采集使用的引擎；每次采集新建、采集结束即丢弃（见 startRecording 注释）
    private var audioEngine: AVAudioEngine?
    private var converter: AVAudioConverter?
    private var convOutBuffer: AVAudioPCMBuffer?
    /// converter 是按「tap 回调里拿到的真实 buffer 格式」建立的，这里记下它对应的输入格式
    private var converterInputFormat: AVAudioFormat?
    private let audioLock = NSLock()
    private var samplesLock = NSLock()
    private var lastLevelEmit = Date.distantPast
    /// 采集启动过程中的保护位：此时不能因为配置变更把刚起来的引擎拆掉
    private var isStartingCapture = false

    // 流式 ASR 会话与实时状态
    private var activeLiveSession: LiveAsrSession?
    private var currentLiveText: String = ""
    private var currentLevel: Float = 0
    private var lastStreamedSampleIndex: Int = 0

    /// 落点规则（用户 2026-09-29 定，两条，不再探测焦点是否为输入框）：
    ///   焦点在本 App  → 前端桥直接插入光标处，**不动剪贴板**；
    ///   焦点在其它 App → 剪贴板 + 合成 ⌘V 粘贴。
    /// 之所以不再做「焦点是不是输入框」的判定：Electron / Web 类 App 的系统级 AX 焦点查询
    /// 会直接失败（实测 role=<no-focused-element>），任何基于该判定的门槛都会让这类 App 不可用。

    private init() {}

    // MARK: - 生命周期

    /// 安装全局监听（App 启动时调用一次）
    func install() {
        installEventTap()
        // 权限是「事后才授予」的常态：用户在系统设置里勾选后回到本 App，
        // 必须重新安装监听才会真正生效（无权限时 tap 创建失败、兜底监视器也静默失效）。
        NotificationCenter.default.addObserver(
            self,
            selector: #selector(applicationDidBecomeActive),
            name: NSApplication.didBecomeActiveNotification,
            object: nil
        )
        // 监听硬件音频配置（如 AirPods 连接/拔出、采样率变动）。object 传 nil，
        // 因为引擎现在是「每次采集新建」的，实现里再按当前引擎实例过滤。
        NotificationCenter.default.addObserver(
            self,
            selector: #selector(handleAudioEngineConfigChange(_:)),
            name: .AVAudioEngineConfigurationChange,
            object: nil
        )
    }

    @objc private func applicationDidBecomeActive() {
        refreshInstallation()
        VoiceInputManager.broadcastPermissionUpdate()
    }

    @objc private func handleAudioEngineConfigChange(_ note: Notification) {
        // 只关心当前这次采集的引擎
        guard let changed = note.object as? AVAudioEngine,
              let current = audioEngine,
              changed === current else { return }
        DispatchQueue.main.async { [weak self] in
            guard let self = self else { return }
            // 启动瞬间的格式落定会打扰到刚开始的采集，此时不拆引擎
            guard !self.isStartingCapture else { return }
            if self.isCapturing {
                self.finishCapture()
            } else {
                self.teardownEngine()
            }
        }
    }

    /// 权限变化后重装监听（幂等：已就绪时直接返回）
    func refreshInstallation() {
        guard AXIsProcessTrusted() || CGPreflightListenEventAccess() else { return }
        installEventTap()
    }

    func uninstall() {
        NotificationCenter.default.removeObserver(self)
        cancelHoldTrigger()
        cancelTrailingStop()
        removeGlobalMonitors()
        activeLiveSession?.abort()
        activeLiveSession = nil
        if let tap = eventTap {
            CGEvent.tapEnable(tap: tap, enable: false)
        }
        if let src = runLoopSource {
            CFRunLoopRemoveSource(CFRunLoopGetMain(), src, .commonModes)
        }
        eventTap = nil
        runLoopSource = nil
        teardownEngine()
    }

    /// 挂只读事件监听：优先 CGEventTap；无权限时退回 NSEvent 全局监视器。
    /// 幂等——已有可用事件源时直接返回；tap 成功后撤掉兜底监视器，避免双重处理。
    private func installEventTap() {
        if eventTap != nil { return }

        let mask = (1 << CGEventType.flagsChanged.rawValue) | (1 << CGEventType.keyDown.rawValue)
        if let tap = CGEvent.tapCreate(
            tap: .cgSessionEventTap,
            place: .headInsertEventTap,
            options: .listenOnly,
            eventsOfInterest: CGEventMask(mask),
            callback: simpleUIVoiceEventTapCallback,
            userInfo: nil
        ) {
            removeGlobalMonitors()
            eventTap = tap
            let src = CFMachPortCreateRunLoopSource(kCFAllocatorDefault, tap, 0)
            runLoopSource = src
            CFRunLoopAddSource(CFRunLoopGetMain(), src, .commonModes)
            CGEvent.tapEnable(tap: tap, enable: true)
            return
        }

        // 兜底已装则不再重复挂（NSEvent 全局监视器在无权限时也会返回对象但永不触发）
        guard globalMonitors.isEmpty else { return }

        // 兜底：NSEvent 全局监视器（同样依赖辅助功能权限，但不依赖输入监控）
        let flagsMonitor = NSEvent.addGlobalMonitorForEvents(matching: .flagsChanged) { [weak self] ev in
            // NSEvent.ModifierFlags 与 CGEventFlags 的位定义一致，可直接按 rawValue 互转
            self?.handleFlagsChanged(keyCode: Int64(ev.keyCode), flags: CGEventFlags(rawValue: UInt64(ev.modifierFlags.rawValue)))
        }
        let keyMonitor = NSEvent.addGlobalMonitorForEvents(matching: .keyDown) { [weak self] _ in
            self?.handleForeignKeyDown()
        }
        if let f = flagsMonitor { globalMonitors.append(f) }
        if let k = keyMonitor { globalMonitors.append(k) }
    }

    private func removeGlobalMonitors() {
        for m in globalMonitors { NSEvent.removeMonitor(m) }
        globalMonitors.removeAll()
    }

    // MARK: - 事件处理

    fileprivate func handleEvent(type: CGEventType, event: CGEvent) {
        if type == .tapDisabledByTimeout || type == .tapDisabledByUserInput {
            if let tap = eventTap { CGEvent.tapEnable(tap: tap, enable: true) }
            return
        }
        if type == .flagsChanged {
            let keyCode = event.getIntegerValueField(.keyboardEventKeycode)
            handleFlagsChanged(keyCode: keyCode, flags: event.flags)
        } else if type == .keyDown {
            handleForeignKeyDown()
        }
    }

    /// 修饰键变化：只关心右 ⌘（keyCode 54）
    private func handleFlagsChanged(keyCode: Int64, flags: CGEventFlags) {
        guard keyCode == rightCommandKeyCode else { return }

        let commandDown = flags.contains(.maskCommand)
        // 若同时还有 control / option / shift，视为组合键，完全不介入
        let hasOtherModifier =
            flags.contains(.maskControl) || flags.contains(.maskAlternate) || flags.contains(.maskShift)

        if commandDown && !hasOtherModifier {
            // 如果处于松手后的 500ms 延时停止窗口内，用户重新按下，取消延时，无缝继续录音
            if trailingStopWorkItem != nil {
                cancelTrailingStop()
                rightCommandDown = true
                return
            }
            guard !rightCommandDown else { return }
            rightCommandDown = true
            scheduleHoldTrigger()
        } else if commandDown && hasOtherModifier {
            // 按右 ⌘ 的同时还按了别的修饰键 → 组合键，取消
            cancelTrailingStop()
            cancelHoldTrigger()
            rightCommandDown = true
            if isCapturing {
                finishCapture()
            }
        } else {
            // 右 ⌘ 抬起
            rightCommandDown = false
            cancelHoldTrigger()
            if isCapturing {
                scheduleTrailingStop()
            }
        }
    }

    /// 长按期间按下了普通按键 → 是组合键（如 ⌘C），取消触发；若在延时停止期按键则立即完成
    private func handleForeignKeyDown() {
        if rightCommandDown && !isCapturing {
            cancelHoldTrigger()
        }
        if trailingStopWorkItem != nil {
            cancelTrailingStop()
            if isCapturing {
                finishCapture()
            }
        }
    }

    private func scheduleHoldTrigger() {
        cancelHoldTrigger()
        let work = DispatchWorkItem { [weak self] in
            guard let self = self, self.rightCommandDown, !self.isCapturing else { return }
            self.beginCapture()
        }
        holdWorkItem = work
        DispatchQueue.main.asyncAfter(deadline: .now() + holdThreshold, execute: work)
    }

    private func cancelHoldTrigger() {
        holdWorkItem?.cancel()
        holdWorkItem = nil
    }

    /// 松手后延时 500ms 停止录制，捕获话音尾音与最后一个字
    private func scheduleTrailingStop() {
        cancelTrailingStop()
        let work = DispatchWorkItem { [weak self] in
            guard let self = self else { return }
            self.trailingStopWorkItem = nil
            if self.isCapturing {
                self.finishCapture()
            }
        }
        trailingStopWorkItem = work
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.5, execute: work)
    }

    private func cancelTrailingStop() {
        trailingStopWorkItem?.cancel()
        trailingStopWorkItem = nil
    }

    // MARK: - 采集流程

    /// 触发 ASR 模型与服务现场按需预热（fire-and-forget，不阻塞主线程）
    private func warmupService() {
        guard let url = URL(string: "\(ProcessManager.baseURLString)/api/asr/warmup") else { return }
        var req = URLRequest(url: url)
        req.httpMethod = "POST"
        req.timeoutInterval = 30
        URLSession.shared.dataTask(with: req).resume()
    }

    private func beginCapture() {
        cancelTrailingStop()
        // 麦克风权限：未授权则发起申请并提示
        switch AVCaptureDevice.authorizationStatus(for: .audio) {
        case .authorized:
            break
        case .notDetermined:
            AVCaptureDevice.requestAccess(for: .audio) { granted in
                DispatchQueue.main.async {
                    if granted {
                        // 授权弹窗期间用户可能已松开右 ⌘，避免释放后仍自动卡在录音态
                        guard self.rightCommandDown else { return }
                        self.beginCapture()
                    } else {
                        self.emit(.error, 0, AppLocale.isZh ? "未获得麦克风权限" : "Microphone permission not granted")
                    }
                }
            }
            return
        default:
            emit(.error, 0, AppLocale.isZh ? "未获得麦克风权限" : "Microphone permission not granted")
            return
        }

        // 确认长按触发语音输入时，在后台立即触发 ASR 模型预热（边录音边加载模型，零额外转写延迟）
        warmupService()

        // 开启流式 ASR 会话（实时推词 + 零注意力窗口截断）
        currentLiveText = ""
        currentLevel = 0
        lastStreamedSampleIndex = 0
        let live = LiveAsrSession(baseURL: ProcessManager.baseURLString)
        live.onTextDelta = { [weak self] text in
            guard let self = self, self.isCapturing else { return }
            self.currentLiveText = text
            self.emit(.recording, self.currentLevel, text)
        }
        activeLiveSession = live

        guard startRecording() else {
            live.abort()
            activeLiveSession = nil
            emit(.error, 0, AppLocale.isZh ? "无法访问麦克风" : "Unable to access microphone")
            return
        }
        isCapturing = true
        recordingStartedAt = Date()
        emit(.recording, 0, nil)
    }

    private func finishCapture() {
        cancelTrailingStop()
        guard isCapturing else { return }
        isCapturing = false
        cancelHoldTrigger()

        let duration = recordingStartedAt.map { Date().timeIntervalSince($0) } ?? 0
        recordingStartedAt = nil

        // 停止录音前，将剩余未送入流式分块的尾部音频取出推送
        var tailChunk: Data?
        samplesLock.lock()
        let totalCount = pcmSampleCount
        if totalCount > lastStreamedSampleIndex {
            let remCount = totalCount - lastStreamedSampleIndex
            pcmBuffer.withUnsafeBufferPointer { buf in
                if let base = buf.baseAddress {
                    tailChunk = Data(bytes: base.advanced(by: lastStreamedSampleIndex), count: remCount * MemoryLayout<Int16>.size)
                }
            }
            lastStreamedSampleIndex = totalCount
        }
        samplesLock.unlock()

        if let tail = tailChunk {
            activeLiveSession?.sendChunk(tail)
        }

        let wav = stopRecording()

        guard duration >= minRecordingDuration, let data = wav, data.count > 1024 else {
            // 误触 / 太短：静默收场
            activeLiveSession?.abort()
            activeLiveSession = nil
            emit(.idle, 0, nil)
            return
        }

        emit(.transcribing, 0, currentLiveText.isEmpty ? nil : currentLiveText)

        let liveSession = activeLiveSession
        activeLiveSession = nil

        // 优先使用流式识别收尾（极速响应且长音频无漏字）；若流式异常则回退到整段转写
        if let live = liveSession {
            live.finish { [weak self] result in
                guard let self = self else { return }
                switch result {
                case .success(let (text, dropped)):
                    self.handleTranscriptionSuccess(text: text, droppedPunctuation: dropped)
                case .failure(let err):
                    NSLog("[VoiceInput] ⚠ 流式会话完成失败，回退到离线转写: \(err.localizedDescription)")
                    self.fallbackTranscribe(wav: data)
                }
            }
        } else {
            fallbackTranscribe(wav: data)
        }
    }

    private func handleTranscriptionSuccess(text: String, droppedPunctuation: Bool) {
        let trimmed = text.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.isEmpty else {
            if droppedPunctuation {
                // 模型对静音吐了个孤立标点（「。」「，」）→ 按用户要求直接当空，什么都不做
                emit(.idle, 0, nil)
            } else {
                emit(.error, 0, AppLocale.isZh ? "未识别到语音" : "No speech detected")
            }
            return
        }
        if VoiceInputManager.isSelfAppFocused() {
            // 本 App 自身的输入框在 WKWebView 内，AX 判定为 AXWebArea 会被误判非文本，
            // 因此走前端桥把文本直接插入光标处。按用户要求：**不写剪贴板**（不污染用户的剪贴板）。
            NotificationCenter.default.post(name: VoiceInputManager.insertTextNotification, object: trimmed)
            emit(.done, 0, trimmed, "insert")
        } else {
            // 其它 App：剪贴板 + 合成 ⌘V 粘贴（与系统听写、Superwhisper 等商业 App 同做法）。
            // 不做任何焦点判定 —— 判定在 Electron / Web 类 App 里必然失败，加了就等于不可用。
            // ⌘V 落在非文本处通常无副作用，且剪贴板留着文本可随时手动粘贴。
            pasteToFocusedApp(trimmed)
            emit(.done, 0, trimmed, "paste")
        }
    }

    private func fallbackTranscribe(wav: Data) {
        transcribe(wav: wav) { [weak self] result in
            guard let self = self else { return }
            DispatchQueue.main.async {
                switch result {
                case .success(let transcript):
                    self.handleTranscriptionSuccess(text: transcript.text, droppedPunctuation: transcript.droppedPunctuation)
                case .failure(let err):
                    self.emit(.error, 0, err.localizedDescription)
                }
            }
        }
    }

    private func emit(_ state: VoiceInputState, _ level: Float, _ text: String?, _ action: String? = nil) {
        DispatchQueue.main.async {
            self.onStateChange?(state, level, text, action)
        }
    }

    // MARK: - 录音（AVAudioEngine → 16kHz 单声道 Int16，预分配 100 秒零内存重新分配）

    private func startRecording() -> Bool {
        // 一次采集 = 一个全新引擎。旧引擎（连同它上面可能残留的 tap）整体作废，
        // 从根上消除 installTap 抛 "nullptr == Tap()" 的整类崩溃。
        teardownEngine()

        let engine = AVAudioEngine()
        audioEngine = engine
        let input = engine.inputNode
        let hwFormat = input.outputFormat(forBus: 0)
        guard hwFormat.sampleRate > 0, hwFormat.channelCount > 0 else {
            NSLog("[VoiceInput] ⚠ 硬件音频格式无效: sampleRate=\(hwFormat.sampleRate), channels=\(hwFormat.channelCount)")
            teardownEngine()
            return false
        }

        samplesLock.lock()
        pcmSampleCount = 0
        samplesLock.unlock()

        // converter 延到第一帧音频到达时按 buffer 的真实格式建立（见 prepareConverter）
        converter = nil
        convOutBuffer = nil
        converterInputFormat = nil

        isStartingCapture = true
        defer { isStartingCapture = false }

        // format 传 nil：让 tap 直接用该 bus 自己的格式。传一个外部读到的 AVAudioFormat
        // 会多一层「格式必须与内部 hwFormat 完全一致」的校验，是另一个异常来源。
        var tapError: NSString?
        let installed = SUIAudioInstallTap(input, 0, 2048, { [weak self] buffer, _ in
            self?.handleAudioBuffer(buffer)
        }, &tapError)
        guard installed else {
            NSLog("[VoiceInput] ⚠ installTap 失败: \(tapError ?? "unknown")")
            teardownEngine()
            return false
        }

        engine.prepare()
        do {
            try engine.start()
            return true
        } catch {
            NSLog("[VoiceInput] ⚠ 启动音频引擎异常: \(error.localizedDescription)")
            teardownEngine()
            return false
        }
    }

    /// 按 tap 回调里的真实格式建立 16kHz 单声道 Int16 转换器；格式变了就重建。
    private func prepareConverter(for format: AVAudioFormat) -> Bool {
        if let cur = converterInputFormat,
           cur.sampleRate == format.sampleRate,
           cur.channelCount == format.channelCount,
           cur.commonFormat == format.commonFormat,
           converter != nil, convOutBuffer != nil {
            return true
        }
        guard let target = AVAudioFormat(
            commonFormat: .pcmFormatInt16,
            sampleRate: 16000,
            channels: 1,
            interleaved: true
        ), let conv = AVAudioConverter(from: format, to: target),
              // 8192 帧 = 0.512s @ 16kHz，足以容纳单次 tap 回调的全部转码产物
              let out = AVAudioPCMBuffer(pcmFormat: target, frameCapacity: 8192) else {
            return false
        }
        converter = conv
        convOutBuffer = out
        converterInputFormat = format
        return true
    }

    private func handleAudioBuffer(_ buffer: AVAudioPCMBuffer) {
        guard buffer.frameLength > 0 else { return }
        audioLock.lock()
        guard prepareConverter(for: buffer.format),
              let conv = self.converter,
              let out = self.convOutBuffer else {
            audioLock.unlock()
            return
        }
        let liveSession = self.activeLiveSession
        audioLock.unlock()

        out.frameLength = 0
        var inputConsumed = false
        var convErr: NSError?
        let status = conv.convert(to: out, error: &convErr) { _, outStatus in
            if inputConsumed {
                outStatus.pointee = .noDataNow
                return nil
            }
            inputConsumed = true
            outStatus.pointee = .haveData
            return buffer
        }

        guard convErr == nil, status != .error, out.frameLength > 0, let ch = out.int16ChannelData else { return }

        let n = Int(out.frameLength)
        let ptr = ch[0]
        var sumSquares: Double = 0

        // 零堆内存重新分配：直接复制进预分配的 100s 线性连续缓冲中，绝不阻塞 CoreAudio IO 实时线程
        var chunkToStream: Data?
        samplesLock.lock()
        let available = VoiceInputManager.maxSampleCapacity - pcmSampleCount
        let toCopy = min(n, available)
        if toCopy > 0 {
            pcmBuffer.withUnsafeMutableBufferPointer { destBuf in
                if let base = destBuf.baseAddress {
                    let dest = base.advanced(by: pcmSampleCount)
                    memcpy(dest, ptr, toCopy * MemoryLayout<Int16>.size)
                }
            }
            pcmSampleCount += toCopy
        }

        // 满 960ms（15360 个采样点 = 30720 字节）时切出一个分块送入流式识别队列（对齐字幕服务参数，保持 GPU 恒定低负载与秒级出字）
        let unstreamed = pcmSampleCount - lastStreamedSampleIndex
        if unstreamed >= 15360 {
            let chunkCount = 15360
            let start = lastStreamedSampleIndex
            lastStreamedSampleIndex += chunkCount
            pcmBuffer.withUnsafeBufferPointer { buf in
                if let base = buf.baseAddress {
                    chunkToStream = Data(bytes: base.advanced(by: start), count: chunkCount * MemoryLayout<Int16>.size)
                }
            }
        }
        samplesLock.unlock()

        if let chunk = chunkToStream {
            liveSession?.sendChunk(chunk)
        }

        for i in 0..<toCopy {
            let s = ptr[i]
            let f = Double(s) / 32768.0
            sumSquares += f * f
        }

        // 音量（RMS → 0~1，做一次平方根压扩让视觉更灵敏），限频 ~20Hz 推送
        let now = Date()
        if now.timeIntervalSince(lastLevelEmit) > 0.05 {
            lastLevelEmit = now
            let rms = sqrt(sumSquares / Double(max(1, toCopy)))
            let level = Float(min(1.0, rms * 4.0))
            currentLevel = level
            emit(.recording, level, currentLiveText.isEmpty ? nil : currentLiveText)
        }
    }

    private func stopRecording() -> Data? {
        teardownEngine()
        samplesLock.lock()
        let count = pcmSampleCount
        let samples = count > 0 ? Array(pcmBuffer[0..<count]) : []
        pcmSampleCount = 0
        lastStreamedSampleIndex = 0
        samplesLock.unlock()
        guard !samples.isEmpty else { return nil }
        return VoiceInputManager.makeWAV(samples: samples, sampleRate: 16000)
    }

    /// 拆掉本次采集的引擎：先摘 tap、停引擎、reset，再把整个 engine 引用置空。
    /// 引擎与 converter 都延时释放，确保 CoreAudio 实时渲染队列里最后一帧执行完再析构。
    private func teardownEngine() {
        let oldEngine = audioEngine
        audioEngine = nil

        if let engine = oldEngine {
            if engine.isRunning {
                engine.stop()
            }
            SUIAudioRemoveTap(engine.inputNode, 0)
            engine.reset()
        }

        audioLock.lock()
        let oldConv = converter
        let oldOut = convOutBuffer
        let oldFormat = converterInputFormat
        converter = nil
        convOutBuffer = nil
        converterInputFormat = nil
        audioLock.unlock()

        DispatchQueue.global(qos: .utility).asyncAfter(deadline: .now() + 0.25) {
            _ = oldEngine
            _ = oldConv
            _ = oldOut
            _ = oldFormat
        }
    }

    /// 把 Int16 PCM 封装为 16kHz 单声道 16bit WAV
    private static func makeWAV(samples: [Int16], sampleRate: Int) -> Data {
        let channels: Int16 = 1
        let bitsPerSample: Int16 = 16
        let byteRate = Int32(sampleRate) * Int32(channels) * Int32(bitsPerSample / 8)
        let blockAlign = Int16(channels * bitsPerSample / 8)
        let dataBytes = samples.count * 2

        var data = Data()
        func appendString(_ s: String) { data.append(contentsOf: Array(s.utf8)) }
        func appendUInt32(_ v: UInt32) { var x = v.littleEndian; withUnsafeBytes(of: &x) { data.append(contentsOf: $0) } }
        func appendUInt16(_ v: UInt16) { var x = v.littleEndian; withUnsafeBytes(of: &x) { data.append(contentsOf: $0) } }

        appendString("RIFF")
        appendUInt32(UInt32(36 + dataBytes))
        appendString("WAVE")
        appendString("fmt ")
        appendUInt32(16)                      // PCM chunk size
        appendUInt16(1)                       // PCM
        appendUInt16(UInt16(channels))
        appendUInt32(UInt32(sampleRate))
        appendUInt32(UInt32(byteRate))
        appendUInt16(UInt16(bitPattern: blockAlign))
        appendUInt16(UInt16(bitsPerSample))
        appendString("data")
        appendUInt32(UInt32(dataBytes))
        // arm64 原生小端，与 WAV 约定一致，直接按字节追加
        samples.withUnsafeBytes { raw in
            data.append(contentsOf: raw)
        }
        return data
    }

    // MARK: - 转写

    /// 转写结果。
    /// `droppedPunctuation`：上游确实返回了内容，但整串只有标点（模型对静音吐了个「。」「，」），
    /// 服务端已把它清成空串 —— 客户端据此**静默收场**，既不写入也不报错。
    struct Transcript {
        let text: String
        let droppedPunctuation: Bool
    }

    private func transcribe(wav: Data, completion: @escaping (Result<Transcript, Error>) -> Void) {
        guard let url = URL(string: "\(ProcessManager.baseURLString)/api/asr/transcribe") else {
            completion(.failure(VoiceInputError(AppLocale.isZh ? "无效的本地服务地址" : "Invalid local service URL")))
            return
        }
        var req = URLRequest(url: url)
        req.httpMethod = "POST"
        req.setValue("audio/wav", forHTTPHeaderField: "Content-Type")
        req.httpBody = wav
        // 这条回退路径同样可能要等冷启动把模型加载完，给足时间
        req.timeoutInterval = 120

        URLSession.shared.dataTask(with: req) { data, _, error in
            if let error = error {
                completion(.failure(error))
                return
            }
            guard let data = data,
                  let obj = try? JSONSerialization.jsonObject(with: data) as? [String: Any] else {
                completion(.failure(VoiceInputError(AppLocale.isZh ? "转写服务无响应" : "Transcription service did not respond")))
                return
            }
            if (obj["ok"] as? Bool) == true, let text = obj["text"] as? String {
                let dropped = (obj["droppedPunctuation"] as? Bool) ?? false
                completion(.success(Transcript(text: text, droppedPunctuation: dropped)))
            } else {
                let code = (obj["error"] as? String) ?? "unknown"
                let isZh = AppLocale.isZh
                let msg: String
                switch code {
                case "service_not_ready": msg = isZh ? "语音识别服务未启动" : "Speech recognition service is not running"
                case "upstream_unavailable": msg = isZh ? "语音识别服务未就绪" : "Speech recognition service is unavailable"
                case "upstream_timeout": msg = isZh ? "语音识别超时" : "Speech recognition timed out"
                case "empty_audio": msg = isZh ? "录音数据为空" : "Recorded audio is empty"
                default: msg = isZh ? "转写失败" : "Transcription failed"
                }
                completion(.failure(VoiceInputError(msg)))
            }
        }.resume()
    }

    // MARK: - 焦点判定与写入

    /// 当前前台 App 是否为本 App 自身（语音目标是本 App 自己的输入框时走前端桥插入）
    private static func isSelfAppFocused() -> Bool {
        if NSApp.keyWindow != nil {
            return true
        }
        guard let front = NSWorkspace.shared.frontmostApplication else { return false }
        return front.bundleIdentifier == Bundle.main.bundleIdentifier
    }

    // 注：排查期曾有一份诊断日志（~/Library/Logs/SimpleUI/voice-diag.log），
    // 落点分支确认稳定后已移除 —— 语音链路不在磁盘上留下任何记录。

    private func copyToClipboard(_ text: String) {
        let pb = NSPasteboard.general
        pb.clearContents()
        pb.setString(text, forType: .string)
    }

    /// 写入焦点 App：置剪贴板后合成 ⌘V（与系统听写一致，兼容所有 App）
    private func pasteToFocusedApp(_ text: String) {
        copyToClipboard(text)
        // 稍等一拍让剪贴板落定，再合成按键
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.06) {
            let src = CGEventSource(stateID: .combinedSessionState)
            let vKey: CGKeyCode = 9 // 'V'
            guard let down = CGEvent(keyboardEventSource: src, virtualKey: vKey, keyDown: true),
                  let up = CGEvent(keyboardEventSource: src, virtualKey: vKey, keyDown: false) else { return }
            down.flags = .maskCommand
            up.flags = .maskCommand
            down.post(tap: .cghidEventTap)
            up.post(tap: .cghidEventTap)
        }
    }

    // MARK: - 权限

    /// 三件套权限快照（供设置页展示）
    func permissionSnapshot() -> [String: Any] {
        let mic: String
        switch AVCaptureDevice.authorizationStatus(for: .audio) {
        case .authorized: mic = "granted"
        case .denied: mic = "denied"
        case .restricted: mic = "restricted"
        case .notDetermined: mic = "undetermined"
        @unknown default: mic = "undetermined"
        }
        return [
            "microphone": mic,
            "accessibility": AXIsProcessTrusted(),
            "inputMonitoring": CGPreflightListenEventAccess(),
            // 全局监听是否已真正挂上（诊断用：授权后若为 false 说明需要重装监听）
            "eventTapActive": eventTap != nil,
        ]
    }

    /// 发起麦克风权限申请（系统弹窗）
    func requestMicrophone() {
        AVCaptureDevice.requestAccess(for: .audio) { _ in
            DispatchQueue.main.async { VoiceInputManager.broadcastPermissionUpdate() }
        }
    }

    /// 发起辅助功能权限申请（跳系统设置并高亮）
    func requestAccessibility() {
        let key = kAXTrustedCheckOptionPrompt.takeUnretainedValue() as String
        let options = [key: true] as CFDictionary
        _ = AXIsProcessTrustedWithOptions(options)
        // 用户在系统设置里勾选后回到 App，didBecomeActive 会重装监听；这里再兜一次
        DispatchQueue.main.asyncAfter(deadline: .now() + 2.0) {
            VoiceInputManager.shared.refreshInstallation()
            VoiceInputManager.broadcastPermissionUpdate()
        }
    }

    /// 发起输入监控权限申请（系统弹窗）
    func requestInputMonitoring() {
        _ = CGRequestListenEventAccess()
        DispatchQueue.main.asyncAfter(deadline: .now() + 1.5) {
            VoiceInputManager.shared.refreshInstallation()
            VoiceInputManager.broadcastPermissionUpdate()
        }
    }

    /// 打开系统设置的对应隐私面板
    func openPrivacyPane(_ pane: String) {
        let map = [
            "microphone": "x-apple.systempreferences:com.apple.preference.security?Privacy_Microphone",
            "accessibility": "x-apple.systempreferences:com.apple.preference.security?Privacy_Accessibility",
            "inputMonitoring": "x-apple.systempreferences:com.apple.preference.security?Privacy_ListenEvent",
        ]
        guard let s = map[pane], let url = URL(string: s) else { return }
        NSWorkspace.shared.open(url)
    }

    /// 权限变化后广播给两个窗口（设置页据此刷新）
    static func broadcastPermissionUpdate() {
        NotificationCenter.default.post(name: .simpleUIVoicePermissionsChanged, object: nil)
    }
}

struct VoiceInputError: LocalizedError {
    let message: String
    init(_ message: String) { self.message = message }
    var errorDescription: String? { message }
}

extension Notification.Name {
    static let simpleUIVoicePermissionsChanged = Notification.Name("SimpleUIVoicePermissionsChanged")
}

/// 单次语音输入的流式 ASR 会话管理器（双向流式，边说边识别）
private class LiveAsrSession: NSObject, URLSessionDataDelegate {
    private enum State {
        case connecting
        case active
        case finishing
        case done
        case aborted
    }

    private let baseURL: String
    private let language: String
    private var state: State = .connecting
    private var sessionId: String?
    private var pendingChunks: [Data] = []
    private var sseTask: URLSessionDataTask?
    private var sseBuffer = Data()
    private var sseSession: URLSession?
    private let queue = DispatchQueue(label: "com.simpleui.asr.live", qos: .userInitiated)
    private var finishCompletion: ((Result<(String, Bool), Error>) -> Void)?
    private var hasResolvedFinish = false
    /// 会话在 finish() 之前就失败时的结果（典型：服务端冷启动仍在加载模型 → 503）。
    /// 先存住，等 finish() 到来时立刻交付，绝不静默丢弃 —— 调用方据此回退到整段离线转写。
    private var pendingResult: Result<(String, Bool), Error>?
    /// finish() 的兜底定时器：上游再不回话也要有个结论
    private var finishWatchdog: DispatchWorkItem?

    var onTextDelta: ((String) -> Void)?
    var onDone: ((String, Bool) -> Void)?

    init(baseURL: String, language: String = "Auto") {
        self.baseURL = baseURL
        self.language = language
        super.init()
        let config = URLSessionConfiguration.default
        config.timeoutIntervalForRequest = 60
        self.sseSession = URLSession(configuration: config, delegate: self, delegateQueue: nil)
        startSession()
    }

    private func startSession() {
        guard let url = URL(string: "\(baseURL)/api/asr/live/start?language=\(language)") else {
            failSession(VoiceInputError(AppLocale.isZh ? "无效的 ASR 服务地址" : "Invalid ASR service URL"))
            return
        }
        var req = URLRequest(url: url)
        req.httpMethod = "POST"
        // 冷启动时服务端要现场拉起 audiocpp 并加载 2.48GB 权重（实测 6s+，机器繁忙时更久），
        // 这里只受「结果」约束，不设 10s 这种会把正常冷启动判死的超时。
        req.timeoutInterval = 120
        URLSession.shared.dataTask(with: req) { [weak self] data, res, err in
            guard let self = self else { return }
            self.queue.async {
                if let err = err {
                    self.failSession(err)
                    return
                }
                guard let data = data,
                      let obj = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
                      (obj["ok"] as? Bool) == true,
                      let sid = obj["sessionId"] as? String else {
                    // 带上服务端给出的原因（service_not_ready / detail），便于定位
                    let detail = data.flatMap { try? JSONSerialization.jsonObject(with: $0) as? [String: Any] }
                        .flatMap { $0 }
                        .flatMap { ($0["error"] as? String) ?? ($0["detail"] as? String) }
                    let isZh = AppLocale.isZh
                    self.failSession(VoiceInputError(detail.map {
                        isZh ? "启动流式识别失败（\($0)）" : "Failed to start live recognition (\($0))"
                    } ?? (isZh ? "启动流式识别失败" : "Failed to start live recognition")))
                    return
                }
                self.sessionId = sid
                if self.state == .connecting {
                    self.state = .active
                    self.connectSSE()
                    self.flushPendingChunks()
                } else if self.state == .finishing {
                    self.connectSSE()
                    self.flushPendingChunks()
                    self.executeFinishRequest()
                } else if self.state == .aborted {
                    self.executeAbortRequest(sid: sid)
                }
            }
        }.resume()
    }

    private func connectSSE() {
        guard let sid = sessionId,
              let url = URL(string: "\(baseURL)/api/asr/live/events?sessionId=\(sid)") else { return }
        var req = URLRequest(url: url)
        req.timeoutInterval = 120
        sseTask = sseSession?.dataTask(with: req)
        sseTask?.resume()
    }

    private func flushPendingChunks() {
        guard let sid = sessionId else { return }
        for chunk in pendingChunks {
            sendChunkInternal(chunk, sid: sid)
        }
        pendingChunks.removeAll()
    }

    func sendChunk(_ pcmData: Data) {
        guard !pcmData.isEmpty else { return }
        queue.async { [weak self] in
            guard let self = self else { return }
            switch self.state {
            case .connecting:
                self.pendingChunks.append(pcmData)
            case .active:
                if let sid = self.sessionId {
                    self.sendChunkInternal(pcmData, sid: sid)
                }
            default:
                break
            }
        }
    }

    private func sendChunkInternal(_ data: Data, sid: String) {
        guard let url = URL(string: "\(baseURL)/api/asr/live/chunk?sessionId=\(sid)") else { return }
        var req = URLRequest(url: url)
        req.httpMethod = "POST"
        req.setValue("application/octet-stream", forHTTPHeaderField: "Content-Type")
        req.httpBody = data
        req.timeoutInterval = 10
        URLSession.shared.dataTask(with: req).resume()
    }

    /// 收尾并**必定**交付一个结果。
    /// 之前这里在 state == .aborted（起流失败）时两个分支都不进，completion 永远不回调，
    /// 于是「录制了几秒 → 胶囊卡在转写中 → 一个字都不吐」，录好的音频也白白丢掉。
    func finish(completion: @escaping (Result<(String, Bool), Error>) -> Void) {
        queue.async { [weak self] in
            guard let self = self else { return }
            // 会话在 finish 之前就已经出过结果（绝大多数是起流失败）→ 直接交付
            if let pending = self.pendingResult {
                self.pendingResult = nil
                DispatchQueue.main.async { completion(pending) }
                return
            }
            self.finishCompletion = completion
            switch self.state {
            case .connecting:
                // 起流请求还在路上（服务端仍在加载模型）：等它回来后再 flush + finish
                self.state = .finishing
                self.armFinishWatchdog()
            case .active:
                self.state = .finishing
                self.armFinishWatchdog()
                self.executeFinishRequest()
            case .aborted:
                self.failSession(VoiceInputError(AppLocale.isZh ? "流式识别会话已中止" : "Live recognition session aborted"))
            case .done:
                DispatchQueue.main.async {
                    completion(.failure(VoiceInputError(AppLocale.isZh ? "流式识别会话已结束" : "Live recognition session ended")))
                }
                self.finishCompletion = nil
            case .finishing:
                self.armFinishWatchdog()
            }
        }
    }

    /// finish 之后的兜底：上游彻底不回话时也要给调用方一个结论（走离线转写回退）
    private func armFinishWatchdog() {
        finishWatchdog?.cancel()
        let work = DispatchWorkItem { [weak self] in
            guard let self = self else { return }
            self.failSession(VoiceInputError(AppLocale.isZh ? "识别超时" : "Recognition timed out"))
        }
        finishWatchdog = work
        queue.asyncAfter(deadline: .now() + 75, execute: work)
    }

    private func executeFinishRequest() {
        guard let sid = sessionId else { return }
        guard let url = URL(string: "\(baseURL)/api/asr/live/finish?sessionId=\(sid)") else {
            resolveFinish(.failure(VoiceInputError(AppLocale.isZh ? "无效的 finish URL" : "Invalid finish URL")))
            return
        }
        var req = URLRequest(url: url)
        req.httpMethod = "POST"
        req.timeoutInterval = 60
        URLSession.shared.dataTask(with: req) { [weak self] data, _, err in
            guard let self = self else { return }
            self.queue.async {
                if let err = err {
                    self.resolveFinish(.failure(err))
                    return
                }
                guard let data = data,
                      let obj = try? JSONSerialization.jsonObject(with: data) as? [String: Any] else {
                    self.resolveFinish(.failure(VoiceInputError(AppLocale.isZh ? "识别结果解析失败" : "Failed to parse recognition result")))
                    return
                }
                if (obj["ok"] as? Bool) == true {
                    let text = (obj["text"] as? String) ?? ""
                    let dropped = (obj["droppedPunctuation"] as? Bool) ?? false
                    self.resolveFinish(.success((text, dropped)))
                } else {
                    let errCode = (obj["error"] as? String) ?? "unknown"
                    self.resolveFinish(.failure(VoiceInputError(errCode)))
                }
            }
        }.resume()
    }

    private func resolveFinish(_ result: Result<(String, Bool), Error>) {
        guard !hasResolvedFinish else { return }
        hasResolvedFinish = true
        state = .done
        finishWatchdog?.cancel()
        finishWatchdog = nil
        sseTask?.cancel()
        sseSession?.invalidateAndCancel()
        let cb = finishCompletion
        finishCompletion = nil
        if let cb = cb {
            DispatchQueue.main.async { cb(result) }
        } else {
            // finish() 还没到：先把结果存住，等它来了立刻交付（不再静默吞掉）
            pendingResult = result
        }
    }

    func abort() {
        queue.async { [weak self] in
            guard let self = self else { return }
            self.state = .aborted
            self.sseTask?.cancel()
            self.sseSession?.invalidateAndCancel()
            self.pendingChunks.removeAll()
            if let sid = self.sessionId {
                self.executeAbortRequest(sid: sid)
            }
        }
    }

    private func executeAbortRequest(sid: String) {
        guard let url = URL(string: "\(baseURL)/api/asr/live/abort?sessionId=\(sid)") else { return }
        var req = URLRequest(url: url)
        req.httpMethod = "POST"
        URLSession.shared.dataTask(with: req).resume()
    }

    private func failSession(_ err: Error) {
        state = .aborted
        sseTask?.cancel()
        sseSession?.invalidateAndCancel()
        resolveFinish(.failure(err))
    }

    // URLSessionDataDelegate (SSE 事件流解析)
    func urlSession(_ session: URLSession, dataTask: URLSessionDataTask, didReceive data: Data) {
        queue.async { [weak self] in
            guard let self = self else { return }
            self.sseBuffer.append(data)
            while let range = self.sseBuffer.range(of: Data("\n\n".utf8)) {
                let eventData = self.sseBuffer.subdata(in: 0..<range.lowerBound)
                self.sseBuffer.removeSubrange(0..<range.upperBound)
                if let eventString = String(data: eventData, encoding: .utf8) {
                    self.parseSSEBlock(eventString)
                }
            }
        }
    }

    private func parseSSEBlock(_ block: String) {
        for line in block.components(separatedBy: "\n") {
            let trimmed = line.trimmingCharacters(in: .whitespaces)
            if trimmed.hasPrefix("data:") {
                let jsonPart = trimmed.dropFirst(5).trimmingCharacters(in: .whitespaces)
                guard let data = jsonPart.data(using: .utf8),
                      let obj = try? JSONSerialization.jsonObject(with: data) as? [String: Any] else { continue }
                let type = obj["type"] as? String
                if type == "delta" || type == "transcript.text.delta" {
                    if let text = obj["text"] as? String {
                        DispatchQueue.main.async { [weak self] in
                            self?.onTextDelta?(text)
                        }
                    }
                } else if type == "done" || type == "transcript.text.done" {
                    let text = (obj["text"] as? String) ?? ""
                    let dropped = (obj["droppedPunctuation"] as? Bool) ?? false
                    DispatchQueue.main.async { [weak self] in
                        self?.onDone?(text, dropped)
                    }
                }
            }
        }
    }
}

/// CGEventTap 的 C 回调（必须是无捕获的顶层函数）
private func simpleUIVoiceEventTapCallback(
    proxy: CGEventTapProxy,
    type: CGEventType,
    event: CGEvent,
    refcon: UnsafeMutableRawPointer?
) -> Unmanaged<CGEvent>? {
    VoiceInputManager.shared.handleEvent(type: type, event: event)
    return Unmanaged.passUnretained(event)
}
