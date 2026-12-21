import Cocoa

// 菜单栏状态图标（单图标、无状态变化）
//
//  - 单击 / 右键行为一致：statusItem.menu 赋值后两种点击天然打开同一个菜单；
//  - 菜单内容：全部 8 项受管服务状态（顺序与服务管理面板完全一致），
//    点击任意一项直接激活主窗口并跳转至对应服务的设置卡片；
//  - 状态文案与服务管理面板每张卡片右上角逐字一致（统一四态）：
//    绿「就绪 : 端口」/ 红「离线」/ 黄「启动中」/ 天蓝「待命」；
//  - 状态来源与前端同源：proxy 的 /api/services/status（单次聚合请求），
//    每 5s 轮询 + 菜单打开时立即刷新。
class StatusBarController: NSObject, NSMenuDelegate {
    var onOpenMainWindow: (() -> Void)?
    var onOpenServiceSettings: ((String) -> Void)?
    var onOpenSpotlight: (() -> Void)?
    var onToggleSubtitles: (() -> Void)?
    var onOpenTranslator: (() -> Void)?
    var onOpenFolderSearch: (() -> Void)?
    var onOpenMarkdownEditor: (() -> Void)?

    private var statusItem: NSStatusItem?
    private var kbStatusItem: NSMenuItem!
    private var svcStatusItem: NSMenuItem!
    private var asrStatusItem: NSMenuItem!
    private var ttsStatusItem: NSMenuItem!
    private var subtitlesStatusItem: NSMenuItem!
    private var translateStatusItem: NSMenuItem!
    private var ocrStatusItem: NSMenuItem!
    private var folderSearchStatusItem: NSMenuItem!
    private var subtitleMenuItem: NSMenuItem!
    private var translatorMenuItem: NSMenuItem!
    private var pollTimer: Timer?
    private var pinAttempts = 0

    private struct ServiceView {
        var dot: NSColor
        var text: String
    }

    private enum ServiceState {
        case online
        case offline
        case starting
        case standby
    }

    // 圆点颜色直接取服务管理面板的 Tailwind 色值，两处同色
    private static let onlineDotColor = NSColor(
        srgbRed: 16.0 / 255.0, green: 185.0 / 255.0, blue: 129.0 / 255.0, alpha: 1.0
    )   // emerald-500
    private static let offlineDotColor = NSColor(
        srgbRed: 239.0 / 255.0, green: 68.0 / 255.0, blue: 68.0 / 255.0, alpha: 1.0
    )   // red-500
    private static let startingDotColor = NSColor(
        srgbRed: 245.0 / 255.0, green: 158.0 / 255.0, blue: 11.0 / 255.0, alpha: 1.0
    )   // amber-500
    private static let standbyDotColor = NSColor(
        srgbRed: 14.0 / 255.0, green: 165.0 / 255.0, blue: 233.0 / 255.0, alpha: 1.0
    )   // sky-500

    private var openMainItem: NSMenuItem?
    private var openSpotlightItem: NSMenuItem?
    private var folderSearchWindowItem: NSMenuItem?
    private var markdownEditorItem: NSMenuItem?
    private var quitItem: NSMenuItem?

    // ----------------------------- 中英文 -----------------------------

    private var zh: Bool { AppLocale.isZh }

