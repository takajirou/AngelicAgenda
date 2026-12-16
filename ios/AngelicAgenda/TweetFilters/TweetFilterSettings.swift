import Foundation

struct TweetFilterSettings: Codable, Equatable, Sendable {
    var filteringEnabled: Bool
    var categories: [TweetFilterCategory]
    var requireDate = true
}

extension TweetFilterSettings {
    init(from decoder: Decoder) throws {
        let container = try decoder.container(keyedBy: CodingKeys.self)
        filteringEnabled = try container.decode(Bool.self, forKey: .filteringEnabled)
        categories = try container.decode([TweetFilterCategory].self, forKey: .categories)
        // 旧サーバーは日付必須だったため、フィールドがない場合はその条件を引き継ぐ。
        requireDate = try container.decodeIfPresent(Bool.self, forKey: .requireDate) ?? true
    }
}

struct TweetFilterAccountSettings: Codable, Equatable, Identifiable, Sendable {
    let authorHandle: String
    let authorDisplayName: String
    let profileImageUrl: URL?
    var filteringEnabled: Bool
    var categories: [TweetFilterCategory]
    var isOverridden: Bool
    var isRecommended = false
    var requireDate = true

    var id: String { authorHandle }

    var summary: String {
        guard filteringEnabled else { return "すべてのポスト" }
        let names = categories.prefix(2).map(\.title).joined(separator: "・")
        let remaining = categories.count - 2
        return names + (remaining > 0 ? " ほか\(remaining)種類" : "")
            + (requireDate ? "・日付ありのみ" : "")
    }

    func selecting(_ category: TweetFilterCategory, selected: Bool) -> TweetFilterSettings {
        guard filteringEnabled || selected else {
            return TweetFilterSettings(filteringEnabled: false, categories: categories, requireDate: requireDate)
        }
        var selection = filteringEnabled ? Set(categories) : []
        if selected {
            selection.insert(category)
        } else if selection.count > 1 {
            selection.remove(category)
        }
        return TweetFilterSettings(
            filteringEnabled: true,
            categories: TweetFilterCategory.allCases.filter(selection.contains),
            requireDate: requireDate
        )
    }
}

extension TweetFilterAccountSettings {
    init(from decoder: Decoder) throws {
        let container = try decoder.container(keyedBy: CodingKeys.self)
        authorHandle = try container.decode(String.self, forKey: .authorHandle)
        authorDisplayName = try container.decode(String.self, forKey: .authorDisplayName)
        profileImageUrl = try container.decodeIfPresent(URL.self, forKey: .profileImageUrl)
        filteringEnabled = try container.decode(Bool.self, forKey: .filteringEnabled)
        categories = try container.decode([TweetFilterCategory].self, forKey: .categories)
        isRecommended = try container.decodeIfPresent(Bool.self, forKey: .isRecommended) ?? false
        isOverridden = try container.decode(Bool.self, forKey: .isOverridden)
        requireDate = try container.decodeIfPresent(Bool.self, forKey: .requireDate) ?? true
    }
}
