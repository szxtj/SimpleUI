import Cocoa

// 菜单栏状态图标（方案 2：「活跃优先」动态单菜单）
//
//  - 单击 / 右键行为一致：statusItem.menu 赋值后两种点击天然打开同一个菜单；
//  - 顶部「运行中 / 异常」动态区：只展示当前就绪（online）或启动中（starting）的服务；
//    全部待命/离线时收敛为一行提示；代理未连接时只显示一行「本地服务未连接」，不刷 8 个红点；
//  - 「全部服务 (8)」子菜单：按 核心对话 / 音视频 / 效率工具 三组列出全部 8 项受管服务，
//    标题不含端口与快捷键（统一放在 tooltip 里），点击任意一项直达对应服务设置卡片；
//  - 工具区补齐截屏 OCR，并新增「设置…」「存储与空间…」直达入口；
//  - 渲染与刷新稳定性：圆点通过 attributedTitle 的「● 」着色渲染，正文不指定 foregroundColor
//    以保留 AppKit 原生普通态/高亮反色；不在菜单打开/追踪期间增删菜单项或重排状态栏 subview
//    （避免 AppKit 高亮状态错位）。
class StatusBarController: NSObject, NSMenuDelegate {
    var onOpenMainWindow: (() -> Void)?
    var onOpenServiceSettings: ((String) -> Void)?
    var onOpenSpotlight: (() -> Void)?
    var onToggleSubtitles: (() -> Void)?
    var onOpenTranslator: (() -> Void)?
    var onOpenOCR: (() -> Void)?
    var onOpenFolderSearch: (() -> Void)?
    var onOpenMarkdownEditor: (() -> Void)?

    private var statusItem: NSStatusItem?
    private var rootMenu: NSMenu?
    private var activeHeaderItem: NSMenuItem?
    private var activeSectionItems: [NSMenuItem] = []
    private var allServicesMenuItem: NSMenuItem?
    private var allServicesSubmenu: NSMenu?
    private var toolsHeaderItem: NSMenuItem?

    private var svcStatusItem: NSMenuItem!
    private var kbStatusItem: NSMenuItem!
    private var asrStatusItem: NSMenuItem!
    private var ttsStatusItem: NSMenuItem!
    private var subtitlesStatusItem: NSMenuItem!
    private var translateStatusItem: NSMenuItem!
    private var ocrStatusItem: NSMenuItem!
    private var folderSearchStatusItem: NSMenuItem!

    private var coreGroupHeader: NSMenuItem?
    private var audioGroupHeader: NSMenuItem?
    private var toolGroupHeader: NSMenuItem?

    private var openMainItem: NSMenuItem?
    private var openSpotlightItem: NSMenuItem?
    private var translatorMenuItem: NSMenuItem?
    private var ocrActionMenuItem: NSMenuItem?
    private var subtitleMenuItem: NSMenuItem!
    private var folderSearchWindowItem: NSMenuItem?
    private var markdownEditorItem: NSMenuItem?
    private var settingsItem: NSMenuItem?
    private var storageItem: NSMenuItem?
    private var quitItem: NSMenuItem?

    private var isMenuOpen = false
    private var isFetchingStatus = false
    private var pendingActiveRebuild = false
    private var lastActiveKey = ""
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

    private struct ActiveEntry {
        var tabId: String
        var label: String
        var view: ServiceView
        var port: String?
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

    private static func statusLine(label: String, view: ServiceView?, dotColor: NSColor? = nil) -> NSAttributedString {
        let color = view?.dot ?? dotColor ?? offlineDotColor
        let dot = NSAttributedString(
            string: "● ",
            attributes: [.foregroundColor: color, .font: NSFont.systemFont(ofSize: 11)]
        )
        let text = view.map { "\(label)  ·  \($0.text)" } ?? label
        let body = NSAttributedString(
            string: text,
            attributes: [.font: NSFont.menuFont(ofSize: 13)]
        )
        let result = NSMutableAttributedString()
        result.append(dot)
        result.append(body)
        return result
    }

    private var lastJSON: [String: Any]?
    private var lastFetchSucceeded: Bool?

    // ----------------------------- 中英文 -----------------------------

    private var zh: Bool { AppLocale.isZh }

    private var lblActiveHeader: String { zh ? "运行中 / 异常" : "Active / Issues" }
    private var lblAllServices: String { zh ? "全部服务 (8)" : "All Services (8)" }
    private var lblAllStandby: String { zh ? "所有服务待命中" : "All services standing by" }
    private var lblProxyDisconnected: String { zh ? "本地服务未连接" : "Local service disconnected" }
    private var lblGroupCore: String { zh ? "核心对话" : "Core" }
    private var lblGroupAudio: String { zh ? "音视频" : "Audio" }
    private var lblGroupTools: String { zh ? "效率工具" : "Tools" }
    private var lblToolsHeader: String { zh ? "工具" : "Tools" }

