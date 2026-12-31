import Cocoa
import WebKit

public enum AppLocale {
    public static let storageKey = "simpleui_app_language"
    public static var explicitLang: String? = UserDefaults.standard.string(forKey: storageKey)

    public static var isZh: Bool {
        if let explicit = explicitLang {
            return explicit.hasPrefix("zh")
        }
        return Locale.preferredLanguages.first?.hasPrefix("zh") ?? false
    }

    public static func update(lang: String?) {
        if let l = lang, !l.isEmpty, l != "system" {
            explicitLang = l
            UserDefaults.standard.set(l, forKey: storageKey)
        } else {
            explicitLang = nil
            UserDefaults.standard.removeObject(forKey: storageKey)
        }
    }
}

class AppDelegate: NSObject, NSApplicationDelegate {
    private var mainWindowController: MainWindowController!
    private var spotlightController: SpotlightPanelController!
    var statusBarController: StatusBarController!
    private var voiceOverlayController: VoiceOverlayPanelController!
    private var subtitleOverlayController: SubtitleOverlayPanelController!
    var translationPanelController: TranslationPanelController!
    var markdownEditorController: MarkdownEditorPanelController!
    var folderSearchController: FolderSearchPanelController!

    /// 临时启动追踪：写到 /tmp，便于定位「应用起来但代理没起」这类只能现场复现的问题
    func applicationDidFinishLaunching(_ notification: Notification) {
        NSApp.setActivationPolicy(.regular)

        // Setup Main Menu
        setupMainMenu()

        // Initialize Window Controllers
        mainWindowController = MainWindowController()
        spotlightController = SpotlightPanelController()
        voiceOverlayController = VoiceOverlayPanelController()
        subtitleOverlayController = SubtitleOverlayPanelController()
        translationPanelController = TranslationPanelController()
        translationPanelController.preload()
        // Markdown 编辑器：无后台服务，按需打开
        markdownEditorController = MarkdownEditorPanelController()
        folderSearchController = FolderSearchPanelController()

        spotlightController.onOpenMainWindow = { [weak self] in
            // Focus and trigger in-memory session sync without reloading the whole web page
            self?.mainWindowController.showAndFocus()
        }

        mainWindowController.onShrinkToSpotlight = { [weak self] sessionId, isExpanded in
            self?.spotlightController.showWithSession(sessionId: sessionId, isExpanded: isExpanded)
        }

        mainWindowController.onOpenSessionInSpotlight = { [weak self] sessionId, isExpanded in
            // 仅打开小窗口：不隐藏、不切换主窗口，主窗口当前会话与滚动位置原样保留
            self?.spotlightController.showWithSession(sessionId: sessionId, isExpanded: isExpanded)
        }

        // Start Proxy if needed and show Main Window
        // 注意：字幕窗口（subtitleOverlayController）严格按需加载，启动时不预加载 WebView 或后台模型
        startBackendAndLoadUI()

        // Register Global HotKeys (Option + Space for Spotlight, Option + Shift + Space for Translator, Command + Shift + 2 for OCR)
        HotKeyManager.shared.onTrigger = { [weak self] in
            self?.spotlightController.toggle()
        }
        HotKeyManager.shared.onTranslatorTrigger = { [weak self] in
            self?.translationPanelController.toggle()
        }
        HotKeyManager.shared.onOCRTrigger = {
            OCRManager.shared.startCapture()
        }
        HotKeyManager.shared.register()

        // 监听焦点窗口变化，驱动顶部菜单栏（方案 C：上下文自适应）
        NotificationCenter.default.addObserver(
            self,
            selector: #selector(handleWindowDidBecomeKey(_:)),
            name: NSWindow.didBecomeKeyNotification,
            object: nil
        )

        // 全局语音输入：长按右侧 Command 键 → 语音转文字
        // 状态实时驱动屏幕底部居中的悬浮胶囊 UI
        VoiceInputManager.shared.onStateChange = { [weak self] state, level, text, action in
            self?.voiceOverlayController.update(state: state, level: level, text: text, action: action)
        }
        VoiceInputManager.shared.install()

        // Menu bar status icon (single icon, left & right click open the same menu)
        statusBarController = StatusBarController()
        statusBarController.onOpenMainWindow = { [weak self] in
            self?.mainWindowController.showAndFocus()
        }
        statusBarController.onOpenServiceSettings = { [weak self] tabId in
            self?.mainWindowController.openSettingsTab(tabId)
        }
        statusBarController.onOpenSpotlight = { [weak self] in
            self?.spotlightController.show()
        }
        statusBarController.onOpenTranslator = { [weak self] in
            self?.translationPanelController.toggle()
        }
        // 独立窗口入口（与侧栏按钮同一套 controller）
        statusBarController.onOpenFolderSearch = { [weak self] in
            self?.folderSearchController.show()
        }
        statusBarController.onOpenMarkdownEditor = { [weak self] in
            self?.markdownEditorController.showAndFocus()
        }
        statusBarController.onToggleSubtitles = { [weak self] in
            self?.subtitleOverlayController.toggle()
        }
        statusBarController.onOpenOCR = {
            OCRManager.shared.startCapture()
        }
        subtitleOverlayController.onVisibilityChanged = { [weak self] visible in
            self?.statusBarController?.updateSubtitleActiveState(visible)
            self?.updateWindowMenuSubtitleState(visible)
        }
        statusBarController.setup()
    }

