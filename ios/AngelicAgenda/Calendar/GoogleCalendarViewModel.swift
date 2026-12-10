import Combine
import Foundation

@MainActor
final class GoogleCalendarViewModel: ObservableObject {
    @Published private(set) var available = false
    @Published private(set) var connected = false
    @Published private(set) var isLoading = false
    @Published private(set) var isWorking = false
    @Published private(set) var busyKey: String?
    @Published private(set) var registrations: [String: GoogleCalendarRegistration] = [:]
    @Published private(set) var errorMessage: String?
    @Published private(set) var statusErrorMessage: String?
    @Published private(set) var requiresAuthentication = false

    private let client: GoogleCalendarClientProtocol
    private let webAuthentication: GoogleCalendarWebAuthenticationProtocol

    convenience init() {
        self.init(client: GoogleCalendarClient(), webAuthentication: GoogleCalendarWebAuthentication())
    }

    init(client: GoogleCalendarClientProtocol, webAuthentication: GoogleCalendarWebAuthenticationProtocol) {
        self.client = client
        self.webAuthentication = webAuthentication
    }

    func load(session: AppSession) async {
        guard !isWorking, !isLoading else { return }
        isLoading = true
        statusErrorMessage = nil
        requiresAuthentication = false
        defer { isLoading = false }
        do { apply(try await client.status(baseURL: AngelicServerConfiguration.baseURL, authToken: session.token)) }
        catch {
            statusErrorMessage = "Googleカレンダーの連携状態を取得できませんでした。"
            if case GoogleCalendarError.server(status: 401, message: _, code: _) = error { requiresAuthentication = true }
        }
    }

    func connect(session: AppSession) async {
        guard !isWorking, !isLoading else { return }
        isWorking = true
        errorMessage = nil
        defer { isWorking = false }
        do { try await authorize(session: session) }
        catch { handle(error) }
    }

    func register(tweetId: String, draft: CalendarEventDraft, session: AppSession) async -> Bool {
        guard !isWorking, !isLoading, available, draft.isValid else { return false }
        isWorking = true
        busyKey = "\(tweetId):\(draft.candidateId)"
        errorMessage = nil
        defer { isWorking = false; busyKey = nil }
        do {
            if !connected { try await authorize(session: session) }
            let registration = try await client.register(tweetId: tweetId, draft: draft, baseURL: AngelicServerConfiguration.baseURL, authToken: session.token)
            guard GoogleCalendarClient.isCalendarURL(registration.htmlUrl), registration.tweetId == tweetId, registration.candidateId == draft.candidateId else { throw GoogleCalendarError.invalidResponse }
            registrations[registration.key] = registration
            return true
        } catch { handle(error); return false }
    }

    func disconnect(session: AppSession) async {
        guard !isWorking else { return }
        isWorking = true
        errorMessage = nil
        defer { isWorking = false }
        do {
            let revoked = try await client.disconnect(baseURL: AngelicServerConfiguration.baseURL, authToken: session.token)
            connected = false
            registrations = [:]
            if !revoked { errorMessage = "アプリとの連携を解除しました。Google側のアクセス権の削除は、Googleアカウントの接続設定で確認してください。" }
        } catch { handle(error) }
    }

    func clearError() { errorMessage = nil }

    private func authorize(session: AppSession) async throws {
        guard available else { throw GoogleCalendarError.unavailable }
        let authorization = try await client.authorize(baseURL: AngelicServerConfiguration.baseURL, authToken: session.token)
        try await webAuthentication.authenticate(authorization)
        apply(try await client.status(baseURL: AngelicServerConfiguration.baseURL, authToken: session.token))
        guard connected else { throw GoogleCalendarError.authorizationFailed }
    }

    private func apply(_ status: GoogleCalendarStatus) {
        available = status.available
        connected = status.connected
        registrations = Dictionary(status.events.filter { GoogleCalendarClient.isCalendarURL($0.htmlUrl) }.map { ($0.key, $0) }, uniquingKeysWith: { _, last in last })
    }

    private func handle(_ error: Error) {
        if error is CancellationError || error as? GoogleCalendarError == .cancelled { return }
        if case GoogleCalendarError.server(status: 401, message: _, code: _) = error { requiresAuthentication = true }
        if case GoogleCalendarError.server(status: _, message: _, code: "GOOGLE_RECONNECT_REQUIRED") = error { connected = false; registrations = [:] }
        errorMessage = (error as? LocalizedError)?.errorDescription ?? "Googleカレンダーとの連携に失敗しました。"
    }
}