    private var lblSvc: String { zh ? "聊天模型" : "Chat Model" }
    private var lblKB: String { zh ? "知识库" : "Knowledge Base" }
    private var lblAsr: String { zh ? "语音输入" : "Voice Input" }
    private var lblTts: String { zh ? "语音合成" : "Voice Synthesis" }
    private var lblSubtitlesSvc: String { zh ? "实时字幕" : "Live Subtitles" }
    private var lblTranslateSvc: String { zh ? "快捷翻译" : "Quick Translate" }
    private var lblOcr: String { zh ? "视觉图文识别" : "Visual OCR" }
    private var lblFolderSearch: String { zh ? "文件夹检索" : "Folder Search" }

    private var lblReady: String { zh ? "就绪" : "Ready" }
    private var lblOffline: String { zh ? "离线" : "Offline" }
    private var lblStarting: String { zh ? "启动中" : "Starting" }
    private var lblStandby: String { zh ? "待命" : "Standby" }

    private var lblOpenMain: String { zh ? "主窗口" : "Main Window" }
    private var lblOpenSpotlight: String { zh ? "悬浮快问" : "Spotlight" }
    private var lblTranslator: String { zh ? "快捷翻译" : "Quick Translate" }
    private var lblOcrAction: String { zh ? "截屏识别为 Markdown" : "Capture & OCR to Markdown" }
    private var lblSubtitles: String { zh ? "实时双语字幕" : "Live Subtitles" }
    private var lblOpenFolderSearch: String { zh ? "文件夹检索" : "Folder Search" }
    private var lblOpenMarkdown: String { zh ? "Markdown 编辑器" : "Markdown Editor" }

    private var lblSettings: String { zh ? "设置…" : "Settings…" }
    private var lblStorage: String { zh ? "存储与空间…" : "Storage & Media…" }
    private var lblQuit: String { zh ? "退出并停止所有服务" : "Quit & Stop All Services" }

    private func tipOpenSettings(_ name: String, port: String? = nil, extra: String? = nil) -> String {
        var base = zh ? "点击打开「\(name)」设置" : "Click to open \(name) settings"
        var details: [String] = []
        if let port = port, !port.isEmpty {
            details.append(zh ? "端口 \(port)" : "Port \(port)")
        }
        if let extra = extra, !extra.isEmpty {
            details.append(extra)
        }
        if !details.isEmpty {
            let joined = details.joined(separator: " · ")
            base += zh ? "（\(joined)）" : " (\(joined))"
        }
        return base
    }

    private var tipTranslator: String {
        zh ? "唤起或隐藏快捷翻译面板 (⌥⇧Space)" : "Toggle quick translation overlay (⌥⇧Space)"
    }
    private var tipOcrAction: String {
        zh ? "框选屏幕区域并识别为 Markdown 写入剪贴板 (⌘⇧2)" : "Select a screen region and copy OCR Markdown (⌘⇧2)"
    }
    private var tipSubtitles: String {
        zh ? "开启或关闭实时双语字幕悬浮窗" : "Toggle live bilingual subtitle overlay"
    }
    private var tipOpenFolderSearch: String {
        zh ? "打开独立的文件夹快速检索窗口（按内容找文档、按画面找图片）"
           : "Open the standalone folder search window (find documents by content, images by scene)"
    }
    private var tipOpenMarkdown: String {
        zh ? "打开独立的 Markdown 编辑器窗口（编辑 / 分栏 / 浏览）"
           : "Open the standalone Markdown Editor window (edit / split / read)"
    }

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
        rootMenu = menu

        // 1. 活跃服务区（动态插入于 activeHeader 和 allServicesMenuItem 之间）
        let activeHeader = NSMenuItem.sectionHeader(title: lblActiveHeader)
        activeHeaderItem = activeHeader
        menu.addItem(activeHeader)

        // 2. 全部服务 (8) 子菜单（分三组，不含端口号）
        let allItem = NSMenuItem(title: lblAllServices, action: nil, keyEquivalent: "")
        let sub = NSMenu(title: lblAllServices)
        sub.autoenablesItems = false

