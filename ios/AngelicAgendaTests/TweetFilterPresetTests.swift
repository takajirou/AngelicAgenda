import XCTest
@testable import AngelicAgenda

@MainActor
final class TweetFilterPresetTests: XCTestCase {
    func testMenuPresetsMatchExactlyOneEffectiveFilter() {
        for preset in TweetFilterPreset.allCases {
            let settings = preset.settings
            let account = TweetFilterAccountSettings(
                authorHandle: "official",
                authorDisplayName: "公式",
                profileImageUrl: nil,
                filteringEnabled: settings.filteringEnabled,
                categories: settings.categories.reversed(),
                isOverridden: true
            )
            XCTAssertEqual(TweetFilterPreset.allCases.filter { $0.matches(account) }, [preset])
            XCTAssertFalse(settings.categories.isEmpty)
        }
        let unfiltered = TweetFilterAccountSettings(
            authorHandle: "official", authorDisplayName: "公式", profileImageUrl: nil,
            filteringEnabled: false, categories: [.goods], isOverridden: false
        )
        XCTAssertTrue(TweetFilterPreset.allPosts.matches(unfiltered))
    }

}