    private func startBackendAndLoadUI() {
        ProcessManager.shared.startProxyIfNeeded { [weak self] success in
            DispatchQueue.main.async {
                guard let self = self else { return }
                if success {
                    self.mainWindowController.loadContent()
                    self.mainWindowController.showAndFocus()
                    self.spotlightController.loadContent()
                    self.voiceOverlayController.loadContent()
                    self.statusBarController?.refreshStatuses()
                } else {
                    self.presentProxyStartupFailureAlert()
                }
            }
        }
    }

    private func presentProxyStartupFailureAlert() {
        let isZh = AppLocale.isZh
        let detail = ProcessManager.shared.lastLaunchError ?? (isZh ? "本地代理进程未响应（端口 31235）。" : "Local proxy service did not respond on port 31235.")
        let alert = NSAlert()
        alert.alertStyle = .critical
        alert.messageText = isZh ? "SimpleUI 本地服务启动失败" : "Failed to Start SimpleUI Local Service"
        alert.informativeText = isZh
            ? "\(detail)\n\n请检查端口 31235 是否被占用，或查看日志 ~/Library/Logs/simpleui-*.log。"
            : "\(detail)\n\nPlease check if port 31235 is in use, or inspect ~/Library/Logs/simpleui-*.log."
        alert.addButton(withTitle: isZh ? "重试" : "Retry")
        alert.addButton(withTitle: isZh ? "退出" : "Quit")
        let response = alert.runModal()
        if response == .alertFirstButtonReturn {
            startBackendAndLoadUI()
        } else {
            NSApp.terminate(nil)
        }
    }

    func applicationShouldHandleReopen(_ sender: NSApplication, hasVisibleWindows flag: Bool) -> Bool {
        // 冷启动时 LaunchServices 可能在 applicationDidFinishLaunching 之前就投递 reopen，
        // 此时 mainWindowController 还是 nil —— 强解包会直接 SIGTRAP（实测崩溃栈就在这里）。
        if !flag, let controller = mainWindowController {
            controller.showAndFocus()
        }
        return true
    }

    // MARK: - 退出：先停服务，再退出

    private var isTerminating = false
    private var didReplyToTermination = false
    private var didTeardownUI = false

    /// Dock 右键退出 / Cmd+Q / 状态栏菜单三条路径都汇到这里。
    ///
    /// 用 `applicationShouldTerminate` + `.terminateLater`，而不是在 `applicationWillTerminate`
    /// 里发个信号就走：这样「App 图标消失」时，代理与全部受管服务（含字幕模型进程）已经确认全部停止，
    /// 不会留下「App 没了但服务还在跑」的窗口。
    func applicationShouldTerminate(_ sender: NSApplication) -> NSApplication.TerminateReply {
        if isTerminating { return .terminateLater }

        // 编辑器里有未保存内容时先拦一下 —— 退出是唯一会无声丢掉用户输入的操作
        if !(markdownEditorController?.confirmQuitWithUnsavedChanges() ?? true) {
            return .terminateCancel
        }

        isTerminating = true

        // 若字幕窗口正开着，先停止内录并关闭窗口
        subtitleOverlayController?.hide()

        ProcessManager.shared.stopAllServices { [weak self] in
            self?.teardownUI()
            self?.replyTermination()
        }

        // 安全阀：清理异常卡住时也不能让 App 退不掉（用户可能在注销 / 关机）
        DispatchQueue.main.asyncAfter(deadline: .now() + 15) { [weak self] in
            self?.teardownUI()
            self?.replyTermination()
        }

        return .terminateLater
    }