        let coreHdr = NSMenuItem.sectionHeader(title: lblGroupCore)
        coreGroupHeader = coreHdr
        sub.addItem(coreHdr)
        svcStatusItem = serviceStatusItem(tabId: "svc-model", toolTip: tipOpenSettings(lblSvc))
        sub.addItem(svcStatusItem)
        kbStatusItem = serviceStatusItem(tabId: "svc-kb", toolTip: tipOpenSettings(lblKB))
        sub.addItem(kbStatusItem)

        let audioHdr = NSMenuItem.sectionHeader(title: lblGroupAudio)
        audioGroupHeader = audioHdr
        sub.addItem(audioHdr)
        asrStatusItem = serviceStatusItem(tabId: "svc-asr", toolTip: tipOpenSettings(lblAsr))
        sub.addItem(asrStatusItem)
        ttsStatusItem = serviceStatusItem(tabId: "svc-tts", toolTip: tipOpenSettings(lblTts))
        sub.addItem(ttsStatusItem)
        subtitlesStatusItem = serviceStatusItem(tabId: "svc-subtitles", toolTip: tipOpenSettings(lblSubtitlesSvc))
        sub.addItem(subtitlesStatusItem)

        let toolHdr = NSMenuItem.sectionHeader(title: lblGroupTools)
        toolGroupHeader = toolHdr
        sub.addItem(toolHdr)
        translateStatusItem = serviceStatusItem(tabId: "svc-translate", toolTip: tipOpenSettings(lblTranslateSvc))
        sub.addItem(translateStatusItem)
        ocrStatusItem = serviceStatusItem(tabId: "svc-ocr", toolTip: tipOpenSettings(lblOcr))
        sub.addItem(ocrStatusItem)
        folderSearchStatusItem = serviceStatusItem(tabId: "svc-folder-search", toolTip: tipOpenSettings(lblFolderSearch))
        sub.addItem(folderSearchStatusItem)

        allItem.submenu = sub
        allServicesMenuItem = allItem
        allServicesSubmenu = sub
        menu.addItem(allItem)

        menu.addItem(NSMenuItem.separator())

