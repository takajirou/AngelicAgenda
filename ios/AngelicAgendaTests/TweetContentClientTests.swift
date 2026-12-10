import XCTest
@testable import AngelicAgenda

@MainActor
final class TweetContentClientTests: XCTestCase {
    override func tearDown() {
        URLProtocolStub.requestHandler = nil
        super.tearDown()
    }

    func testFetchLatestSendsAuthorizationAndDecodesTweets() async throws {
        let responseBody = """
        [
          {
            "tweetId": "1234567890",
            "text": "先行抽選の受付は11月1日 10:00〜11月7日 23:59。締切：11月7日 23:59。受付開始：11月1日 10:00。公演：12月25日。",
            "authorDisplayName": "公式アカウント",
            "authorHandle": "official",
            "profileImageUrl": "https://pbs.twimg.com/profile_images/987654321/icon_normal.jpg",
            "originalUrl": "https://x.com/official/status/1234567890",
            "notificationType": "tweet",
            "sourceTag": "x_web_push",
            "notifiedAt": "2026-11-01T16:00:29Z",
            "receivedAt": "2026-11-01T16:00:30.781Z",
            "calendarCandidates": [{
              "id":"manual", "kind":"manual", "title":"予定", "sourceText":"11月1日",
              "startAt":"2026-10-31T15:00:00.000Z", "endAt":"2026-11-01T15:00:00.000Z",
              "allDay":true, "timeZone":"Asia/Tokyo", "location":"東京",
              "requiresReview":true, "notes":["年の確認が必要です"],
              "details":{"eventName":"音楽の時間", "eventType":"media_appearance",
                "performers":["Novelbright"], "performersSource":"account",
                "summary":"番組名：音楽の時間 / 出演者：Novelbright（アカウント名から推定）", "requiresReview":true}
            }],
            "announcementDates": [
              {"text": "11月1日 10:00〜11月7日 23:59", "kind": "period"},
              {"text": "11月7日 23:59", "kind": "deadline"},
              {"text": "11月1日 10:00", "kind": "start"},
              {"text": "12月25日", "kind": "date"}
            ]
          }
        ]
        """
        URLProtocolStub.requestHandler = { request in
            XCTAssertEqual(request.httpMethod, "GET")
            XCTAssertEqual(request.url?.path, "/tweets")
            XCTAssertEqual(request.url?.query, "limit=50")
            XCTAssertEqual(request.value(forHTTPHeaderField: "Authorization"), "Bearer session-token")
            XCTAssertEqual(request.value(forHTTPHeaderField: "Accept"), "application/json")

            let response = try XCTUnwrap(
                HTTPURLResponse(
                    url: try XCTUnwrap(request.url),
                    statusCode: 200,
                    httpVersion: nil,
                    headerFields: ["Content-Type": "application/json"]
                )
            )
            return (response, Data(responseBody.utf8))
        }
        let subject = TweetContentClient(urlSession: makeStubbedSession())

        let tweets = try await subject.fetchLatest(
            baseURL: try XCTUnwrap(URL(string: "https://agenda-api.example.com")),
            authToken: " session-token ",
            limit: 50
        )

        XCTAssertEqual(tweets.count, 1)
        XCTAssertEqual(tweets[0].tweetId, "1234567890")
        XCTAssertEqual(tweets[0].text, "先行抽選の受付は11月1日 10:00〜11月7日 23:59。締切：11月7日 23:59。受付開始：11月1日 10:00。公演：12月25日。")
        XCTAssertEqual(tweets[0].authorDisplayName, "公式アカウント")
        XCTAssertEqual(tweets[0].authorHandle, "official")
        XCTAssertEqual(
            tweets[0].profileImageUrl?.absoluteString,
            "https://pbs.twimg.com/profile_images/987654321/icon_normal.jpg"
        )
        XCTAssertEqual(tweets[0].originalUrl.absoluteString, "https://x.com/official/status/1234567890")
        XCTAssertNotNil(tweets[0].notifiedAt)
        XCTAssertEqual(tweets[0].receivedAt.timeIntervalSince1970, 1_793_548_830.781, accuracy: 0.001)
        XCTAssertEqual(tweets[0].calendarCandidates?.count, 1)
        XCTAssertEqual(tweets[0].calendarCandidates?.first?.requiresReview, true)
        XCTAssertNotNil(tweets[0].calendarCandidates?.first?.draft)
        XCTAssertEqual(tweets[0].calendarCandidates?.first?.details?.eventName, "音楽の時間")
        XCTAssertEqual(tweets[0].calendarCandidates?.first?.details?.performers, ["Novelbright"])
        XCTAssertEqual(tweets[0].calendarCandidates?.first?.details?.performersSource, "account")
        XCTAssertTrue(tweets[0].calendarCandidates?.first?.draft?.details.contains("音楽の時間") == true)
        XCTAssertEqual(tweets[0].announcementDates, [
            AnnouncementDate(text: "11月1日 10:00〜11月7日 23:59", kind: .period),
            AnnouncementDate(text: "11月7日 23:59", kind: .deadline),
            AnnouncementDate(text: "11月1日 10:00", kind: .start),
            AnnouncementDate(text: "12月25日", kind: .date)
        ])
    }

