import XCTest
@testable import AngelicAgenda

@MainActor
final class TweetListViewModelTests: XCTestCase {
    func testEachAccountPageKeepsItsOwnPostsWithoutChangingSelection() async throws {
        let tweets = [
            makeTweet(id: "1", handle: "Novelbright"),
            makeTweet(id: "2", handle: "natori"),
            makeTweet(id: "3", handle: "NOVELBRIGHT"),
            makeTweet(id: "4", handle: nil)
        ]
        let subject = TweetListViewModel(client: TweetContentClientSpy(result: .success(tweets)))
        await subject.load(
            serverURL: try XCTUnwrap(URL(string: "https://example.com")),
            authToken: "token"
        )
        subject.selectAccount("novelbright")

        XCTAssertEqual(subject.tweets(forAccount: "Natori").map(\.id), ["2"])
        XCTAssertEqual(subject.tweets(forAccount: "NovelBright").map(\.id), ["1", "3"])
        XCTAssertEqual(subject.tweets(forAccount: nil), tweets)
        XCTAssertTrue(subject.tweets(forAccount: "no_posts_yet").isEmpty)
        XCTAssertEqual(subject.selectedAuthorHandle, "novelbright")
        XCTAssertEqual(subject.visibleTweets.map(\.id), ["1", "3"])
    }

    func testAccountListChangesKeepExistingSelectionAndRestoreAllIfItDisappears() {
        let subject = TweetListViewModel(client: TweetContentClientSpy(result: .success([])))
        subject.selectAccount("novelbright")

        subject.reconcileAccountSelection(authorHandles: ["Novelbright", "natori"])
        XCTAssertEqual(subject.selectedAuthorHandle, "novelbright")

        subject.reconcileAccountSelection(authorHandles: ["natori"])
        XCTAssertNil(subject.selectedAuthorHandle)

        subject.reconcileAccountSelection(authorHandles: [])
        XCTAssertNil(subject.selectedAuthorHandle)

        subject.selectAccount("natori")
        subject.reconcileAccountSelection(authorHandles: [])
        XCTAssertNil(subject.selectedAuthorHandle)
    }

    func testAccountSelectionShowsOnlyMatchingHandleAndAllRestoresEveryTweet() async throws {
        let tweets = [
            makeTweet(id: "1", handle: "Novelbright"),
            makeTweet(id: "2", handle: "natori"),
            makeTweet(id: "3", handle: "NOVELBRIGHT"),
            makeTweet(id: "4", handle: nil)
        ]
        let subject = TweetListViewModel(client: TweetContentClientSpy(result: .success(tweets)))
        await subject.load(
            serverURL: try XCTUnwrap(URL(string: "https://example.com")),
            authToken: "token"
        )

        subject.selectAccount("NovelBright")
        XCTAssertEqual(subject.selectedAuthorHandle, "novelbright")
        XCTAssertEqual(subject.visibleTweets.map(\.id), ["1", "3"])

        subject.selectAccount("natori")
        XCTAssertEqual(subject.visibleTweets.map(\.id), ["2"])

        subject.selectAccount("no_posts_yet")
        XCTAssertTrue(subject.visibleTweets.isEmpty)
        XCTAssertEqual(subject.tweets, tweets)

        subject.selectAccount(nil)
        XCTAssertEqual(subject.visibleTweets, tweets)
    }

    func testReloadKeepsSelectedAccountIncludingWhenItHasNoMatchingPosts() async throws {
        let client = TweetContentClientSpy(result: .success([makeTweet(id: "1", handle: "official")]))
        let subject = TweetListViewModel(client: client)
        let serverURL = try XCTUnwrap(URL(string: "https://example.com"))
        await subject.load(serverURL: serverURL, authToken: "token")
        subject.selectAccount("official")

        client.result = .failure(TweetContentClientError.serverError(statusCode: 503))
        await subject.load(serverURL: serverURL, authToken: "token")
        XCTAssertEqual(subject.selectedAuthorHandle, "official")
        XCTAssertEqual(subject.visibleTweets.map(\.id), ["1"])

        client.result = .success([])
        await subject.load(serverURL: serverURL, authToken: "token")
        XCTAssertEqual(subject.selectedAuthorHandle, "official")
        XCTAssertTrue(subject.visibleTweets.isEmpty)

        subject.reset()
        XCTAssertNil(subject.selectedAuthorHandle)
        XCTAssertTrue(subject.visibleTweets.isEmpty)
    }

