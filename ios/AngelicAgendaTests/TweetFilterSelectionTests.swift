import XCTest
@testable import AngelicAgenda

@MainActor
final class TweetFilterSelectionTests: XCTestCase {
    func testEveryCategoryAppearsInExactlyOneGroup() {
        let grouped = TweetFilterGroup.allCases.flatMap(\.categories)
        XCTAssertEqual(grouped.count, 31)
        XCTAssertEqual(Set(grouped), Set(TweetFilterCategory.allCases))
        XCTAssertEqual(Set(grouped.map(\.rawValue)).count, 31)
    }

    func testSelectingFromAllPostsStartsWithOnlyTheChosenCategory() {
        let account = makeAccount(enabled: false, categories: TweetFilterCategory.allCases)
        let settings = account.selecting(.mediaAppearance, selected: true)
        XCTAssertTrue(settings.filteringEnabled)
        XCTAssertEqual(settings.categories, [.mediaAppearance])
        XCTAssertFalse(settings.requireDate)
    }

    func testMultipleCategoriesCanBeSelectedAndTheLastCannotBeRemoved() {
        let account = makeAccount(enabled: true, categories: [.mediaAppearance, .event])
        XCTAssertEqual(Set(account.selecting(.livestream, selected: true).categories), [.mediaAppearance, .event, .livestream])
        XCTAssertEqual(account.selecting(.event, selected: false).categories, [.mediaAppearance])
        let last = makeAccount(enabled: true, categories: [.event])
        XCTAssertEqual(last.selecting(.event, selected: false).categories, [.event])
    }

    func testLegacySettingsKeepTheirDateRequirement() throws {
        let settings = try JSONDecoder().decode(TweetFilterSettings.self, from: Data(
            #"{"filteringEnabled":true,"categories":["goods"]}"#.utf8
        ))
        XCTAssertTrue(settings.requireDate)
        let account = try JSONDecoder().decode(TweetFilterAccountSettings.self, from: Data(
            #"{"authorHandle":"official","authorDisplayName":"公式","filteringEnabled":true,"categories":["goods"],"isOverridden":true}"#.utf8
        ))
        XCTAssertTrue(account.requireDate)
        XCTAssertFalse(account.isRecommended)
    }

    func testNewCategoriesAndUndatedSettingRoundTrip() throws {
        let settings = TweetFilterSettings(filteringEnabled: true, categories: [.mediaAppearance, .event, .activityUpdate], requireDate: false)
        XCTAssertEqual(try JSONDecoder().decode(TweetFilterSettings.self, from: JSONEncoder().encode(settings)), settings)
    }

    private func makeAccount(enabled: Bool, categories: [TweetFilterCategory]) -> TweetFilterAccountSettings {
        TweetFilterAccountSettings(authorHandle: "official", authorDisplayName: "公式", profileImageUrl: nil,
                                   filteringEnabled: enabled, categories: categories, isOverridden: true, requireDate: false)
    }
}
