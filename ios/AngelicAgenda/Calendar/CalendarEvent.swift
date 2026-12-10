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
        return CalendarEventDraft(candidateId: id, title: title, startAt: startAt, endAt: endAt, allDay: allDay, timeZone: timeZone, location: location, details: details?.summary ?? "")
    }

    var scheduleText: String {
        guard let startAt else { return "日時の入力が必要です" }
        let zone = TimeZone(identifier: timeZone) ?? .gmt
        let style = Date.FormatStyle(date: .abbreviated, time: allDay ? .omitted : .shortened, locale: Locale(identifier: "ja_JP"), timeZone: zone)
        guard let endAt else { return startAt.formatted(style) + "〜（終了未定）" }
        if allDay {
            var calendar = Calendar(identifier: .gregorian)
            calendar.timeZone = zone
            let lastDay = calendar.date(byAdding: .day, value: -1, to: endAt) ?? startAt
            if calendar.isDate(startAt, inSameDayAs: lastDay) { return startAt.formatted(style) + "（終日）" }
            return startAt.formatted(style) + "〜" + lastDay.formatted(style) + "（終日）"
        }
        return startAt.formatted(style) + "〜" + endAt.formatted(style)
    }
}

struct CalendarEventDetails: Decodable, Equatable, Sendable {
    let eventName: String?
    let eventType: String
    let performers: [String]
    let performersSource: String
    let summary: String
    let requiresReview: Bool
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
