import Foundation

enum TweetFilterCategory: String, Codable, CaseIterable, Identifiable, Sendable {
    case liveTicket = "live_ticket"
    case goods

    var id: String { rawValue }

    var title: String {
        switch self {
        case .liveTicket: "ライブチケット"
        case .goods: "グッズ告知"
        }
    }

    var explanation: String {
        switch self {
        case .liveTicket: "本文に日付がある先行抽選、一般発売、申込受付など"
        case .goods: "本文に日付がある予約販売、受注生産、物販、再販など"
        }
    }
}

struct TweetFilterSettings: Codable, Equatable, Sendable {
    var filteringEnabled: Bool
    var categories: [TweetFilterCategory]
}

enum TweetFilterPreset: String, CaseIterable, Identifiable {
    case allPosts, liveTicket, goods, allAnnouncements

    var id: String { rawValue }

    var title: String {
        switch self {
        case .allPosts: "すべてのポスト"
        case .liveTicket: TweetFilterCategory.liveTicket.title
        case .goods: TweetFilterCategory.goods.title
        case .allAnnouncements: "チケットとグッズ"
        }
    }

    var settings: TweetFilterSettings {
        let categories: [TweetFilterCategory]
        switch self {
        case .allPosts, .allAnnouncements: categories = TweetFilterCategory.allCases
        case .liveTicket: categories = [.liveTicket]
        case .goods: categories = [.goods]
        }
        return TweetFilterSettings(filteringEnabled: self != .allPosts, categories: categories)
    }

    func matches(_ account: TweetFilterAccountSettings) -> Bool {
        account.filteringEnabled == settings.filteringEnabled
            && (!account.filteringEnabled || Set(account.categories) == Set(settings.categories))
    }
}

struct TweetFilterAccountSettings: Codable, Equatable, Identifiable, Sendable {
    let authorHandle: String
    let authorDisplayName: String
    let profileImageUrl: URL?
    var filteringEnabled: Bool
    var categories: [TweetFilterCategory]
    var isOverridden: Bool

    var id: String { authorHandle }
}
