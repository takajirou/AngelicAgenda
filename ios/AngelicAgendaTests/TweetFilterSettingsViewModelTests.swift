import XCTest
@testable import AngelicAgenda

@MainActor
final class TweetFilterSettingsViewModelTests: XCTestCase {
    func testSavesNewCategoriesAndDateConditionIndependently() async {
        let client = TweetFilterSettingsClientSpy(fetchResult: .success(
            TweetFilterSettings(filteringEnabled: true, categories: [.goods], requireDate: true)
        ))
        let subject = TweetFilterSettingsViewModel(client: client)
        let url = URL(string: "https://example.com")!
        await subject.load(serverURL: url, authToken: "token")
        subject.setCategories([.mediaAppearance, .event, .livestream])
        subject.requireDate = false

        let saved = await subject.save(serverURL: url, authToken: "token")

        XCTAssertTrue(saved)
        XCTAssertEqual(Set(client.savedSettings?.categories ?? []), [.mediaAppearance, .event, .livestream])
        XCTAssertEqual(client.savedSettings?.requireDate, false)
        XCTAssertFalse(subject.requireDate)
    }

    func testClearingDraftSelectionPreventsSavingUntilAnotherCategoryIsSelected() async {
        let client = TweetFilterSettingsClientSpy(fetchResult: .success(
            TweetFilterSettings(filteringEnabled: true, categories: [.goods])
        ))
        let subject = TweetFilterSettingsViewModel(client: client)
        let url = URL(string: "https://example.com")!
        await subject.load(serverURL: url, authToken: "token")
        subject.setCategories([])
        XCTAssertFalse(subject.canSave)
        let saved = await subject.save(serverURL: url, authToken: "token")
        XCTAssertFalse(saved)
        XCTAssertNil(client.savedSettings)
        subject.setSelected(.event, selected: true)
        XCTAssertTrue(subject.canSave)
    }

    func testFailedAccountSavePreservesPreviouslySavedFilter() async {
        let account = TweetFilterAccountSettings(
            authorHandle: "official",
            authorDisplayName: "公式",
            profileImageUrl: nil,
            filteringEnabled: true,
            categories: [.goods],
            isOverridden: true
        )
        let client = TweetFilterSettingsClientSpy(
            fetchResult: .success(TweetFilterSettings(filteringEnabled: false, categories: [.goods])),
            fetchAccountsResult: .success([account])
        )
        client.saveAccountError = TweetFilterSettingsClientError.serverError(statusCode: 503)
        let subject = TweetFilterSettingsViewModel(client: client)
        await subject.load(serverURL: URL(string: "https://example.com")!, authToken: "token")

        let saved = await subject.saveAccount(
            authorHandle: "official",
            filteringEnabled: true,
            selectedCategories: [.liveTicket],
            serverURL: URL(string: "https://example.com")!,
            authToken: "token"
        )

        XCTAssertFalse(saved)
        XCTAssertEqual(subject.accounts, [account])
        XCTAssertNotNil(subject.errorMessage)
        XCTAssertFalse(subject.isSaving)
    }

    func testLoadPublishesSavedSettings() async {
        let client = TweetFilterSettingsClientSpy(
            fetchResult: .success(
                TweetFilterSettings(
                    filteringEnabled: true,
                    categories: [.goods]
                )
            )
        )
        let subject = TweetFilterSettingsViewModel(client: client)

        await subject.load(
            serverURL: URL(string: "https://example.com")!,
            authToken: "token"
        )

        XCTAssertTrue(subject.filteringEnabled)
        XCTAssertEqual(subject.selectedCategories, [.goods])
        XCTAssertTrue(subject.accounts.isEmpty)
        XCTAssertNil(subject.errorMessage)
    }

    func testCannotDeselectTheLastCategory() async {
        let client = TweetFilterSettingsClientSpy(
            fetchResult: .success(
                TweetFilterSettings(
                    filteringEnabled: true,
                    categories: [.liveTicket]
                )
            )
        )
        let subject = TweetFilterSettingsViewModel(client: client)
        await subject.load(
            serverURL: URL(string: "https://example.com")!,
            authToken: "token"
        )

        subject.setSelected(.liveTicket, selected: false)

        XCTAssertEqual(subject.selectedCategories, [.liveTicket])
    }