    func testLoadPublishesFetchedTweets() async throws {
        let expectedTweet = TweetContent(
            tweetId: "123",
            text: "予約受付中です",
            authorDisplayName: "公式",
            authorHandle: "official",
            profileImageUrl: URL(string: "https://pbs.twimg.com/profile_images/987654321/icon_normal.jpg"),
            originalUrl: try XCTUnwrap(URL(string: "https://x.com/official/status/123")),
            notificationType: "tweet",
            sourceTag: "x_web_push",
            notifiedAt: nil,
            receivedAt: Date(timeIntervalSince1970: 1_793_516_430),
            announcementDates: nil
        )
        let client = TweetContentClientSpy(result: .success([expectedTweet]))
        let subject = TweetListViewModel(client: client)
        let serverURL = try XCTUnwrap(URL(string: "https://agenda-api.example.com"))

        await subject.load(serverURL: serverURL, authToken: "session-token")

        XCTAssertEqual(subject.tweets, [expectedTweet])
        XCTAssertNil(subject.errorMessage)
        XCTAssertFalse(subject.isLoading)
        XCTAssertEqual(client.receivedBaseURL, serverURL)
        XCTAssertEqual(client.receivedAuthToken, "session-token")
        XCTAssertEqual(client.receivedLimit, 50)
    }

    func testLoadPublishesErrorWithoutDiscardingExistingTweets() async throws {
        let existingTweet = TweetContent(
            tweetId: "123",
            text: "予約受付中です",
            authorDisplayName: "公式",
            authorHandle: nil,
            profileImageUrl: nil,
            originalUrl: try XCTUnwrap(URL(string: "https://x.com/official/status/123")),
            notificationType: nil,
            sourceTag: nil,
            notifiedAt: nil,
            receivedAt: Date(timeIntervalSince1970: 1_793_516_430),
            announcementDates: nil
        )
        let client = TweetContentClientSpy(result: .success([existingTweet]))
        let subject = TweetListViewModel(client: client)
        let serverURL = try XCTUnwrap(URL(string: "https://agenda-api.example.com"))
        await subject.load(serverURL: serverURL, authToken: "session-token")
        client.result = .failure(TweetContentClientError.serverError(statusCode: 503))

        await subject.load(serverURL: serverURL, authToken: "session-token")

        XCTAssertEqual(subject.tweets, [existingTweet])
        XCTAssertEqual(subject.errorMessage, "告知を取得できませんでした（HTTP 503）。")
        XCTAssertFalse(subject.isLoading)
    }

    func testResetClearsTweetsAndError() async throws {
        let client = TweetContentClientSpy(
            result: .failure(TweetContentClientError.serverError(statusCode: 500))
        )
        let subject = TweetListViewModel(client: client)
        await subject.load(
            serverURL: try XCTUnwrap(URL(string: "https://agenda-api.example.com")),
            authToken: "session-token"
        )

        subject.reset()

        XCTAssertTrue(subject.tweets.isEmpty)
        XCTAssertNil(subject.errorMessage)
    }

    func testUnauthorizedResponseRequiresAuthentication() async throws {
        let client = TweetContentClientSpy(
            result: .failure(TweetContentClientError.serverError(statusCode: 401))
        )
        let subject = TweetListViewModel(client: client)

        await subject.load(
            serverURL: try XCTUnwrap(URL(string: "https://agenda-api.example.com")),
            authToken: "expired-token"
        )

        XCTAssertTrue(subject.requiresAuthentication)
    }

    private func makeTweet(id: String, handle: String?) -> TweetContent {
        TweetContent(
            tweetId: id,
            text: "12月20日まで予約受付中です",
            authorDisplayName: "公式",
            authorHandle: handle,
            profileImageUrl: nil,
            originalUrl: URL(string: "https://x.com/i/web/status/\(id)")!,
            notificationType: "tweet",
            sourceTag: nil,
            notifiedAt: nil,
            receivedAt: Date(timeIntervalSince1970: 1_793_516_430),
            announcementDates: nil
        )
    }
}

private final class TweetContentClientSpy: TweetContentClientProtocol, @unchecked Sendable {
    var result: Result<[TweetContent], Error>
    private(set) var receivedBaseURL: URL?
    private(set) var receivedAuthToken: String?
    private(set) var receivedLimit: Int?

    init(result: Result<[TweetContent], Error>) {
        self.result = result
    }

    func fetchLatest(
        baseURL: URL,
        authToken: String,
        limit: Int
    ) async throws -> [TweetContent] {
        receivedBaseURL = baseURL
        receivedAuthToken = authToken
        receivedLimit = limit
        return try result.get()
    }
}
