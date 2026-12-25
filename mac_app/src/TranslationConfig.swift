import Foundation

public enum TranslationServiceMode: String, Codable, CaseIterable, Identifiable, Sendable {
    case local = "local"
    case cloud = "cloud"

    public var id: String { rawValue }

    public var title: String {
        switch self {
        case .local:
            return AppLocale.isZh ? "本地" : "Local"
        case .cloud:
            return AppLocale.isZh ? "云端" : "Cloud"
        }
    }

    public var iconName: String {
        switch self {
        case .local:
            return "desktopcomputer"
        case .cloud:
            return "cloud"
        }
    }
}

public struct TranslationProfileRecord: Identifiable, Codable, Equatable, Hashable, Sendable {
    public var id: UUID
    public var name: String
    public var mode: TranslationServiceMode
    public var apiEndpoint: String
    public var apiKey: String
    public var selectedModel: String
    public var temperature: Double

    public init(
        id: UUID = UUID(),
        name: String,
        mode: TranslationServiceMode,
        apiEndpoint: String,
        apiKey: String = "",
        selectedModel: String,
        temperature: Double = 0.2
    ) {
        self.id = id
        self.name = name
        self.mode = mode
        self.apiEndpoint = apiEndpoint
        self.apiKey = apiKey
        self.selectedModel = selectedModel
        self.temperature = temperature
    }

    public func validate(isZh: Bool? = nil) -> String? {
        let isZh = isZh ?? AppLocale.isZh
        let trimmedName = name.trimmingCharacters(in: .whitespacesAndNewlines)
        if trimmedName.isEmpty {
            return isZh ? "配置名称不能为空。" : "Configuration name cannot be empty."
        }

        let trimmedEndpoint = apiEndpoint.trimmingCharacters(in: .whitespacesAndNewlines)
        if trimmedEndpoint.isEmpty {
            return isZh ? "API Base URL 不能为空。" : "API Base URL cannot be empty."
        }

        guard let url = URL(string: trimmedEndpoint),
            let scheme = url.scheme?.lowercased(),
            scheme == "http" || scheme == "https"
        else {
            return isZh
                ? "API Base URL 格式无效（必须以 http:// 或 https:// 开头）。"
                : "Invalid API Base URL (must start with http:// or https://)."
        }

        let trimmedModel = selectedModel.trimmingCharacters(in: .whitespacesAndNewlines)
        if trimmedModel.isEmpty {
            return isZh ? "模型名称不能为空。" : "Model name cannot be empty."
        }

        return nil
    }

    public static var defaultLocalRecords: [TranslationProfileRecord] {
        [
            TranslationProfileRecord(
                name: AppLocale.isZh ? "SimpleUI（内置模型）" : "SimpleUI (Built-in)",
                mode: .local,
                apiEndpoint: "http://127.0.0.1:1235/v1",
                apiKey: "",
                selectedModel: "local-model",
                temperature: 0.2
            ),
            TranslationProfileRecord(
                name: "LM Studio",
                mode: .local,
                apiEndpoint: "http://localhost:1234/v1",
                apiKey: "",
                selectedModel: "local-model",
                temperature: 0.2
            ),
            TranslationProfileRecord(
                name: "Ollama",
                mode: .local,
                apiEndpoint: "http://localhost:11434/v1",
                apiKey: "",
                selectedModel: "qwen2.5:7b",
                temperature: 0.2
            ),
        ]
    }

    public static let defaultCloudRecords: [TranslationProfileRecord] = [
        TranslationProfileRecord(
            name: "DeepSeek",
            mode: .cloud,
            apiEndpoint: "https://api.deepseek.com/v1",
            apiKey: "",
            selectedModel: "deepseek-chat",
            temperature: 0.2
        ),
        TranslationProfileRecord(
            name: "OpenAI",
            mode: .cloud,
            apiEndpoint: "https://api.openai.com/v1",
            apiKey: "",
            selectedModel: "gpt-4o-mini",
            temperature: 0.2
        ),
    ]
}

public enum TranslationMode: String, CaseIterable, Identifiable, Sendable {
    case quick = "quick"
    case detail = "detail"

    public var id: String { rawValue }

    public init(rawValue: String) {
        switch rawValue {
        case "detail":
            self = .detail
        default:
            self = .quick
        }
    }

    public func localizedTitle(isZh: Bool) -> String {
        switch self {
        case .quick:
            return isZh ? "快速" : "Quick"
        case .detail:
            return isZh ? "详解" : "Detail"
        }
    }

    public var title: String {
        localizedTitle(isZh: AppLocale.isZh)
    }
}
