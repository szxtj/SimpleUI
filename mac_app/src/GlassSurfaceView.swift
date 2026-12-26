import Cocoa
import SwiftUI

/// 统一的跨版本高模糊毛玻璃表面（仅依赖稳定公开的 AppKit API，兼容 macOS 15 / 26 / 27+）。
///
/// 不依赖 macOS 26 专属的 `NSGlassEffectView`：
/// - 底层 `NSVisualEffectView`（`.underWindowBackground` + `.behindWindow` + `.active`）提供高强度、柔和的跨版本一致模糊；
/// - 强制 `.darkAqua` 外观，确保不同系统版本与深浅色模式下呈现一致的深中性玻璃色调；
/// - 中层半透明暗色 scrim 保住白字高对比，顶层极淡顶部高光 + `0.75px` 连续圆角细描边营造类液态玻璃的立体感；
/// - `layout()` 内禁用 CoreAnimation 隐式动画，缩放/拖曳时各层同帧落位，消除棱角与白块闪烁。
final class GlassSurfaceView: NSView {
    private let effectView: NSVisualEffectView
    private let scrimLayer = CALayer()
    private let sheenLayer = CAGradientLayer()
    private let borderLayer = CALayer()

    private let surfaceCornerRadius: CGFloat
    private let scrimAlpha: CGFloat

    init(
        frame: NSRect = .zero,
        cornerRadius: CGFloat = 16,
        material: NSVisualEffectView.Material = .underWindowBackground,
        scrimAlpha: CGFloat = 0.46,
        borderAlpha: CGFloat = 0.20,
        sheenAlpha: CGFloat = 0.14
    ) {
        self.surfaceCornerRadius = cornerRadius
        self.scrimAlpha = scrimAlpha
        self.effectView = NSVisualEffectView(frame: frame)
        super.init(frame: frame)

        wantsLayer = true
        appearance = NSAppearance(named: .darkAqua)
        layer?.backgroundColor = NSColor.clear.cgColor
        layer?.cornerRadius = cornerRadius
        layer?.cornerCurve = .continuous
        layer?.masksToBounds = true

        // 1. 高模糊背景材质（跨 macOS 版本统一走公开 NSVisualEffectView）
        effectView.material = material
        effectView.blendingMode = .behindWindow
        effectView.state = .active
        effectView.appearance = NSAppearance(named: .darkAqua)
        effectView.autoresizingMask = [.width, .height]
        addSubview(effectView)

        // 2. 深中性色 scrim：保证白字对比度，同时保留高模糊背景的柔和透色
        scrimLayer.backgroundColor = NSColor(
            srgbRed: 18 / 255,
            green: 18 / 255,
            blue: 22 / 255,
            alpha: scrimAlpha
        ).cgColor
        scrimLayer.cornerRadius = cornerRadius
        scrimLayer.cornerCurve = .continuous
        scrimLayer.masksToBounds = true
        layer?.addSublayer(scrimLayer)

        // 3. 类液态玻璃的顶部柔和镜面高光（AppKit 坐标系 y=1 为顶边）
        sheenLayer.colors = [
            NSColor(white: 1.0, alpha: sheenAlpha).cgColor,
            NSColor(white: 1.0, alpha: sheenAlpha * 0.22).cgColor,
            NSColor(white: 1.0, alpha: 0.0).cgColor,
        ]
        sheenLayer.locations = [0.0, 0.28, 0.62]
        sheenLayer.startPoint = CGPoint(x: 0.5, y: 1.0)
        sheenLayer.endPoint = CGPoint(x: 0.5, y: 0.30)
        sheenLayer.cornerRadius = cornerRadius
        sheenLayer.cornerCurve = .continuous
        sheenLayer.masksToBounds = true
        layer?.addSublayer(sheenLayer)

        // 4. 顶层连续圆角极细描边
        borderLayer.backgroundColor = NSColor.clear.cgColor
        borderLayer.cornerRadius = cornerRadius
        borderLayer.cornerCurve = .continuous
        borderLayer.borderWidth = 0.75
        borderLayer.borderColor = NSColor(white: 1.0, alpha: borderAlpha).cgColor
        layer?.addSublayer(borderLayer)
    }

    required init?(coder: NSCoder) {
        fatalError("init(coder:) has not been implemented")
    }

    override func layout() {
        super.layout()
        CATransaction.begin()
        CATransaction.setDisableActions(true)
        effectView.frame = bounds
        scrimLayer.frame = bounds
        sheenLayer.frame = bounds
        borderLayer.frame = bounds
        CATransaction.commit()
    }

    /// 供父视图在窗口瞬时缩放事务中同步更新尺寸（避免延迟一帧）。
    func syncFrame(_ frame: NSRect) {
        CATransaction.begin()
        CATransaction.setDisableActions(true)
        self.frame = frame
        effectView.frame = bounds
        scrimLayer.frame = bounds
        sheenLayer.frame = bounds
        borderLayer.frame = bounds
        CATransaction.commit()
    }
}

/// SwiftUI 包装器，让快速翻译浮窗等原生 SwiftUI 面板直接复用同一套高模糊玻璃表面。
struct GlassSurfaceRepresentable: NSViewRepresentable {
    var cornerRadius: CGFloat = 18
    var material: NSVisualEffectView.Material = .underWindowBackground
    var scrimAlpha: CGFloat = 0.52
    var borderAlpha: CGFloat = 0.18
    var sheenAlpha: CGFloat = 0.13

    func makeNSView(context: Context) -> GlassSurfaceView {
        GlassSurfaceView(
            cornerRadius: cornerRadius,
            material: material,
            scrimAlpha: scrimAlpha,
            borderAlpha: borderAlpha,
            sheenAlpha: sheenAlpha
        )
    }

    func updateNSView(_ nsView: GlassSurfaceView, context: Context) {}
}
