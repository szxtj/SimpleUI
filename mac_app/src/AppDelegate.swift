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

        // Register Global HotKeys (Option + Space for Spotlight, Control + Space for Translator, Command + Shift + 2 for OCR)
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
        subtitleOverlayController.onVisibilityChanged = { [weak self] visible in
            self?.statusBarController?.updateSubtitleActiveState(visible)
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

    func setupMainMenu() {
        let isZh = AppLocale.isZh
        let mainMenu = NSMenu()

        // 1. Application Menu
        let appMenuItem = NSMenuItem()
        let appMenu = NSMenu()
        appMenu.addItem(withTitle: isZh ? "关于 SimpleUI" : "About SimpleUI", action: #selector(NSApplication.orderFrontStandardAboutPanel(_:)), keyEquivalent: "")
        appMenu.addItem(NSMenuItem.separator())
        appMenu.addItem(withTitle: isZh ? "隐藏 SimpleUI" : "Hide SimpleUI", action: #selector(NSApplication.hide(_:)), keyEquivalent: "h")
        let hideOthers = NSMenuItem(title: isZh ? "隐藏其他" : "Hide Others", action: #selector(NSApplication.hideOtherApplications(_:)), keyEquivalent: "h")
        hideOthers.keyEquivalentModifierMask = [.command, .option]
        appMenu.addItem(hideOthers)
        appMenu.addItem(withTitle: isZh ? "显示全部" : "Show All", action: #selector(NSApplication.unhideAllApplications(_:)), keyEquivalent: "")
        appMenu.addItem(NSMenuItem.separator())
        appMenu.addItem(withTitle: isZh ? "退出 SimpleUI" : "Quit SimpleUI", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
        appMenuItem.submenu = appMenu
        mainMenu.addItem(appMenuItem)

        // 2. Edit Menu (Crucial for Cmd+C, Cmd+V, Cmd+A, Cmd+Z in WKWebView!)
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

        // 3. View Menu（实时双语字幕仅在状态栏菜单中开启，不在此处重复放置）
        let viewMenuItem = NSMenuItem()
        let viewMenu = NSMenu(title: isZh ? "视图" : "View")
        let reloadItem = NSMenuItem(title: isZh ? "重新载入" : "Reload", action: #selector(reloadActiveWindow), keyEquivalent: "r")
        viewMenu.addItem(reloadItem)
        let toggleSpotlightItem = NSMenuItem(title: isZh ? "快捷悬浮窗" : "Mini Window", action: #selector(toggleSpotlightWindow), keyEquivalent: " ")
        toggleSpotlightItem.keyEquivalentModifierMask = [.option]
        viewMenu.addItem(toggleSpotlightItem)
        let toggleTranslatorItem = NSMenuItem(title: isZh ? "快捷翻译" : "Quick Translate", action: #selector(toggleTranslatorWindow), keyEquivalent: " ")
        toggleTranslatorItem.keyEquivalentModifierMask = [.control]
        viewMenu.addItem(toggleTranslatorItem)
        let ocrCaptureItem = NSMenuItem(title: isZh ? "截屏识别为 Markdown" : "Capture & OCR to Markdown", action: #selector(triggerOCRCapture), keyEquivalent: "2")
        ocrCaptureItem.keyEquivalentModifierMask = [.command, .shift]
        viewMenu.addItem(ocrCaptureItem)
        viewMenuItem.submenu = viewMenu
        mainMenu.addItem(viewMenuItem)

        // 4. Window Menu
        let windowMenuItem = NSMenuItem()
        let windowMenu = NSMenu(title: isZh ? "窗口" : "Window")
        windowMenu.addItem(withTitle: isZh ? "最小化" : "Minimize", action: #selector(NSWindow.performMiniaturize(_:)), keyEquivalent: "m")
        windowMenu.addItem(withTitle: isZh ? "关闭窗口" : "Close Window", action: #selector(NSWindow.performClose(_:)), keyEquivalent: "w")
        windowMenuItem.submenu = windowMenu
        mainMenu.addItem(windowMenuItem)

        NSApp.mainMenu = mainMenu
        NSApp.windowsMenu = windowMenu
    }

    @objc private func reloadActiveWindow() {
        if let key = NSApp.keyWindow {
            if key === markdownEditorController?.window {
                markdownEditorController?.reload()
                return
            }
            if key === folderSearchController?.window {
                folderSearchController?.reload()
                return
            }
        }
        mainWindowController?.reload()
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
}