    private func replyTermination() {
        guard !didReplyToTermination else { return }
        didReplyToTermination = true
        NSApp.reply(toApplicationShouldTerminate: true)
    }

    private func teardownUI() {
        guard !didTeardownUI else { return }
        didTeardownUI = true
        NotificationCenter.default.removeObserver(self, name: NSWindow.didBecomeKeyNotification, object: nil)
        translationPanelController?.hide()
        subtitleOverlayController?.hide()
        markdownEditorController?.hide()
        folderSearchController?.hide()
        spotlightController?.hide()
        voiceOverlayController?.hide()
        statusBarController?.teardown()
        HotKeyManager.shared.unregister()
        VoiceInputManager.shared.uninstall()
    }

    func applicationWillTerminate(_ notification: Notification) {
        teardownUI()
        MainWindowController.cleanupAllTrackedWordExports()
        ProcessManager.shared.stop()
    }

    // MARK: - 顶部菜单栏（方案 C：5 个一级菜单，文件/视图随焦点窗口自适应）

    private enum MenuContext {
        case main
        case markdownEditor
        case folderSearch
        case spotlight
        case translator
    }

    private var fileMenu: NSMenu?
    private var viewMenu: NSMenu?
    private var windowMenuSubtitleItem: NSMenuItem?
    private var isSubtitleOverlayVisible = false
    private var lastAppliedMenuContext: MenuContext?

    private func currentMenuContext() -> MenuContext {
        guard let key = NSApp.keyWindow else { return .main }
        if key === markdownEditorController?.window { return .markdownEditor }
        if key === folderSearchController?.window { return .folderSearch }
        if key === spotlightController?.window { return .spotlight }
        if key === translationPanelController?.window { return .translator }
        return .main
    }

    @objc private func handleWindowDidBecomeKey(_ notification: Notification) {
        let context = currentMenuContext()
        guard context != lastAppliedMenuContext else { return }
        rebuildAdaptiveMenus(for: context)
    }

    func updateWindowMenuSubtitleState(_ active: Bool) {
        DispatchQueue.main.async { [weak self] in
            self?.isSubtitleOverlayVisible = active
            self?.windowMenuSubtitleItem?.state = active ? .on : .off
        }
    }

