import Foundation

struct TweetContent: Decodable, Equatable, Identifiable, Sendable {
    let tweetId: String
    let text: String
    let authorDisplayName: String
    let authorHandle: String?
    let profileImageUrl: URL?
    let originalUrl: URL
    let notificationType: String?
    let sourceTag: String?
    let notifiedAt: Date?
    let receivedAt: Date
    let announcementDates: [AnnouncementDate]?
    var calendarCandidates: [CalendarEventCandidate]? = nil

    var id: String { tweetId }
}

struct AnnouncementDate: Decodable, Equatable, Identifiable, Sendable {
    let text: String
    let kind: Kind

    var id: String { "\(kind.rawValue):\(text)" }

    enum Kind: String, Decodable, Sendable {
        case deadline, start, period, date

        var title: String {
            switch self {
            case .deadline: "締切"
            case .start: "開始"
            case .period: "期間"
            case .date: "日程"
            }
        }
    }
}
