import Combine
import Foundation

@MainActor
final class TweetFilterSettingsViewModel: ObservableObject {
    @Published var filteringEnabled = false
    @Published var requireDate = false
    @Published private(set) var selectedCategories = Set<TweetFilterCategory>()
    @Published private(set) var accounts: [TweetFilterAccountSettings] = []
    @Published private(set) var isLoading = false
    @Published private(set) var isSaving = false
    @Published private(set) var errorMessage: String?

    private let client: TweetFilterSettingsClientProtocol

    convenience init() {
        self.init(client: TweetFilterSettingsClient())
    }

    init(client: TweetFilterSettingsClientProtocol) {
        self.client = client
    }

    var canSave: Bool {
        !isLoading && !isSaving && !selectedCategories.isEmpty
    }

    func load(serverURL: URL, authToken: String) async {
        guard !isLoading, !isSaving else { return }
        isLoading = true
        errorMessage = nil
        defer { isLoading = false }

        do {
            async let settingsRequest = client.fetch(baseURL: serverURL, authToken: authToken)
            async let accountsRequest = client.fetchAccounts(
                baseURL: serverURL,
                authToken: authToken
            )
            let (settings, fetchedAccounts) = try await (settingsRequest, accountsRequest)
            filteringEnabled = settings.filteringEnabled
            requireDate = settings.requireDate
            selectedCategories = Set(settings.categories)
            accounts = fetchedAccounts
        } catch {
            errorMessage = Self.message(for: error)
        }
    }

    func setCategories(_ categories: Set<TweetFilterCategory>) {
        selectedCategories = categories
    }

    func setSelected(_ category: TweetFilterCategory, selected: Bool) {
        if selected {
            selectedCategories.insert(category)
        } else if selectedCategories.count > 1 {
            selectedCategories.remove(category)
        }
    }

    func save(serverURL: URL, authToken: String) async -> Bool {
        guard canSave else { return false }
        isSaving = true
        errorMessage = nil
        defer { isSaving = false }

        let categories = TweetFilterCategory.allCases.filter(selectedCategories.contains)
        do {
            let saved = try await client.save(
                TweetFilterSettings(
                    filteringEnabled: filteringEnabled,
                    categories: categories,
                    requireDate: requireDate
                ),
                baseURL: serverURL,
                authToken: authToken
            )
            filteringEnabled = saved.filteringEnabled
            requireDate = saved.requireDate
            selectedCategories = Set(saved.categories)
            return true
        } catch {
            errorMessage = Self.message(for: error)
            return false
        }
    }

    func saveAccount(
        authorHandle: String,
        filteringEnabled: Bool,
        selectedCategories: Set<TweetFilterCategory>,
        requireDate: Bool = true,
        serverURL: URL,
        authToken: String
    ) async -> Bool {
        guard !isLoading, !isSaving, !selectedCategories.isEmpty else { return false }
        guard let index = accounts.firstIndex(where: { $0.authorHandle == authorHandle }) else {
            return false
        }
        isSaving = true
        errorMessage = nil
        defer { isSaving = false }

        let categories = TweetFilterCategory.allCases.filter(selectedCategories.contains)
        do {
            let saved = try await client.saveAccount(
                authorHandle: authorHandle,
                settings: TweetFilterSettings(
                    filteringEnabled: filteringEnabled,
                    categories: categories,
                    requireDate: requireDate
                ),
                baseURL: serverURL,
                authToken: authToken
            )
            accounts[index].filteringEnabled = saved.filteringEnabled
            accounts[index].categories = saved.categories
            accounts[index].requireDate = saved.requireDate
            accounts[index].isOverridden = true
            accounts[index].isRecommended = false
            return true
        } catch {
            errorMessage = Self.message(for: error)
            return false
        }
    }

    func resetAccount(
        authorHandle: String,
        serverURL: URL,
        authToken: String
    ) async -> Bool {
        guard !isLoading, !isSaving else { return false }
        guard let index = accounts.firstIndex(where: { $0.authorHandle == authorHandle }) else {
            return false
        }
        isSaving = true
        errorMessage = nil
        defer { isSaving = false }

        do {
            try await client.resetAccount(
                authorHandle: authorHandle,
                baseURL: serverURL,
                authToken: authToken
            )
            let refreshedAccounts = try await client.fetchAccounts(
                baseURL: serverURL,
                authToken: authToken
            )
            guard refreshedAccounts.contains(where: { $0.authorHandle == accounts[index].authorHandle }) else {
                throw TweetFilterSettingsClientError.invalidData
            }
            accounts = refreshedAccounts
            return true
        } catch {
            errorMessage = Self.message(for: error)
            return false
        }
    }

    func clearError() {
        errorMessage = nil
    }

    private static func message(for error: Error) -> String {
        (error as? LocalizedError)?.errorDescription
            ?? "時間をおいて、もう一度お試しください。"
    }
}