    func testDecodesTweetsWithoutExtractedDatesFromOlderServers() throws {
        let data = Data("""
        {"tweetId":"123", "text":"本文", "authorDisplayName":"公式",
         "originalUrl":"https://x.com/i/web/status/123", "receivedAt":0}
        """.utf8)
        let tweet = try JSONDecoder().decode(TweetContent.self, from: data)
        XCTAssertNil(tweet.announcementDates)
        XCTAssertNil(tweet.calendarCandidates)
    }

    func testDecodesEmptyDateListForUndatedPosts() throws {
        let data = Data("""
        {"tweetId":"123", "text":"本文", "authorDisplayName":"公式",
         "originalUrl":"https://x.com/i/web/status/123", "receivedAt":0,
         "announcementDates":[]}
        """.utf8)
        let tweet = try JSONDecoder().decode(TweetContent.self, from: data)
        XCTAssertEqual(tweet.announcementDates, [])
    }

    func testFetchLatestRejectsServerError() async throws {
        URLProtocolStub.requestHandler = { request in
            let response = try XCTUnwrap(
                HTTPURLResponse(
                    url: try XCTUnwrap(request.url),
                    statusCode: 401,
                    httpVersion: nil,
                    headerFields: nil
                )
            )
            return (response, Data())
        }
        let subject = TweetContentClient(urlSession: makeStubbedSession())

        do {
            _ = try await subject.fetchLatest(
                baseURL: try XCTUnwrap(URL(string: "https://agenda-api.example.com")),
                authToken: "session-token",
                limit: 50
            )
            XCTFail("HTTPエラーが返る必要があります")
        } catch {
            XCTAssertEqual(error as? TweetContentClientError, .serverError(statusCode: 401))
        }
    }

    func testFetchLatestRejectsInvalidPayload() async throws {
        URLProtocolStub.requestHandler = { request in
            let response = try XCTUnwrap(
                HTTPURLResponse(
                    url: try XCTUnwrap(request.url),
                    statusCode: 200,
                    httpVersion: nil,
                    headerFields: nil
                )
            )
            return (response, Data("{}".utf8))
        }
        let subject = TweetContentClient(urlSession: makeStubbedSession())

        do {
            _ = try await subject.fetchLatest(
                baseURL: try XCTUnwrap(URL(string: "https://agenda-api.example.com")),
                authToken: "session-token",
                limit: 50
            )
            XCTFail("不正なデータを拒否する必要があります")
        } catch {
            XCTAssertEqual(error as? TweetContentClientError, .invalidData)
        }
    }

    private func makeStubbedSession() -> URLSession {
        let configuration = URLSessionConfiguration.ephemeral
        configuration.protocolClasses = [URLProtocolStub.self]
        return URLSession(configuration: configuration)
    }
}

private final class URLProtocolStub: URLProtocol {
    static var requestHandler: ((URLRequest) throws -> (HTTPURLResponse, Data))?

    override class func canInit(with request: URLRequest) -> Bool { true }

    override class func canonicalRequest(for request: URLRequest) -> URLRequest { request }

    override func startLoading() {
        guard let requestHandler = Self.requestHandler else {
            client?.urlProtocol(self, didFailWithError: URLError(.badServerResponse))
            return
        }

        do {
            let (response, data) = try requestHandler(request)
            client?.urlProtocol(self, didReceive: response, cacheStoragePolicy: .notAllowed)
            client?.urlProtocol(self, didLoad: data)
            client?.urlProtocolDidFinishLoading(self)
        } catch {
            client?.urlProtocol(self, didFailWithError: error)
        }
    }

    override func stopLoading() {}
}
