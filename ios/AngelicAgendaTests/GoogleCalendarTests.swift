import XCTest
@testable import AngelicAgenda

@MainActor
final class GoogleCalendarTests: XCTestCase {
    private let session = AppSession(token: "app-token", expiresAt: .distantFuture, user: AppUser(id: "user", email: "user@example.com"))
    private var draft: CalendarEventDraft {
        CalendarEventDraft(candidateId: "manual", reviewed: true, title: "ライブ", startAt: Date(timeIntervalSince1970: 1_800_000_000), endAt: Date(timeIntervalSince1970: 1_800_003_600), allDay: false, timeZone: "Asia/Tokyo", location: "東京", details: "番組名：音楽の時間 / 出演者：Novelbright")
    }

    func testEventNameAndDateUseSeparateDisplayValues() throws {
        let event = try candidate(title: "日程：イベント名", name: "星の旅", start: "2026-12-25T10:00:00Z", end: "2026-12-25T12:00:00Z")
        XCTAssertEqual(event.displayTitle, "星の旅")
        XCTAssertEqual(event.scheduleText, "日程：12月25日 19:00〜21:00")
        XCTAssertEqual(event.draft?.title, "星の旅")
        XCTAssertEqual(event.draft?.startAt, event.startAt)
    }

    func testGenreUsesTheServerLabelAndFallsBackForOlderResponses() throws {
        let event = try candidate(title: "星の旅", name: "星の旅", start: nil, end: nil)
        XCTAssertEqual(event.genreTitle, "イベント情報")
        var labeled = event
        labeled.details?.genreLabel = "ライブ・公演情報"
        XCTAssertEqual(labeled.genreTitle, "ライブ・公演情報")
        let legacy = try candidate(title: "星の旅", name: nil, start: nil, end: nil)
        XCTAssertEqual(legacy.genreTitle, "未分類")
    }

    func testLegacyTitlesDoNotPutAnEventNameAfterTheDateLabel() throws {
        let event = try candidate(title: "日程：星の旅", name: nil, start: "2026-12-25T10:00:00Z", end: "2026-12-25T12:00:00Z")
        XCTAssertEqual(event.displayTitle, "星の旅")
        XCTAssertEqual(event.draft?.title, "星の旅")
        XCTAssertEqual(event.scheduleText, "日程：12月25日 19:00〜21:00")
    }

    func testAllDayDatesUseInclusiveDisplayAndExclusiveCalendarEnd() throws {
        let event = try candidate(title: "星の旅", name: nil, start: "2026-12-24T15:00:00Z", end: "2026-12-25T15:00:00Z", allDay: true)
        XCTAssertEqual(event.scheduleText, "日程：12月25日（終日）")
        XCTAssertEqual(event.draft?.endAt, event.endAt)
        let withoutEnd = try candidate(title: "星の旅", name: nil, start: "2026-12-24T15:00:00Z", end: nil, allDay: true)
        XCTAssertEqual(withoutEnd.scheduleText, "日程：12月25日（終日）")
        XCTAssertNil(withoutEnd.draft)
        let range = try candidate(title: "星の旅", name: nil, start: "2026-12-24T15:00:00Z", end: "2026-12-27T15:00:00Z", allDay: true)
        XCTAssertEqual(range.scheduleText, "日程：12月25日〜12月27日（終日）")
    }

    func testUnknownDatesAndYearCrossingRangesRemainClear() throws {
        let unknown = try candidate(title: "星の旅", name: nil, start: nil, end: nil)
        XCTAssertEqual(unknown.scheduleText, "日程：未確定")
        let range = try candidate(title: "星の旅", name: nil, start: "2026-12-31T14:00:00Z", end: "2026-12-31T16:00:00Z")
        XCTAssertEqual(range.scheduleText, "日程：2026年12月31日 23:00〜2027年1月1日 1:00")
    }

    private func candidate(title: String, name: String?, start: String?, end: String?, allDay: Bool = false) throws -> CalendarEventCandidate {
        var object: [String: Any] = ["id": "manual", "kind": "date", "title": title, "sourceText": "", "allDay": allDay, "timeZone": "Asia/Tokyo", "location": "", "requiresReview": false, "notes": []]
        object["startAt"] = start.map { $0 as Any } ?? NSNull()
        object["endAt"] = end.map { $0 as Any } ?? NSNull()
        if let name {
            object["details"] = ["eventName": name, "eventType": "event", "performers": [], "performersSource": "unknown", "summary": "", "requiresReview": false] as [String: Any]
        }
        let decoder = JSONDecoder()
        decoder.dateDecodingStrategy = .iso8601
        return try decoder.decode(CalendarEventCandidate.self, from: JSONSerialization.data(withJSONObject: object))
    }

