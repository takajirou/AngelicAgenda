import SwiftUI
import UIKit
import XCTest
@testable import AngelicAgenda

@MainActor
final class TweetAccountTabsTests: XCTestCase {
    func testAccountTabsRenderAtCompactAndAccessibleSizes() throws {
        let standard = try render(width: 390, textSize: .large, colorScheme: .light)
        let accessible = try render(width: 320, textSize: .accessibility3, colorScheme: .light)
        let dark = try render(width: 390, textSize: .large, colorScheme: .dark)
        XCTAssertGreaterThanOrEqual(standard.size.height, 66)
        XCTAssertGreaterThan(accessible.size.height, standard.size.height)
        for (name, image) in [("アカウントタブ・標準", standard), ("アカウントタブ・大きい文字", accessible), ("アカウントタブ・ダーク", dark)] {
            let attachment = XCTAttachment(image: image)
            attachment.name = name
            attachment.lifetime = .keepAlways
            add(attachment)
        }
    }

    private func render(width: CGFloat, textSize: DynamicTypeSize, colorScheme: ColorScheme) throws -> UIImage {
        let accounts = [("Novelbright", "Novelbright"), ("natori", "なとり")].map { handle, name in
            TweetFilterAccountSettings(
                authorHandle: handle, authorDisplayName: name, profileImageUrl: nil,
                filteringEnabled: false, categories: TweetFilterCategory.allCases, isOverridden: false
            )
        }
        let renderer = ImageRenderer(content:
            TweetAccountTabs(
                accounts: accounts,
                selectedAuthorHandle: "novelbright",
                isUpdating: false,
                onSelect: { _ in },
                onFilter: { _, _ in },
                onEditFilter: { _ in },
                onResetFilter: { _ in }
            )
            .frame(width: width)
            .dynamicTypeSize(textSize)
            .environment(\.colorScheme, colorScheme)
        )
        renderer.scale = 2
        return try XCTUnwrap(renderer.uiImage)
    }
}
