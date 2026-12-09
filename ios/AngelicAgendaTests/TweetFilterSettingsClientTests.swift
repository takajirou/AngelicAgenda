import XCTest
@testable import AngelicAgenda

@MainActor
final class TweetFilterSettingsClientTests: XCTestCase {
    override func tearDown() {
        TweetFilterURLProtocolStub.requestHandler = nil
        super.tearDown()
    }

    func testFetchAccountsDecodesEffectiveSettings() async throws {
        let responseBody = """
        [
          {
            "authorHandle": "official",
            "authorDisplayName": "公式アカウント",
            "profileImageUrl": null,
            "filteringEnabled": true,
            "categories": ["goods"],
            "isOverridden": true
          }
        ]
        """
        TweetFilterURLProtocolStub.requestHandler = { request in
            XCTAssertEqual(request.httpMethod, "GET")
            XCTAssertEqual(request.url?.path, "/tweet-filter-settings/accounts")
            XCTAssertEqual(
                request.value(forHTTPHeaderField: "Authorization"),
                "Bearer session-token"
            )
            return try self.response(for: request, statusCode: 200, body: responseBody)
        }
        let subject = TweetFilterSettingsClient(urlSession: makeStubbedSession())

        let accounts = try await subject.fetchAccounts(
            baseURL: try XCTUnwrap(URL(string: "https://agenda-api.example.com")),
            authToken: "session-token"
        )

        XCTAssertEqual(accounts.count, 1)
        XCTAssertEqual(accounts[0].authorHandle, "official")
        XCTAssertEqual(accounts[0].categories, [.goods])
        XCTAssertTrue(accounts[0].isOverridden)
    }

    func testSaveAccountUsesTheAccountEndpoint() async throws {
        TweetFilterURLProtocolStub.requestHandler = { request in
            XCTAssertEqual(request.httpMethod, "PUT")
            XCTAssertEqual(request.url?.path, "/tweet-filter-settings/accounts/Official_Account")
            let body = try self.requestBody(for: request)
            XCTAssertEqual(
                try JSONDecoder().decode(TweetFilterSettings.self, from: body),
                TweetFilterSettings(filteringEnabled: true, categories: [.liveTicket])
            )
            return try self.response(
                for: request,
                statusCode: 200,
                body: #"{"filteringEnabled":true,"categories":["live_ticket"]}"#
            )
        }
        let subject = TweetFilterSettingsClient(urlSession: makeStubbedSession())

        let saved = try await subject.saveAccount(
            authorHandle: "Official_Account",
            settings: TweetFilterSettings(
                filteringEnabled: true,
                categories: [.liveTicket]
            ),
            baseURL: try XCTUnwrap(URL(string: "https://agenda-api.example.com")),
            authToken: "session-token"
        )

        XCTAssertEqual(saved.categories, [.liveTicket])
    }

    func testResetAccountAcceptsAnEmptySuccessfulResponse() async throws {
        TweetFilterURLProtocolStub.requestHandler = { request in
            XCTAssertEqual(request.httpMethod, "DELETE")
            XCTAssertEqual(request.url?.path, "/tweet-filter-settings/accounts/official")
            return try self.response(for: request, statusCode: 204, body: "")
        }
        let subject = TweetFilterSettingsClient(urlSession: makeStubbedSession())

        try await subject.resetAccount(
            authorHandle: "official",
            baseURL: try XCTUnwrap(URL(string: "https://agenda-api.example.com")),
            authToken: "session-token"
        )
    }

    private func requestBody(for request: URLRequest) throws -> Data {
        if let body = request.httpBody { return body }
        // URLSessionは送信時に本文をストリームへ変換する場合がある。
        let stream = try XCTUnwrap(request.httpBodyStream)
        stream.open()
        defer { stream.close() }
        var body = Data()
        var buffer = [UInt8](repeating: 0, count: 1024)
        while true {
            let count = stream.read(&buffer, maxLength: buffer.count)
            guard count >= 0 else {
                throw stream.streamError ?? URLError(.cannotDecodeRawData)
            }
            if count == 0 { return body }
            body.append(contentsOf: buffer.prefix(count))
        }
    }

    private func response(
        for request: URLRequest,
        statusCode: Int,
        body: String
    ) throws -> (HTTPURLResponse, Data) {
        let response = try XCTUnwrap(
            HTTPURLResponse(
                url: try XCTUnwrap(request.url),
                statusCode: statusCode,
                httpVersion: nil,
                headerFields: ["Content-Type": "application/json"]
            )
        )
        return (response, Data(body.utf8))
    }

    private func makeStubbedSession() -> URLSession {
        let configuration = URLSessionConfiguration.ephemeral
        configuration.protocolClasses = [TweetFilterURLProtocolStub.self]
        return URLSession(configuration: configuration)
    }
}

private final class TweetFilterURLProtocolStub: URLProtocol {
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