    func testFirstRegistrationAuthorizesThenRegistersAndLaterRegistrationReusesConnection() async {
        let client = CalendarClientSpy()
        client.statusValue = GoogleCalendarStatus(available: true, connected: false, events: [])
        let authentication = CalendarAuthenticationSpy()
        authentication.onAuthenticate = { client.statusValue = GoogleCalendarStatus(available: true, connected: true, events: []) }
        let subject = GoogleCalendarViewModel(client: client, webAuthentication: authentication)
        await subject.load(session: session)
        let first = await subject.register(tweetId: "123", draft: draft, session: session)
        let second = await subject.register(tweetId: "456", draft: draft, session: session)
        XCTAssertTrue(first)
        XCTAssertTrue(second)
        XCTAssertEqual(client.authorizationCount, 1)
        XCTAssertEqual(authentication.count, 1)
        XCTAssertEqual(client.registeredIds, ["123", "456"])
        XCTAssertEqual(subject.registrations.count, 2)
        XCTAssertFalse(subject.isWorking)
        XCTAssertNil(subject.busyKey)
    }

    func testCancellingGoogleAuthorizationDoesNotRegisterAnEventOrLoseAppLogin() async {
        let client = CalendarClientSpy()
        client.statusValue = GoogleCalendarStatus(available: true, connected: false, events: [])
        let authentication = CalendarAuthenticationSpy()
        authentication.failure = GoogleCalendarError.cancelled
        let subject = GoogleCalendarViewModel(client: client, webAuthentication: authentication)
        await subject.load(session: session)
        let saved = await subject.register(tweetId: "123", draft: draft, session: session)
        XCTAssertFalse(saved)
        XCTAssertTrue(client.registeredIds.isEmpty)
        XCTAssertFalse(subject.requiresAuthentication)
        XCTAssertNil(subject.errorMessage)
    }

    func testGoogleRevocationRequiresOnlyGoogleReconnectionAndCanRetry() async {
        let client = CalendarClientSpy()
        let subject = GoogleCalendarViewModel(client: client, webAuthentication: CalendarAuthenticationSpy())
        await subject.load(session: session)
        client.registrationError = GoogleCalendarError.server(status: 409, message: "再連携してください", code: "GOOGLE_RECONNECT_REQUIRED")
        let failed = await subject.register(tweetId: "123", draft: draft, session: session)
        XCTAssertFalse(failed)
        XCTAssertFalse(subject.connected)
        XCTAssertFalse(subject.requiresAuthentication)
        XCTAssertNotNil(subject.errorMessage)
        client.registrationError = nil
        let saved = await subject.register(tweetId: "123", draft: draft, session: session)
        XCTAssertTrue(saved)
        XCTAssertTrue(subject.connected)
        XCTAssertNil(subject.errorMessage)
    }

    func testAppSessionFailureRequiresAppAuthentication() async {
        let client = CalendarClientSpy()
        client.statusError = GoogleCalendarError.server(status: 401, message: nil, code: nil)
        let subject = GoogleCalendarViewModel(client: client, webAuthentication: CalendarAuthenticationSpy())
        await subject.load(session: session)
        XCTAssertTrue(subject.requiresAuthentication)
        XCTAssertNotNil(subject.statusErrorMessage)
        XCTAssertFalse(subject.isLoading)
    }

    func testFailedRegistrationPreservesDraftAndCanRetry() async {
        let client = CalendarClientSpy()
        let subject = GoogleCalendarViewModel(client: client, webAuthentication: CalendarAuthenticationSpy())
        await subject.load(session: session)
        client.registrationError = URLError(.timedOut)
        let failed = await subject.register(tweetId: "123", draft: draft, session: session)
        XCTAssertFalse(failed)
        XCTAssertTrue(subject.registrations.isEmpty)
        XCTAssertNotNil(subject.errorMessage)
        client.registrationError = nil
        let saved = await subject.register(tweetId: "123", draft: draft, session: session)
        XCTAssertTrue(saved)
    }