    private var lblKB: String { zh ? "知识库" : "Knowledge Base" }
    private var lblSvc: String { zh ? "聊天模型" : "Chat Model" }
    private var lblAsr: String { zh ? "语音输入" : "Speech Input" }
    private var lblTts: String { zh ? "语音合成" : "Voice Synthesis" }
    private var lblSubtitlesSvc: String { zh ? "实时字幕" : "Live Subtitles" }
    private var lblTranslateSvc: String { zh ? "快速翻译" : "Quick Translate" }
    private var lblOcr: String { zh ? "视觉图文识别" : "Visual OCR" }
    private var lblFolderSearch: String { zh ? "文件夹检索" : "Folder Search" }
    private var lblReady: String { zh ? "就绪" : "Ready" }
    private var lblOffline: String { zh ? "离线" : "Offline" }
    private var lblStarting: String { zh ? "启动中" : "Starting" }
    private var lblStandby: String { zh ? "待命" : "Standby" }
    private var lblOpenMain: String { zh ? "打开主界面" : "Open Main Window" }
    private var lblOpenSpotlight: String { zh ? "打开小窗口" : "Open Mini Window" }
    private var lblOpenFolderSearch: String { zh ? "文件夹检索" : "Folder Search" }
    private var lblOpenMarkdown: String { zh ? "Markdown 编辑器" : "Markdown Editor" }
    private var lblTranslator: String { zh ? "快捷翻译" : "Quick Translate" }
    private var lblSubtitles: String { zh ? "实时双语字幕" : "Live Subtitles" }
    private var lblQuit: String { zh ? "退出并停止所有服务" : "Quit & Stop All Services" }

    private func tipOpenSettings(_ name: String) -> String {
        zh ? "点击打开「\(name)」设置" : "Click to open \(name) settings"
    }

    private var tipOpenMarkdown: String {
        zh ? "打开独立的 Markdown 编辑器窗口（编辑 / 分栏 / 浏览）"
           : "Open the standalone Markdown Editor window (edit / split / read)"
    }
    private var tipOpenFolderSearch: String {
        zh ? "打开独立的文件夹快速检索窗口（按内容找文档、按画面找图片）"
           : "Open the standalone folder search window (find documents by content, images by scene)"
    }
    private var tipTranslator: String { zh ? "唤起或隐藏快捷翻译面板 (⌃Space)" : "Toggle quick translation overlay (⌃Space)" }
    private var tipSubtitles: String { zh ? "开启或关闭实时双语字幕悬浮窗" : "Toggle live bilingual subtitle overlay" }

    // ----------------------------- 生命周期 -----------------------------

