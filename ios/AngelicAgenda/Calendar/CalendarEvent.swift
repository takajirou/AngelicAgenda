import Foundation

struct CalendarEventCandidate: Decodable, Equatable, Identifiable, Sendable {
    let id: String
    let kind: String
    let title: String
    let sourceText: String
    let startAt: Date?
    let endAt: Date?
    let allDay: Bool
    let timeZone: String
    let location: String
    let requiresReview: Bool
    let notes: [String]
    var details: CalendarEventDetails? = nil

    var draft: CalendarEventDraft? {
        guard let startAt, let endAt else { return nil }
        return CalendarEventDraft(candidateId: id, title: displayTitle, startAt: startAt, endAt: endAt, allDay: allDay, timeZone: timeZone, location: location, details: details?.summary ?? "")
    }

    var displayTitle: String {
        if let name = details?.eventName?.trimmingCharacters(in: .whitespacesAndNewlines), !name.isEmpty { return name }
        let name = title.replacingOccurrences(of: "^(?:日程|締切|開始|期間)\\s*[:：]\\s*", with: "", options: .regularExpression)
            .trimmingCharacters(in: .whitespacesAndNewlines)
        return name.isEmpty ? "イベント名未確定" : name
    }

    var genreTitle: String {
        if let label = details?.genreLabel?.trimmingCharacters(in: .whitespacesAndNewlines), !label.isEmpty { return label }
        guard let eventType = details?.eventType else { return "未分類" }
        if eventType == "release" { return "発売・配信" }
        return TweetFilterCategory(rawValue: eventType)?.title ?? "未分類"
    }

    var scheduleText: String {
        guard let startAt else { return "日程：未確定" }
        let zone = TimeZone(identifier: timeZone) ?? .gmt
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = zone
        let formatter = DateFormatter()
        formatter.locale = Locale(identifier: "ja_JP")
        formatter.calendar = calendar
        formatter.timeZone = zone
        let lastDay = allDay ? endAt.flatMap { calendar.date(byAdding: .day, value: -1, to: $0) } : endAt
        let crossesYear = lastDay.map { calendar.component(.year, from: startAt) != calendar.component(.year, from: $0) } ?? false
        formatter.dateFormat = crossesYear ? "yyyy年M月d日" : "M月d日"
        let startDate = formatter.string(from: startAt)
        let endDate = lastDay.map { formatter.string(from: $0) }
        if allDay {
            if let lastDay, let endDate, !calendar.isDate(startAt, inSameDayAs: lastDay) {
                return "日程：\(startDate)〜\(endDate)（終日）"
            }
            return "日程：\(startDate)（終日）"
        }
        formatter.dateFormat = "H:mm"
        let startTime = formatter.string(from: startAt)
        guard let endAt else { return "日程：\(startDate) \(startTime)〜（終了未定）" }
        let endTime = formatter.string(from: endAt)
        let finalEnd = calendar.isDate(startAt, inSameDayAs: endAt) ? endTime : "\(endDate ?? startDate) \(endTime)"
        return "日程：\(startDate) \(startTime)〜\(finalEnd)"
    }
}

struct CalendarEventDetails: Decodable, Equatable, Sendable {
    let eventName: String?
    let eventType: String
    let performers: [String]
    let performersSource: String
    let summary: String
    let requiresReview: Bool
    var genreLabel: String? = nil
}

struct CalendarEventDraft: Codable, Equatable, Sendable {
    let candidateId: String
    var reviewed = false
    var title: String
    var startAt: Date
    var endAt: Date
    var allDay: Bool
    var timeZone: String
    var location: String
    var details = ""

    var isValid: Bool {
        !title.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
            && title.count <= 200 && location.count <= 500 && details.count <= 2000
            && endAt > startAt && endAt.timeIntervalSince(startAt) <= 366 * 86_400
            && TimeZone(identifier: timeZone) != nil
    }
}

struct GoogleCalendarRegistration: Decodable, Equatable, Sendable {
    let tweetId: String
    let candidateId: String
    let eventId: String
    let htmlUrl: URL
    var key: String { "\(tweetId):\(candidateId)" }
}

struct GoogleCalendarStatus: Decodable, Equatable, Sendable {
    let available: Bool
    let connected: Bool
    let events: [GoogleCalendarRegistration]
}

struct GoogleCalendarAuthorization: Decodable, Sendable {
    let flowId: String
    let authorizationUrl: URL
    let expiresAt: Date

    var canAuthenticate: Bool {
        expiresAt > Date() && UUID(uuidString: flowId) != nil
            && authorizationUrl.scheme == "https" && authorizationUrl.host == "accounts.google.com"
            && authorizationUrl.path == "/o/oauth2/v2/auth"
            && authorizationUrl.user == nil && authorizationUrl.password == nil
            && (authorizationUrl.port == nil || authorizationUrl.port == 443)
    }

    func validateCallback(_ callback: URL) throws {
        guard let components = URLComponents(url: callback, resolvingAgainstBaseURL: false),
              components.scheme == "angelicagenda", components.host == "google-calendar",
              components.user == nil, components.password == nil, components.port == nil,
              components.path.isEmpty, components.fragment == nil,
              let query = components.queryItems,
              query.filter({ $0.name == "flow" }).count == 1,
              query.first(where: { $0.name == "flow" })?.value == flowId,
              query.filter({ $0.name == "result" }).count == 1 else { throw GoogleCalendarError.authorizationFailed }
        switch query.first(where: { $0.name == "result" })?.value {
        case "success": return
        case "cancelled": throw GoogleCalendarError.cancelled
        default: throw GoogleCalendarError.authorizationFailed
        }
    }
}