    func testDisconnectClearsRegistrationStateEvenWhenRemoteRevocationFailed() async {
        let client = CalendarClientSpy()
        client.revoked = false
        let subject = GoogleCalendarViewModel(client: client, webAuthentication: CalendarAuthenticationSpy())
        await subject.load(session: session)
        _ = await subject.register(tweetId: "123", draft: draft, session: session)
        await subject.disconnect(session: session)
        XCTAssertFalse(subject.connected)
        XCTAssertTrue(subject.registrations.isEmpty)
        XCTAssertNotNil(subject.errorMessage)
    }

    func testDraftValidationRejectsInvalidTimesTitlesAndZones() {
        var invalid = draft
        invalid.endAt = invalid.startAt
        XCTAssertFalse(invalid.isValid)
        invalid = draft; invalid.title = "   "
        XCTAssertFalse(invalid.isValid)
        invalid = draft; invalid.details = String(repeating: "あ", count: 2001)
        XCTAssertFalse(invalid.isValid)
        invalid = draft; invalid.timeZone = "Invalid/Zone"
        XCTAssertFalse(invalid.isValid)
        invalid = draft; invalid.endAt = invalid.startAt.addingTimeInterval(367 * 86_400)
        XCTAssertFalse(invalid.isValid)
    }

    func testCallbackMustMatchTheStartedFlowAndCannotUseDuplicateParameters() throws {
        let authorization = CalendarClientSpy.authorization
        XCTAssertTrue(authorization.canAuthenticate)
        try authorization.validateCallback(URL(string: "angelicagenda://google-calendar?flow=\(authorization.flowId)&result=success")!)
        for value in ["angelicagenda://google-calendar?flow=other&result=success", "https://google-calendar?flow=\(authorization.flowId)&result=success", "angelicagenda://google-calendar?flow=\(authorization.flowId)&flow=other&result=success", "angelicagenda://google-calendar?flow=\(authorization.flowId)&result=success&result=failed"] {
            XCTAssertThrowsError(try authorization.validateCallback(URL(string: value)!))
        }
        XCTAssertThrowsError(try authorization.validateCallback(URL(string: "angelicagenda://google-calendar?flow=\(authorization.flowId)&result=cancelled")!)) { XCTAssertEqual($0 as? GoogleCalendarError, .cancelled) }
    }

    func testClientSendsOnlyAppCredentialsAndEncodesTheReviewedDraft() async throws {
        let client = makeClient { request in
            XCTAssertEqual(request.url?.path, "/integrations/google-calendar/tweets/123/events")
            XCTAssertEqual(request.httpMethod, "POST")
            XCTAssertEqual(request.value(forHTTPHeaderField: "Authorization"), "Bearer app-token")
            var data = request.httpBody
            if data == nil, let stream = request.httpBodyStream {
                stream.open(); defer { stream.close() }
                var buffer = [UInt8](repeating: 0, count: 1024)
                var bytes = Data()
                while stream.hasBytesAvailable {
                    let count = stream.read(&buffer, maxLength: buffer.count)
                    if count <= 0 { break }
                    bytes.append(buffer, count: count)
                }
                data = bytes
            }
            let body = try XCTUnwrap(JSONSerialization.jsonObject(with: XCTUnwrap(data)) as? [String: Any])
            XCTAssertEqual(body["reviewed"] as? Bool, true)
            XCTAssertEqual(body["details"] as? String, "番組名：音楽の時間 / 出演者：Novelbright")
            XCTAssertEqual(body["timeZone"] as? String, "Asia/Tokyo")
            XCTAssertNotNil(body["startAt"] as? String)
            return (200, """
            {"tweetId":"123","candidateId":"manual","eventId":"aa123","htmlUrl":"https://www.google.com/calendar/event?eid=test","duplicate":false}
            """)
        }
        let result = try await client.register(tweetId: "123", draft: draft, baseURL: URL(string: "https://example.com")!, authToken: session.token)
        XCTAssertEqual(result.key, "123:manual")
    }