    func testSaveSendsSelectedCategories() async {
        let client = TweetFilterSettingsClientSpy(
            fetchResult: .success(
                TweetFilterSettings(
                    filteringEnabled: false,
                    categories: [.liveTicket, .goods]
                )
            )
        )
        let subject = TweetFilterSettingsViewModel(client: client)
        await subject.load(
            serverURL: URL(string: "https://example.com")!,
            authToken: "token"
        )
        subject.filteringEnabled = true
        subject.setSelected(.liveTicket, selected: false)

        let saved = await subject.save(
            serverURL: URL(string: "https://example.com")!,
            authToken: "token"
        )

        XCTAssertTrue(saved)
        XCTAssertEqual(
            client.savedSettings,
            TweetFilterSettings(filteringEnabled: true, categories: [.goods])
        )
    }

    func testLoadPublishesAccountSettings() async {
        let account = TweetFilterAccountSettings(
            authorHandle: "official",
            authorDisplayName: "公式アカウント",
            profileImageUrl: nil,
            filteringEnabled: true,
            categories: [.goods],
            isOverridden: true
        )
        let client = TweetFilterSettingsClientSpy(
            fetchResult: .success(
                TweetFilterSettings(
                    filteringEnabled: false,
                    categories: TweetFilterCategory.allCases
                )
            ),
            fetchAccountsResult: .success([account])
        )
        let subject = TweetFilterSettingsViewModel(client: client)

        await subject.load(
            serverURL: URL(string: "https://example.com")!,
            authToken: "token"
        )

        XCTAssertEqual(subject.accounts, [account])
    }

    func testSaveAccountUpdatesOnlyTheSelectedAccount() async {
        let account = TweetFilterAccountSettings(
            authorHandle: "official",
            authorDisplayName: "公式アカウント",
            profileImageUrl: nil,
            filteringEnabled: true,
            categories: [.event],
            isOverridden: false,
            isRecommended: true
        )
        let client = TweetFilterSettingsClientSpy(
            fetchResult: .success(
                TweetFilterSettings(
                    filteringEnabled: false,
                    categories: TweetFilterCategory.allCases
                )
            ),
            fetchAccountsResult: .success([account])
        )
        let subject = TweetFilterSettingsViewModel(client: client)
        await subject.load(
            serverURL: URL(string: "https://example.com")!,
            authToken: "token"
        )

        let saved = await subject.saveAccount(
            authorHandle: "official",
            filteringEnabled: true,
            selectedCategories: [.goods],
            serverURL: URL(string: "https://example.com")!,
            authToken: "token"
        )

        XCTAssertTrue(saved)
        XCTAssertEqual(client.savedAccountHandle, "official")
        XCTAssertEqual(
            client.savedAccountSettings,
            TweetFilterSettings(filteringEnabled: true, categories: [.goods])
        )
        XCTAssertEqual(subject.accounts.first?.categories, [.goods])
        XCTAssertEqual(subject.accounts.first?.isOverridden, true)
        XCTAssertEqual(subject.accounts.first?.isRecommended, false)
    }
}

private final class TweetFilterSettingsClientSpy: TweetFilterSettingsClientProtocol, @unchecked Sendable {
    var fetchResult: Result<TweetFilterSettings, Error>
    var fetchAccountsResult: Result<[TweetFilterAccountSettings], Error>
    var savedSettings: TweetFilterSettings?
    var savedAccountHandle: String?
    var savedAccountSettings: TweetFilterSettings?
    var accountResetHandler: ((String) -> Void)?
    var saveAccountError: Error?

    init(
        fetchResult: Result<TweetFilterSettings, Error>,
        fetchAccountsResult: Result<[TweetFilterAccountSettings], Error> = .success([])
    ) {
        self.fetchResult = fetchResult
        self.fetchAccountsResult = fetchAccountsResult
    }

    func fetch(baseURL: URL, authToken: String) async throws -> TweetFilterSettings {
        try fetchResult.get()
    }

    func fetchAccounts(
        baseURL: URL,
        authToken: String
    ) async throws -> [TweetFilterAccountSettings] {
        try fetchAccountsResult.get()
    }

    func save(
        _ settings: TweetFilterSettings,
        baseURL: URL,
        authToken: String
    ) async throws -> TweetFilterSettings {
        savedSettings = settings
        return settings
    }

    func saveAccount(
        authorHandle: String,
        settings: TweetFilterSettings,
        baseURL: URL,
        authToken: String
    ) async throws -> TweetFilterSettings {
        savedAccountHandle = authorHandle
        savedAccountSettings = settings
        if let saveAccountError { throw saveAccountError }
        return settings
    }

    func resetAccount(
        authorHandle: String,
        baseURL: URL,
        authToken: String
    ) async throws {
        accountResetHandler?(authorHandle)
    }
}
