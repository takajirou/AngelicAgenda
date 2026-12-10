import Foundation

@MainActor
protocol GoogleCalendarWebAuthenticationProtocol {
    func authenticate(_ authorization: GoogleCalendarAuthorization) async throws
}

protocol GoogleCalendarClientProtocol: Sendable {
    func status(baseURL: URL, authToken: String) async throws -> GoogleCalendarStatus
    func authorize(baseURL: URL, authToken: String) async throws -> GoogleCalendarAuthorization
    func register(tweetId: String, draft: CalendarEventDraft, baseURL: URL, authToken: String) async throws -> GoogleCalendarRegistration
    func disconnect(baseURL: URL, authToken: String) async throws -> Bool
}

enum GoogleCalendarError: LocalizedError, Equatable {
    case invalidResponse, authorizationFailed, cancelled, unavailable
    case server(status: Int, message: String?, code: String?)

    var errorDescription: String? {
        switch self {
        case .invalidResponse: "カレンダー連携の応答を読み取れませんでした。"
        case .authorizationFailed: "Googleとの連携を完了できませんでした。もう一度お試しください。"
        case .cancelled: "Googleとの連携をキャンセルしました。"
        case .unavailable: "Googleカレンダー連携は現在利用できません。"
        case .server(let status, let message, _):
            if status == 401 { "ログインし直してください。" }
            else if status < 500, let message { message }
            else { "Googleカレンダーとの通信に失敗しました。時間をおいて再試行してください。" }
        }
    }
}

struct GoogleCalendarClient: GoogleCalendarClientProtocol {
    private let session: URLSession
    init(session: URLSession = .init(configuration: .ephemeral)) { self.session = session }

    func status(baseURL: URL, authToken: String) async throws -> GoogleCalendarStatus {
        try await execute(path: "status", method: "GET", body: nil, baseURL: baseURL, authToken: authToken)
    }
    func authorize(baseURL: URL, authToken: String) async throws -> GoogleCalendarAuthorization {
        try await execute(path: "authorize", method: "POST", body: nil, baseURL: baseURL, authToken: authToken)
    }
    func register(tweetId: String, draft: CalendarEventDraft, baseURL: URL, authToken: String) async throws -> GoogleCalendarRegistration {
        guard !tweetId.isEmpty, tweetId.allSatisfy(\.isNumber), tweetId.count <= 32, draft.isValid else { throw GoogleCalendarError.invalidResponse }
        let encoder = JSONEncoder()
        encoder.dateEncodingStrategy = .iso8601
        let registration: GoogleCalendarRegistration = try await execute(path: "tweets/\(tweetId)/events", method: "POST", body: encoder.encode(draft), baseURL: baseURL, authToken: authToken)
        guard Self.isCalendarURL(registration.htmlUrl) else { throw GoogleCalendarError.invalidResponse }
        return registration
    }
    func disconnect(baseURL: URL, authToken: String) async throws -> Bool {
        let result: DisconnectResponse = try await execute(path: "connection", method: "DELETE", body: nil, baseURL: baseURL, authToken: authToken)
        return result.revoked
    }

    private func execute<Value: Decodable>(path: String, method: String, body: Data?, baseURL: URL, authToken: String) async throws -> Value {
        guard !authToken.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty else { throw GoogleCalendarError.server(status: 401, message: nil, code: nil) }
        let endpoint = path.split(separator: "/").reduce(baseURL.appendingPathComponent("integrations/google-calendar")) { $0.appendingPathComponent(String($1)) }
        var request = URLRequest(url: endpoint)
        request.httpMethod = method
        request.httpBody = body
        request.timeoutInterval = 45
        request.cachePolicy = .reloadIgnoringLocalAndRemoteCacheData
        request.setValue("Bearer \(authToken)", forHTTPHeaderField: "Authorization")
        request.setValue("application/json", forHTTPHeaderField: "Accept")
        if body != nil { request.setValue("application/json", forHTTPHeaderField: "Content-Type") }
        let (data, response) = try await session.data(for: request)
        guard let http = response as? HTTPURLResponse else { throw GoogleCalendarError.invalidResponse }
        guard (200..<300).contains(http.statusCode) else {
            let failure = try? JSONDecoder().decode(ErrorResponse.self, from: data)
            throw GoogleCalendarError.server(status: http.statusCode, message: failure?.message, code: failure?.code)
        }
        let decoder = JSONDecoder()
        decoder.dateDecodingStrategy = .custom { decoder in
            let container = try decoder.singleValueContainer()
            let value = try container.decode(String.self)
            let fractional = ISO8601DateFormatter()
            fractional.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
            if let date = fractional.date(from: value) { return date }
            let standard = ISO8601DateFormatter()
            standard.formatOptions = [.withInternetDateTime]
            if let date = standard.date(from: value) { return date }
            throw DecodingError.dataCorruptedError(in: container, debugDescription: "日時の形式が不正です。")
        }
        do { return try decoder.decode(Value.self, from: data) }
        catch { throw GoogleCalendarError.invalidResponse }
    }

    static func isCalendarURL(_ url: URL) -> Bool {
        url.scheme == "https" && url.user == nil && url.password == nil
            && ["calendar.google.com", "www.google.com"].contains(url.host ?? "")
            && url.path.hasPrefix("/calendar") && (url.port == nil || url.port == 443)
    }

    private struct DisconnectResponse: Decodable { let revoked: Bool }
    private struct ErrorResponse: Decodable { let message: String?; let code: String? }
}