    func setupMainMenu() {
        let isZh = AppLocale.isZh
        let mainMenu = NSMenu()

        // 1. Application Menu (SimpleUI)
        let appMenuItem = NSMenuItem()
        let appMenu = NSMenu()
        appMenu.autoenablesItems = false
        let aboutItem = NSMenuItem(
            title: isZh ? "关于 SimpleUI" : "About SimpleUI",
            action: #selector(NSApplication.orderFrontStandardAboutPanel(_:)),
            keyEquivalent: ""
        )
        appMenu.addItem(aboutItem)
        appMenu.addItem(NSMenuItem.separator())

        let settingsItem = NSMenuItem(
            title: isZh ? "设置…" : "Settings…",
            action: #selector(openSettingsGeneral),
            keyEquivalent: ","
        )
        settingsItem.target = self
        appMenu.addItem(settingsItem)

        let storageItem = NSMenuItem(
            title: isZh ? "存储与空间…" : "Storage & Media…",
            action: #selector(openSettingsStorage),
            keyEquivalent: ""
        )
        storageItem.target = self
        appMenu.addItem(storageItem)
        appMenu.addItem(NSMenuItem.separator())

        appMenu.addItem(withTitle: isZh ? "隐藏 SimpleUI" : "Hide SimpleUI", action: #selector(NSApplication.hide(_:)), keyEquivalent: "h")
        let hideOthers = NSMenuItem(title: isZh ? "隐藏其他" : "Hide Others", action: #selector(NSApplication.hideOtherApplications(_:)), keyEquivalent: "h")
        hideOthers.keyEquivalentModifierMask = [.command, .option]
        appMenu.addItem(hideOthers)
        appMenu.addItem(withTitle: isZh ? "显示全部" : "Show All", action: #selector(NSApplication.unhideAllApplications(_:)), keyEquivalent: "")
        appMenu.addItem(NSMenuItem.separator())
        appMenu.addItem(withTitle: isZh ? "退出并停止所有服务" : "Quit & Stop All Services", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
        appMenuItem.submenu = appMenu
        mainMenu.addItem(appMenuItem)

        // 2. File Menu (上下文自适应)
        let fileMenuItem = NSMenuItem()
        let newFileMenu = NSMenu(title: isZh ? "文件" : "File")
        newFileMenu.autoenablesItems = false
        fileMenuItem.submenu = newFileMenu
        fileMenu = newFileMenu
        mainMenu.addItem(fileMenuItem)

        // 3. Edit Menu (Crucial for Cmd+C, Cmd+V, Cmd+A, Cmd+Z in WKWebView!)
        let editMenuItem = NSMenuItem()
        let editMenu = NSMenu(title: isZh ? "编辑" : "Edit")
        editMenu.addItem(withTitle: isZh ? "撤销" : "Undo", action: Selector(("undo:")), keyEquivalent: "z")
        let redoItem = NSMenuItem(title: isZh ? "重做" : "Redo", action: Selector(("redo:")), keyEquivalent: "z")
        redoItem.keyEquivalentModifierMask = [.command, .shift]
        editMenu.addItem(redoItem)
        editMenu.addItem(NSMenuItem.separator())
        editMenu.addItem(withTitle: isZh ? "剪切" : "Cut", action: #selector(NSText.cut(_:)), keyEquivalent: "x")
        editMenu.addItem(withTitle: isZh ? "复制" : "Copy", action: #selector(NSText.copy(_:)), keyEquivalent: "c")
        editMenu.addItem(withTitle: isZh ? "粘贴" : "Paste", action: #selector(NSText.paste(_:)), keyEquivalent: "v")
        editMenu.addItem(withTitle: isZh ? "全选" : "Select All", action: #selector(NSText.selectAll(_:)), keyEquivalent: "a")
        editMenuItem.submenu = editMenu
        mainMenu.addItem(editMenuItem)

        // 4. View Menu (上下文自适应；已移除 ⌘R)
        let viewMenuItem = NSMenuItem()
        let newViewMenu = NSMenu(title: isZh ? "视图" : "View")
        newViewMenu.autoenablesItems = false
        viewMenuItem.submenu = newViewMenu
        viewMenu = newViewMenu
        mainMenu.addItem(viewMenuItem)

        // 5. Window Menu (标准窗口操作 + 全部 6 个工具；全局热键仅作文字提示，不重复绑定 keyEquivalent)
        let windowMenuItem = NSMenuItem()
        let windowMenu = NSMenu(title: isZh ? "窗口" : "Window")
        windowMenu.addItem(withTitle: isZh ? "最小化" : "Minimize", action: #selector(NSWindow.performMiniaturize(_:)), keyEquivalent: "m")
        windowMenu.addItem(withTitle: isZh ? "缩放" : "Zoom", action: #selector(NSWindow.performZoom(_:)), keyEquivalent: "")
        let fullScreenItem = NSMenuItem(
            title: isZh ? "进入全屏" : "Enter Full Screen",
            action: #selector(NSWindow.toggleFullScreen(_:)),
            keyEquivalent: "f"
        )
        fullScreenItem.keyEquivalentModifierMask = [.command, .control]
        windowMenu.addItem(fullScreenItem)
        windowMenu.addItem(withTitle: isZh ? "关闭窗口" : "Close Window", action: #selector(NSWindow.performClose(_:)), keyEquivalent: "w")
        windowMenu.addItem(NSMenuItem.separator())

        let mainWinItem = NSMenuItem(title: isZh ? "主窗口" : "Main Window", action: #selector(openMainWindow), keyEquivalent: "")
        mainWinItem.target = self
        windowMenu.addItem(mainWinItem)

        let spotlightItem = NSMenuItem(title: isZh ? "悬浮快问  (⌥Space)" : "Spotlight  (⌥Space)", action: #selector(toggleSpotlightWindow), keyEquivalent: "")
        spotlightItem.target = self
        windowMenu.addItem(spotlightItem)

        let translatorItem = NSMenuItem(title: isZh ? "快捷翻译  (⌥⇧Space)" : "Quick Translate  (⌥⇧Space)", action: #selector(toggleTranslatorWindow), keyEquivalent: "")
        translatorItem.target = self
        windowMenu.addItem(translatorItem)

        let ocrItem = NSMenuItem(title: isZh ? "截屏识别为 Markdown  (⌘⇧2)" : "Capture & OCR to Markdown  (⌘⇧2)", action: #selector(triggerOCRCapture), keyEquivalent: "")
        ocrItem.target = self
        windowMenu.addItem(ocrItem)

        let subtitleItem = NSMenuItem(title: isZh ? "实时双语字幕" : "Live Subtitles", action: #selector(toggleSubtitlesWindow), keyEquivalent: "")
        subtitleItem.target = self
        subtitleItem.state = isSubtitleOverlayVisible ? .on : .off
        windowMenuSubtitleItem = subtitleItem
        windowMenu.addItem(subtitleItem)

        let folderSearchItem = NSMenuItem(title: isZh ? "文件夹检索" : "Folder Search", action: #selector(openFolderSearchWindow), keyEquivalent: "")
        folderSearchItem.target = self
        windowMenu.addItem(folderSearchItem)

        let markdownItem = NSMenuItem(title: isZh ? "Markdown 编辑器" : "Markdown Editor", action: #selector(openMarkdownEditorWindow), keyEquivalent: "")
        markdownItem.target = self
        windowMenu.addItem(markdownItem)

        windowMenu.addItem(NSMenuItem.separator())
        windowMenu.addItem(withTitle: isZh ? "前置全部窗口" : "Bring All to Front", action: #selector(NSApplication.arrangeInFront(_:)), keyEquivalent: "")

        windowMenuItem.submenu = windowMenu
        mainMenu.addItem(windowMenuItem)

        NSApp.mainMenu = mainMenu
        NSApp.windowsMenu = windowMenu

        // 根据当前焦点窗口填充文件/视图菜单（切语言时保留当前窗口上下文）
        rebuildAdaptiveMenus(for: currentMenuContext())
    }

    private func makeActionItem(_ title: String, action: Selector, enabled: Bool = true) -> NSMenuItem {
        let item = NSMenuItem(title: title, action: action, keyEquivalent: "")
        item.target = self
        item.isEnabled = enabled
        return item
    }

    private func rebuildAdaptiveMenus(for context: MenuContext) {
        lastAppliedMenuContext = context
        let isZh = AppLocale.isZh

        // --- File Menu ---
        if let fm = fileMenu {
            fm.removeAllItems()
            switch context {
            case .main:
                fm.addItem(makeActionItem(isZh ? "新建对话" : "New Chat", action: #selector(triggerNewChatInActiveWindow)))
            case .markdownEditor:
                fm.addItem(makeActionItem(isZh ? "打开…" : "Open…", action: #selector(triggerMarkdownOpen)))
                fm.addItem(NSMenuItem.separator())
                fm.addItem(makeActionItem(isZh ? "保存  (⌘S)" : "Save  (⌘S)", action: #selector(triggerMarkdownSave)))
                fm.addItem(makeActionItem(isZh ? "另存为…  (⇧⌘S)" : "Save As…  (⇧⌘S)", action: #selector(triggerMarkdownSaveAs)))
            case .folderSearch:
                fm.addItem(makeActionItem(isZh ? "添加文件夹…" : "Add Folder…", action: #selector(triggerFolderSearchAdd)))
            case .spotlight:
                fm.addItem(makeActionItem(isZh ? "新建对话" : "New Chat", action: #selector(triggerNewChatInActiveWindow)))
                fm.addItem(makeActionItem(isZh ? "在主窗口打开" : "Open in Main Window", action: #selector(triggerSpotlightOpenInMain)))
            case .translator:
                fm.addItem(makeActionItem(isZh ? "清空输入" : "Clear Input", action: #selector(triggerTranslatorClear)))
            }
        }

        // --- View Menu ---
        if let vm = viewMenu {
            vm.removeAllItems()
            switch context {
            case .main:
                vm.addItem(makeActionItem(isZh ? "切换侧边栏" : "Toggle Sidebar", action: #selector(triggerMainToggleSidebar)))
                vm.addItem(makeActionItem(isZh ? "切换知识库面板" : "Toggle Knowledge Panel", action: #selector(triggerMainToggleRightPanel)))
                vm.addItem(makeActionItem(isZh ? "缩小为悬浮快问" : "Shrink to Spotlight", action: #selector(triggerMainShrinkToSpotlight)))
                vm.addItem(NSMenuItem.separator())
                vm.addItem(makeActionItem(isZh ? "放大字号  (⌘+)" : "Zoom In  (⌘+)", action: #selector(triggerZoomIn)))
                vm.addItem(makeActionItem(isZh ? "缩小字号  (⌘-)" : "Zoom Out  (⌘-)", action: #selector(triggerZoomOut)))
            case .markdownEditor:
                vm.addItem(makeActionItem(isZh ? "编辑模式" : "Edit Mode", action: #selector(triggerMarkdownModeEdit)))
                vm.addItem(makeActionItem(isZh ? "分栏模式" : "Split Mode", action: #selector(triggerMarkdownModeSplit)))
                vm.addItem(makeActionItem(isZh ? "浏览模式" : "Preview Mode", action: #selector(triggerMarkdownModePreview)))
                vm.addItem(NSMenuItem.separator())
                vm.addItem(makeActionItem(isZh ? "放大字号  (⌘+)" : "Zoom In  (⌘+)", action: #selector(triggerZoomIn)))
                vm.addItem(makeActionItem(isZh ? "缩小字号  (⌘-)" : "Zoom Out  (⌘-)", action: #selector(triggerZoomOut)))
            case .spotlight:
                vm.addItem(makeActionItem(isZh ? "放大字号  (⌘+)" : "Zoom In  (⌘+)", action: #selector(triggerZoomIn)))
                vm.addItem(makeActionItem(isZh ? "缩小字号  (⌘-)" : "Zoom Out  (⌘-)", action: #selector(triggerZoomOut)))
            case .folderSearch, .translator:
                let empty = NSMenuItem(
                    title: isZh ? "无可用视图操作" : "No View Actions",
                    action: nil,
                    keyEquivalent: ""
                )
                empty.isEnabled = false
                vm.addItem(empty)
            }
        }
    }

    // MARK: - 菜单动作

    @objc private func openSettingsGeneral() {
        mainWindowController?.openSettingsTab("general")
    }

    @objc private func openSettingsStorage() {
        mainWindowController?.openSettingsTab("storage")
    }

    @objc private func openMainWindow() {
        mainWindowController?.showAndFocus()
    }

    @objc private func toggleSpotlightWindow() {
        spotlightController?.toggle()
    }

    @objc private func toggleTranslatorWindow() {
        translationPanelController?.toggle()
    }

    @objc private func triggerOCRCapture() {
        OCRManager.shared.startCapture()
    }

    @objc private func toggleSubtitlesWindow() {
        subtitleOverlayController?.toggle()
    }

    @objc private func openFolderSearchWindow() {
        folderSearchController?.show()
    }

    @objc private func openMarkdownEditorWindow() {
        markdownEditorController?.showAndFocus()
    }

    @objc private func triggerNewChatInActiveWindow() {
        if currentMenuContext() == .spotlight {
            spotlightController?.createNewChat()
        } else {
            mainWindowController?.createNewChat()
        }
    }

    @objc private func triggerSpotlightOpenInMain() {
        spotlightController?.openInMainWindow()
    }

    @objc private func triggerMarkdownOpen() {
        markdownEditorController?.triggerOpen()
    }

    @objc private func triggerMarkdownSave() {
        markdownEditorController?.triggerSave(saveAs: false)
    }

    @objc private func triggerMarkdownSaveAs() {
        markdownEditorController?.triggerSave(saveAs: true)
    }

    @objc private func triggerMarkdownModeEdit() {
        markdownEditorController?.setMode("edit")
    }

    @objc private func triggerMarkdownModeSplit() {
        markdownEditorController?.setMode("split")
    }

    @objc private func triggerMarkdownModePreview() {
        markdownEditorController?.setMode("preview")
    }

    @objc private func triggerFolderSearchAdd() {
        folderSearchController?.triggerAddFolder()
    }

    @objc private func triggerTranslatorClear() {
        translationPanelController?.clearInput()
    }

    @objc private func triggerMainToggleSidebar() {
        mainWindowController?.toggleSidebar()
    }

    @objc private func triggerMainToggleRightPanel() {
        mainWindowController?.toggleRightPanel()
    }

    @objc private func triggerMainShrinkToSpotlight() {
        mainWindowController?.shrinkToSpotlight()
    }

    @objc private func triggerZoomIn() {
        switch currentMenuContext() {
        case .markdownEditor: markdownEditorController?.adjustFontSize(delta: 1)
        case .spotlight: spotlightController?.adjustFontSize(delta: 1)
        case .main: mainWindowController?.adjustFontSize(delta: 1)
        default: break
        }
    }

    @objc private func triggerZoomOut() {
        switch currentMenuContext() {
        case .markdownEditor: markdownEditorController?.adjustFontSize(delta: -1)
        case .spotlight: spotlightController?.adjustFontSize(delta: -1)
        case .main: mainWindowController?.adjustFontSize(delta: -1)
        default: break
        }
    }
}