    func setup() {
        let item = NSStatusBar.system.statusItem(withLength: NSStatusItem.squareLength)
        item.button?.image = Self.makeIcon()
        item.button?.image?.isTemplate = true
        item.button?.toolTip = "SimpleUI"
        statusItem = item

        let menu = NSMenu()
        menu.delegate = self
        menu.autoenablesItems = false

        svcStatusItem = serviceStatusItem(tabId: "svc-model", toolTip: tipOpenSettings(lblSvc))
        menu.addItem(svcStatusItem)

        kbStatusItem = serviceStatusItem(tabId: "svc-kb", toolTip: tipOpenSettings(lblKB))
        menu.addItem(kbStatusItem)

        asrStatusItem = serviceStatusItem(tabId: "svc-asr", toolTip: tipOpenSettings(lblAsr))
        menu.addItem(asrStatusItem)

        ttsStatusItem = serviceStatusItem(tabId: "svc-tts", toolTip: tipOpenSettings(lblTts))
        menu.addItem(ttsStatusItem)

        subtitlesStatusItem = serviceStatusItem(tabId: "svc-subtitles", toolTip: tipOpenSettings(lblSubtitlesSvc))
        menu.addItem(subtitlesStatusItem)

        translateStatusItem = serviceStatusItem(tabId: "svc-translate", toolTip: tipOpenSettings(lblTranslateSvc))
        menu.addItem(translateStatusItem)

        ocrStatusItem = serviceStatusItem(tabId: "svc-ocr", toolTip: tipOpenSettings(lblOcr))
        menu.addItem(ocrStatusItem)

        folderSearchStatusItem = serviceStatusItem(tabId: "svc-folder-search", toolTip: tipOpenSettings(lblFolderSearch))
        menu.addItem(folderSearchStatusItem)

        menu.addItem(NSMenuItem.separator())

        let openMain = NSMenuItem(title: lblOpenMain, action: #selector(openMainWindow), keyEquivalent: "")
        openMain.target = self
        openMainItem = openMain
        menu.addItem(openMain)

        let openSpotlight = NSMenuItem(title: "\(lblOpenSpotlight)  (⌥Space)", action: #selector(openSpotlightWindow), keyEquivalent: "")
        openSpotlight.target = self
        openSpotlightItem = openSpotlight
        menu.addItem(openSpotlight)

        let openFolderSearch = NSMenuItem(title: lblOpenFolderSearch, action: #selector(openFolderSearchWindow), keyEquivalent: "")
        openFolderSearch.target = self
        openFolderSearch.toolTip = tipOpenFolderSearch
        folderSearchWindowItem = openFolderSearch
        menu.addItem(openFolderSearch)

        let openMarkdown = NSMenuItem(title: lblOpenMarkdown, action: #selector(openMarkdownEditorWindow), keyEquivalent: "")
        openMarkdown.target = self
        openMarkdown.toolTip = tipOpenMarkdown
        markdownEditorItem = openMarkdown
        menu.addItem(openMarkdown)

        let openTranslator = NSMenuItem(title: "\(lblTranslator)  (⌃Space)", action: #selector(openTranslatorWindow), keyEquivalent: "")
        openTranslator.target = self
        openTranslator.toolTip = tipTranslator
        translatorMenuItem = openTranslator
        menu.addItem(openTranslator)

        let openSubtitles = NSMenuItem(title: lblSubtitles, action: #selector(toggleSubtitles), keyEquivalent: "")
        openSubtitles.target = self
        openSubtitles.toolTip = tipSubtitles
        subtitleMenuItem = openSubtitles
        menu.addItem(openSubtitles)

        menu.addItem(NSMenuItem.separator())

        let quit = NSMenuItem(title: lblQuit, action: #selector(quitAndStopAll), keyEquivalent: "")
        quit.target = self
        quitItem = quit
        menu.addItem(quit)

        item.menu = menu

        refreshStatuses()
        pollTimer = Timer.scheduledTimer(withTimeInterval: 5.0, repeats: true) { [weak self] _ in
            self?.refreshStatuses()
        }
        pinLeftmost()
    }

    private func serviceStatusItem(tabId: String, toolTip: String) -> NSMenuItem {
        let item = NSMenuItem(title: "", action: #selector(openServiceSettings(_:)), keyEquivalent: "")
        item.target = self
        item.isEnabled = true
        item.representedObject = tabId
        item.toolTip = toolTip
        return item
    }

    func updateSubtitleActiveState(_ active: Bool) {
        DispatchQueue.main.async { [weak self] in
            self?.subtitleMenuItem?.state = active ? .on : .off
        }
    }

    func refreshMenuLanguage() {
        DispatchQueue.main.async { [weak self] in
            guard let self = self else { return }
            self.svcStatusItem?.toolTip = self.tipOpenSettings(self.lblSvc)
            self.kbStatusItem?.toolTip = self.tipOpenSettings(self.lblKB)
            self.asrStatusItem?.toolTip = self.tipOpenSettings(self.lblAsr)
            self.ttsStatusItem?.toolTip = self.tipOpenSettings(self.lblTts)
            self.subtitlesStatusItem?.toolTip = self.tipOpenSettings(self.lblSubtitlesSvc)
            self.translateStatusItem?.toolTip = self.tipOpenSettings(self.lblTranslateSvc)
            self.ocrStatusItem?.toolTip = self.tipOpenSettings(self.lblOcr)
            self.folderSearchStatusItem?.toolTip = self.tipOpenSettings(self.lblFolderSearch)
            self.openMainItem?.title = self.lblOpenMain
            self.openSpotlightItem?.title = "\(self.lblOpenSpotlight)  (⌥Space)"
            self.folderSearchWindowItem?.title = self.lblOpenFolderSearch
            self.folderSearchWindowItem?.toolTip = self.tipOpenFolderSearch
            self.markdownEditorItem?.title = self.lblOpenMarkdown
            self.markdownEditorItem?.toolTip = self.tipOpenMarkdown
            self.translatorMenuItem?.title = "\(self.lblTranslator)  (⌃Space)"
            self.translatorMenuItem?.toolTip = self.tipTranslator
            self.subtitleMenuItem?.title = self.lblSubtitles
            self.subtitleMenuItem?.toolTip = self.tipSubtitles
            self.quitItem?.title = self.lblQuit
            self.refreshStatuses()
        }
    }

    func teardown() {
        pollTimer?.invalidate()
        pollTimer = nil
        if let item = statusItem {
            NSStatusBar.system.removeStatusItem(item)
        }
        statusItem = nil
    }

    // ----------------------------- 菜单动作 -----------------------------

    @objc private func openServiceSettings(_ sender: NSMenuItem) {
        guard let tabId = sender.representedObject as? String else { return }
        NSApp.activate(ignoringOtherApps: true)
        onOpenServiceSettings?(tabId)
    }

    @objc private func openMainWindow() {
        NSApp.activate(ignoringOtherApps: true)
        onOpenMainWindow?()
    }

    @objc private func openSpotlightWindow() {
        onOpenSpotlight?()
    }

    @objc private func openFolderSearchWindow() {
        onOpenFolderSearch?()
    }

    @objc private func openMarkdownEditorWindow() {
        onOpenMarkdownEditor?()
    }

    @objc private func openTranslatorWindow() {
        onOpenTranslator?()
    }

    @objc private func toggleSubtitles() {
        onToggleSubtitles?()
    }

    @objc private func quitAndStopAll() {
        NSApp.terminate(nil)
    }

    func menuWillOpen(_ menu: NSMenu) {
        refreshStatuses()
        pinLeftmost()
    }

    // ----------------------------- 状态获取与渲染 -----------------------------

    private func fetchJSON(_ path: String, completion: @escaping ([String: Any]?) -> Void) {
        guard let url = URL(string: "\(ProcessManager.baseURLString)\(path)") else {
            completion(nil)
            return
        }
        var request = URLRequest(url: url)
        request.timeoutInterval = 2.0
        URLSession.shared.dataTask(with: request) { data, response, error in
            guard error == nil,
                  let http = response as? HTTPURLResponse, http.statusCode == 200,
                  let data = data,
                  let obj = try? JSONSerialization.jsonObject(with: data) as? [String: Any] else {
                DispatchQueue.main.async { completion(nil) }
                return
            }
            DispatchQueue.main.async { completion(obj) }
        }.resume()
    }

    private func view(for state: ServiceState, port: String? = nil) -> ServiceView {
        switch state {
        case .online:
            return ServiceView(dot: Self.onlineDotColor, text: port.map { "\(lblReady) : \($0)" } ?? lblReady)
        case .starting:
            return ServiceView(dot: Self.startingDotColor, text: lblStarting)
        case .standby:
            return ServiceView(dot: Self.standbyDotColor, text: lblStandby)
        case .offline:
            return ServiceView(dot: Self.offlineDotColor, text: lblOffline)
        }
    }

    private func parseServiceState(_ raw: String?) -> ServiceState {
        switch raw {
        case "online": return .online
        case "starting": return .starting
        case "standby": return .standby
        default: return .offline
        }
    }

    func refreshStatuses() {
        fetchJSON("/api/services/status") { [weak self] json in
            guard let self = self else { return }

            let model = json?["model"] as? [String: Any]
            let isCloud = (model?["activeProvider"] as? String) == "deepseek"
            let modelPort = isCloud ? nil : (model?["port"] as? String)
            self.svcStatusItem.attributedTitle = self.statusLine(
                label: self.lblSvc,
                view: self.view(for: self.parseServiceState(model?["state"] as? String), port: modelPort)
            )

            let wiki = json?["wiki"] as? [String: Any]
            self.kbStatusItem.attributedTitle = self.statusLine(
                label: self.lblKB,
                view: self.view(for: self.parseServiceState(wiki?["state"] as? String), port: wiki?["port"] as? String)
            )

            let asr = json?["asr"] as? [String: Any]
            self.asrStatusItem.attributedTitle = self.statusLine(
                label: self.lblAsr,
                view: self.view(for: self.parseServiceState(asr?["state"] as? String), port: asr?["port"] as? String)
            )

            let tts = json?["tts"] as? [String: Any]
            self.ttsStatusItem.attributedTitle = self.statusLine(
                label: self.lblTts,
                view: self.view(for: self.parseServiceState(tts?["state"] as? String), port: tts?["port"] as? String)
            )

            let sub = json?["subtitles"] as? [String: Any]
            self.subtitlesStatusItem.attributedTitle = self.statusLine(
                label: self.lblSubtitlesSvc,
                view: self.view(for: self.parseServiceState(sub?["state"] as? String), port: sub?["port"] as? String)
            )

            let trans = json?["translate"] as? [String: Any]
            self.translateStatusItem.attributedTitle = self.statusLine(
                label: self.lblTranslateSvc,
                view: self.view(for: self.parseServiceState(trans?["state"] as? String), port: trans?["port"] as? String)
            )

            let ocr = json?["ocr"] as? [String: Any]
            self.ocrStatusItem.attributedTitle = self.statusLine(
                label: self.lblOcr,
                view: self.view(for: self.parseServiceState(ocr?["state"] as? String), port: ocr?["port"] as? String)
            )

            let fs = json?["folderSearch"] as? [String: Any]
            self.folderSearchStatusItem.attributedTitle = self.statusLine(
                label: self.lblFolderSearch,
                view: self.view(for: self.parseServiceState(fs?["state"] as? String), port: nil)
            )
        }
    }

    private func statusLine(label: String, view: ServiceView) -> NSAttributedString {
        let dot = NSAttributedString(
            string: "● ",
            attributes: [.foregroundColor: view.dot, .font: NSFont.systemFont(ofSize: 11)]
        )
        let body = NSAttributedString(
            string: "\(label)  ·  \(view.text)",
            attributes: [.font: NSFont.menuFont(ofSize: 13)]
        )
        let result = NSMutableAttributedString()
        result.append(dot)
        result.append(body)
        return result
    }

    // ----------------------------- 图标 -----------------------------

    private static func makeIcon() -> NSImage {
        if let url = Bundle.main.url(forResource: "StatusBarIcon", withExtension: "png"),
           let img = NSImage(contentsOf: url) {
            img.size = NSSize(width: 22, height: 22)
            img.isTemplate = true
            return img
        }
        let size: CGFloat = 18
        let image = NSImage(size: NSSize(width: size, height: size))
        image.lockFocus()
        NSColor.black.setStroke()
        let cx = size / 2
        let cy = size / 2
        let ringR: CGFloat = 3.2
        let offset: CGFloat = 2.6
        for i in 0..<3 {
            let angle = CGFloat(i) * (2 * .pi / 3) - .pi / 2
            let x = cx + cos(angle) * offset
            let y = cy + sin(angle) * offset
            let path = NSBezierPath(ovalIn: NSRect(x: x - ringR, y: y - ringR, width: ringR * 2, height: ringR * 2))
            path.lineWidth = 1.4
            path.stroke()
        }
        image.unlockFocus()
        image.isTemplate = true
        return image
    }

    // ----------------------------- 最靠左侧定位 -----------------------------

    private func pinLeftmost() {
        pinAttempts = 0
        attemptPinLeftmost()
    }

    private func attemptPinLeftmost() {
        guard let button = statusItem?.button,
              let selfView = button.superview,
              let container = selfView.superview else {
            pinAttempts += 1
            if pinAttempts < 12 {
                DispatchQueue.main.asyncAfter(deadline: .now() + 0.15) { [weak self] in
                    self?.attemptPinLeftmost()
                }
            }
            return
        }
        if container.subviews.first !== selfView {
            container.addSubview(selfView, positioned: .below, relativeTo: container.subviews.first)
        }
    }
}