    func testClientDecodesFractionalAuthorizationExpiryAndRejectsUnsafeEventLinks() async throws {
        var client = makeClient { _ in (200, """
        {"flowId":"11111111-1111-4111-8111-111111111111","authorizationUrl":"https://accounts.google.com/o/oauth2/v2/auth?state=test","expiresAt":"2026-12-25T00:00:00.123Z"}
        """) }
        let authorization = try await client.authorize(baseURL: URL(string: "https://example.com")!, authToken: session.token)
        XCTAssertEqual(authorization.expiresAt.timeIntervalSince1970.truncatingRemainder(dividingBy: 1), 0.123, accuracy: 0.001)
        client = makeClient { _ in (200, """
        {"tweetId":"123","candidateId":"manual","eventId":"aa123","htmlUrl":"https://attacker.example/calendar"}
        """) }
        do {
            _ = try await client.register(tweetId: "123", draft: draft, baseURL: URL(string: "https://example.com")!, authToken: session.token)
            XCTFail("不正なリンクは拒否する必要があります")
        } catch { XCTAssertEqual(error as? GoogleCalendarError, .invalidResponse) }
    }

    func testClientPreservesGoogleReconnectErrorWithoutTreatingItAsAppLogout() async {
        let client = makeClient { _ in (409, """
        {"code":"GOOGLE_RECONNECT_REQUIRED","message":"Googleを再連携してください"}
        """) }
        do {
            _ = try await client.status(baseURL: URL(string: "https://example.com")!, authToken: session.token)
            XCTFail("エラーを返す必要があります")
        } catch {
            XCTAssertEqual(error as? GoogleCalendarError, .server(status: 409, message: "Googleを再連携してください", code: "GOOGLE_RECONNECT_REQUIRED"))
        }
    }

    private func makeClient(handler: @escaping (URLRequest) throws -> (Int, String)) -> GoogleCalendarClient {
        CalendarURLProtocol.handler = handler
        let configuration = URLSessionConfiguration.ephemeral
        configuration.protocolClasses = [CalendarURLProtocol.self]
        return GoogleCalendarClient(session: URLSession(configuration: configuration))
    }
    override func tearDown() { CalendarURLProtocol.handler = nil; super.tearDown() }
}

private final class CalendarClientSpy: GoogleCalendarClientProtocol, @unchecked Sendable {
    var statusValue = GoogleCalendarStatus(available: true, connected: true, events: [])
    var statusError: Error?
    var registrationError: Error?
    var authorizationCount = 0
    var registeredIds: [String] = []
    var revoked = true
    static var authorization: GoogleCalendarAuthorization { GoogleCalendarAuthorization(flowId: "11111111-1111-4111-8111-111111111111", authorizationUrl: URL(string: "https://accounts.google.com/o/oauth2/v2/auth?state=test")!, expiresAt: .distantFuture) }
    func status(baseURL: URL, authToken: String) async throws -> GoogleCalendarStatus { if let statusError { throw statusError }; return statusValue }
    func authorize(baseURL: URL, authToken: String) async throws -> GoogleCalendarAuthorization { authorizationCount += 1; return Self.authorization }
    func register(tweetId: String, draft: CalendarEventDraft, baseURL: URL, authToken: String) async throws -> GoogleCalendarRegistration {
        if let registrationError { throw registrationError }
        registeredIds.append(tweetId)
        return GoogleCalendarRegistration(tweetId: tweetId, candidateId: draft.candidateId, eventId: "aa123", htmlUrl: URL(string: "https://www.google.com/calendar/event?eid=test")!)
    }
    func disconnect(baseURL: URL, authToken: String) async throws -> Bool { revoked }
}

@MainActor
private final class CalendarAuthenticationSpy: GoogleCalendarWebAuthenticationProtocol {
    var count = 0
    var failure: Error?
    var onAuthenticate: (() -> Void)?
    func authenticate(_ authorization: GoogleCalendarAuthorization) async throws {
        count += 1
        if let failure { throw failure }
        onAuthenticate?()
    }
}

private final class CalendarURLProtocol: URLProtocol {
    static var handler: ((URLRequest) throws -> (Int, String))?
    override class func canInit(with request: URLRequest) -> Bool { true }
    override class func canonicalRequest(for request: URLRequest) -> URLRequest { request }
    override func startLoading() {
        do {
            let (status, body) = try XCTUnwrap(Self.handler)(request)
            let response = try XCTUnwrap(HTTPURLResponse(url: try XCTUnwrap(request.url), statusCode: status, httpVersion: nil, headerFields: ["Content-Type": "application/json"]))
            client?.urlProtocol(self, didReceive: response, cacheStoragePolicy: .notAllowed)
            client?.urlProtocol(self, didLoad: Data(body.utf8))
            client?.urlProtocolDidFinishLoading(self)
        } catch { client?.urlProtocol(self, didFailWithError: error) }
    }
    override func stopLoading() {}
}