        // 3. 主窗口 & 工具区
        let openMain = NSMenuItem(title: lblOpenMain, action: #selector(openMainWindow), keyEquivalent: "")
        openMain.target = self
        openMainItem = openMain
        menu.addItem(openMain)

        let toolsHeader = NSMenuItem.sectionHeader(title: lblToolsHeader)
        toolsHeaderItem = toolsHeader
        menu.addItem(toolsHeader)

        let openSpotlight = NSMenuItem(title: "\(lblOpenSpotlight)  (⌥Space)", action: #selector(openSpotlightWindow), keyEquivalent: "")
        openSpotlight.target = self
        openSpotlightItem = openSpotlight
        menu.addItem(openSpotlight)

        let openTranslator = NSMenuItem(title: "\(lblTranslator)  (⌥⇧Space)", action: #selector(openTranslatorWindow), keyEquivalent: "")
        openTranslator.target = self
        openTranslator.toolTip = tipTranslator
        translatorMenuItem = openTranslator
        menu.addItem(openTranslator)

        let openOcr = NSMenuItem(title: "\(lblOcrAction)  (⌘⇧2)", action: #selector(triggerOCR), keyEquivalent: "")
        openOcr.target = self
        openOcr.toolTip = tipOcrAction
        ocrActionMenuItem = openOcr
        menu.addItem(openOcr)

        let openSubtitles = NSMenuItem(title: lblSubtitles, action: #selector(toggleSubtitles), keyEquivalent: "")
        openSubtitles.target = self
        openSubtitles.toolTip = tipSubtitles
        subtitleMenuItem = openSubtitles
        menu.addItem(openSubtitles)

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

        menu.addItem(NSMenuItem.separator())

        // 4. 设置 & 存储直达
        let settings = NSMenuItem(title: lblSettings, action: #selector(openGeneralSettings), keyEquivalent: "")
        settings.target = self
        settingsItem = settings
        menu.addItem(settings)

        let storage = NSMenuItem(title: lblStorage, action: #selector(openStorageSettings), keyEquivalent: "")
        storage.target = self
        storageItem = storage
        menu.addItem(storage)

        menu.addItem(NSMenuItem.separator())

        // 5. 退出
        let quit = NSMenuItem(title: lblQuit, action: #selector(quitAndStopAll), keyEquivalent: "")
        quit.target = self
        quitItem = quit
        menu.addItem(quit)

        item.menu = menu

        // 初始渲染占位态 + 拉一次最新状态（之后不再常驻后台轮询）
        applyStatuses(json: nil, connected: false)
        refreshStatuses()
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
            self.activeHeaderItem?.title = self.lblActiveHeader
            self.allServicesMenuItem?.title = self.lblAllServices
            self.allServicesSubmenu?.title = self.lblAllServices
            self.coreGroupHeader?.title = self.lblGroupCore
            self.audioGroupHeader?.title = self.lblGroupAudio
            self.toolGroupHeader?.title = self.lblGroupTools
            self.toolsHeaderItem?.title = self.lblToolsHeader

            self.openMainItem?.title = self.lblOpenMain
            self.openSpotlightItem?.title = "\(self.lblOpenSpotlight)  (⌥Space)"
            self.translatorMenuItem?.title = "\(self.lblTranslator)  (⌥⇧Space)"
            self.translatorMenuItem?.toolTip = self.tipTranslator
            self.ocrActionMenuItem?.title = "\(self.lblOcrAction)  (⌘⇧2)"
            self.ocrActionMenuItem?.toolTip = self.tipOcrAction
            self.subtitleMenuItem?.title = self.lblSubtitles
            self.subtitleMenuItem?.toolTip = self.tipSubtitles
            self.folderSearchWindowItem?.title = self.lblOpenFolderSearch
            self.folderSearchWindowItem?.toolTip = self.tipOpenFolderSearch
            self.markdownEditorItem?.title = self.lblOpenMarkdown
            self.markdownEditorItem?.toolTip = self.tipOpenMarkdown
            self.settingsItem?.title = self.lblSettings
            self.storageItem?.title = self.lblStorage
            self.quitItem?.title = self.lblQuit

            self.lastActiveKey = ""
            if let connected = self.lastFetchSucceeded {
                self.applyStatuses(json: self.lastJSON, connected: connected, allowStructuralUpdate: !self.isMenuOpen)
            }
            self.refreshStatuses()
        }
    }

    func teardown() {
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

    @objc private func openGeneralSettings() {
        NSApp.activate(ignoringOtherApps: true)
        onOpenServiceSettings?("general")
    }

    @objc private func openStorageSettings() {
        NSApp.activate(ignoringOtherApps: true)
        onOpenServiceSettings?("storage")
    }

    @objc private func openMainWindow() {
        NSApp.activate(ignoringOtherApps: true)
        onOpenMainWindow?()
    }

    @objc private func openSpotlightWindow() {
        onOpenSpotlight?()
    }

    @objc private func openTranslatorWindow() {
        onOpenTranslator?()
    }

    @objc private func triggerOCR() {
        onOpenOCR?()
    }

    @objc private func toggleSubtitles() {
        onToggleSubtitles?()
    }

    @objc private func openFolderSearchWindow() {
        NSApp.activate(ignoringOtherApps: true)
        onOpenFolderSearch?()
    }

    @objc private func openMarkdownEditorWindow() {
        NSApp.activate(ignoringOtherApps: true)
        onOpenMarkdownEditor?()
    }

    @objc private func quitAndStopAll() {
        NSApp.terminate(nil)
    }

    // ----------------------------- NSMenuDelegate -----------------------------

    func menuWillOpen(_ menu: NSMenu) {
        guard menu === rootMenu else { return }
        if pendingActiveRebuild, let connected = lastFetchSucceeded {
            pendingActiveRebuild = false
            applyStatuses(json: lastJSON, connected: connected, allowStructuralUpdate: true)
        }
        isMenuOpen = true
        refreshStatuses()
    }

    func menuDidClose(_ menu: NSMenu) {
        guard menu === rootMenu else { return }
        isMenuOpen = false
        if pendingActiveRebuild, let connected = lastFetchSucceeded {
            pendingActiveRebuild = false
            applyStatuses(json: lastJSON, connected: connected, allowStructuralUpdate: true)
        }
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

    private func view(for state: ServiceState) -> ServiceView {
        switch state {
        case .online:
            return ServiceView(dot: Self.onlineDotColor, text: lblReady)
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
        guard !isFetchingStatus else { return }
        isFetchingStatus = true
        fetchJSON("/api/services/status") { [weak self] json in
            guard let self = self else { return }
            self.isFetchingStatus = false
            let connected = (json != nil)
            self.lastJSON = json
            self.lastFetchSucceeded = connected
            self.applyStatuses(json: json, connected: connected, allowStructuralUpdate: !self.isMenuOpen)
        }
    }

    private func applyStatuses(json: [String: Any]?, connected: Bool, allowStructuralUpdate: Bool = true) {
        func entry(key: String, tabId: String, title: String, item: NSMenuItem, hidePort: Bool = false, extraTip: String? = nil) -> ActiveEntry? {
            let dict = json?[key] as? [String: Any]
            let isCloud = (key == "model") && ((dict?["activeProvider"] as? String) == "deepseek")
            let port = (hidePort || isCloud) ? nil : (dict?["port"] as? String)
            let state: ServiceState = connected ? parseServiceState(dict?["state"] as? String) : .offline
            let sv = view(for: state)
            item.image = nil
            item.attributedTitle = Self.statusLine(
                label: title,
                view: connected ? sv : ServiceView(dot: Self.offlineDotColor, text: lblOffline)
            )
            item.toolTip = tipOpenSettings(title, port: port, extra: extraTip)
            if connected && (state == .online || state == .starting) {
                return ActiveEntry(tabId: tabId, label: title, view: sv, port: port)
            }
            return nil
        }

        var actives: [ActiveEntry] = []
        let asrHint = zh ? "长按右 ⌘ 触发" : "Hold Right ⌘ to dictate"
        if let e = entry(key: "model", tabId: "svc-model", title: lblSvc, item: svcStatusItem) { actives.append(e) }
        if let e = entry(key: "wiki", tabId: "svc-kb", title: lblKB, item: kbStatusItem) { actives.append(e) }
        if let e = entry(key: "asr", tabId: "svc-asr", title: lblAsr, item: asrStatusItem, extraTip: asrHint) { actives.append(e) }
        if let e = entry(key: "tts", tabId: "svc-tts", title: lblTts, item: ttsStatusItem) { actives.append(e) }
        if let e = entry(key: "subtitles", tabId: "svc-subtitles", title: lblSubtitlesSvc, item: subtitlesStatusItem) { actives.append(e) }
        if let e = entry(key: "translate", tabId: "svc-translate", title: lblTranslateSvc, item: translateStatusItem) { actives.append(e) }
        if let e = entry(key: "ocr", tabId: "svc-ocr", title: lblOcr, item: ocrStatusItem) { actives.append(e) }
        if let e = entry(key: "folderSearch", tabId: "svc-folder-search", title: lblFolderSearch, item: folderSearchStatusItem, hidePort: true) { actives.append(e) }

        let nextKey = connected
            ? (actives.isEmpty ? "standby" : actives.map(\.tabId).joined(separator: ","))
            : "disconnected"

        if nextKey == lastActiveKey && !activeSectionItems.isEmpty {
            // 活跃项集合未变：仅原地刷新文案与彩灯，绝不增删菜单项
            if connected && !actives.isEmpty && activeSectionItems.count == actives.count {
                for (item, entry) in zip(activeSectionItems, actives) {
                    item.image = nil
                    item.attributedTitle = Self.statusLine(label: entry.label, view: entry.view)
                    item.toolTip = tipOpenSettings(entry.label, port: entry.port)
                }
            }
            return
        }

        if !allowStructuralUpdate {
            pendingActiveRebuild = true
            return
        }

        lastActiveKey = nextKey
        pendingActiveRebuild = false
        rebuildActiveSection(actives: actives, connected: connected)
    }

    private func rebuildActiveSection(actives: [ActiveEntry], connected: Bool) {
        guard let menu = rootMenu, let header = activeHeaderItem else { return }

        for old in activeSectionItems {
            if menu.index(of: old) != -1 {
                menu.removeItem(old)
            }
        }
        activeSectionItems.removeAll()

        let insertStart = menu.index(of: header) + 1
        guard insertStart > 0 else { return }

        let newItems: [NSMenuItem]
        if !connected {
            let item = NSMenuItem(title: "", action: nil, keyEquivalent: "")
            item.isEnabled = false
            item.attributedTitle = Self.statusLine(
                label: lblProxyDisconnected,
                view: nil,
                dotColor: Self.offlineDotColor
            )
            newItems = [item]
        } else if actives.isEmpty {
            let item = NSMenuItem(title: lblAllStandby, action: nil, keyEquivalent: "")
            item.isEnabled = false
            newItems = [item]
        } else {
            newItems = actives.map { entry in
                let item = NSMenuItem(title: "", action: #selector(openServiceSettings(_:)), keyEquivalent: "")
                item.target = self
                item.isEnabled = true
                item.representedObject = entry.tabId
                item.attributedTitle = Self.statusLine(label: entry.label, view: entry.view)
                item.toolTip = tipOpenSettings(entry.label, port: entry.port)
                return item
            }
        }

        for (offset, item) in newItems.enumerated() {
            menu.insertItem(item, at: insertStart + offset)
            activeSectionItems.append(item)
        }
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
