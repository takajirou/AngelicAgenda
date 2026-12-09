import Combine
import Foundation

@MainActor
final class TweetListViewModel: ObservableObject {
    @Published private(set) var tweets: [TweetContent] = []
    @Published private(set) var isLoading = false
    @Published private(set) var errorMessage: String?
    @Published private(set) var requiresAuthentication = false
    @Published private(set) var selectedAuthorHandle: String?

    var visibleTweets: [TweetContent] {
        tweets(forAccount: selectedAuthorHandle)
    }

    func tweets(forAccount authorHandle: String?) -> [TweetContent] {
        guard let authorHandle else { return tweets }
        let normalizedHandle = authorHandle.lowercased()
        return tweets.filter {
            $0.authorHandle?.lowercased() == normalizedHandle
        }
    }

    func selectAccount(_ authorHandle: String?) {
        selectedAuthorHandle = authorHandle?.lowercased()
    }

    func reconcileAccountSelection(authorHandles: [String]) {
        guard let selectedAuthorHandle else { return }
        if !authorHandles.contains(where: { $0.lowercased() == selectedAuthorHandle }) {
            selectAccount(nil)
        }
    }

    private let client: TweetContentClientProtocol
    convenience init() {
        self.init(client: TweetContentClient())
    }

    init(client: TweetContentClientProtocol) {
        self.client = client
    }

    func load(serverURL: URL, authToken: String) async {
        guard !isLoading else { return }

        isLoading = true
        errorMessage = nil
        requiresAuthentication = false
        defer { isLoading = false }

        do {
            tweets = try await client.fetchLatest(
                baseURL: serverURL,
                authToken: authToken,
                limit: 50
            )
        } catch {
            if let clientError = error as? TweetContentClientError,
               case .serverError(let statusCode) = clientError,
               statusCode == 401 {
                requiresAuthentication = true
            }
            errorMessage = (error as? LocalizedError)?.errorDescription
                ?? "時間をおいて、もう一度お試しください。"
        }
    }

    func clearError() {
        errorMessage = nil
    }

    func reset() {
        tweets = []
        selectedAuthorHandle = nil
        errorMessage = nil
        requiresAuthentication = false
    }
}
