import Combine
import SwiftUI
import UIKit
import XCTest
@testable import AngelicAgenda

@MainActor
final class TweetAccountTabsTests: XCTestCase {
    func testSelectionScrollsToOffscreenAccountAndBackToAll() async throws {
        let selection = TabScrollSelection()
        let accounts = (0..<12).map { index in
            TweetFilterAccountSettings(
                authorHandle: "account\(index)", authorDisplayName: "アカウント\(index)", profileImageUrl: nil,
                filteringEnabled: false, categories: [.goods], isOverridden: false
            )
        }
        let host = UIHostingController(rootView: TabScrollHarness(selection: selection, accounts: accounts))
        let scene = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }.first
        let previousKeyWindow = scene?.keyWindow
        let window = scene.map(UIWindow.init(windowScene:)) ?? UIWindow(frame: .zero)
        window.frame = CGRect(x: 0, y: 0, width: 320, height: 120)
        window.rootViewController = host
        window.makeKeyAndVisible()
        defer {
            window.isHidden = true
            window.rootViewController = nil
            previousKeyWindow?.makeKey()
        }

        try await waitForLayout {
            host.view.layoutIfNeeded()
            guard let scroll = self.findScrollView(in: host.view) else { return false }
            return scroll.contentSize.width > scroll.bounds.width * 3
        }
        let scroll = try XCTUnwrap(findScrollView(in: host.view))
        selection.authorHandle = "account11"
        try await waitForLayout {
            scroll.contentOffset.x > scroll.contentSize.width - scroll.bounds.width - 40
        }
        let lastOffset = scroll.contentOffset.x

        selection.authorHandle = "account5"
        try await waitForLayout { scroll.contentOffset.x > 100 && scroll.contentOffset.x < lastOffset - 100 }
        selection.authorHandle = nil
        try await waitForLayout { abs(scroll.contentOffset.x) < 1 }
    }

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

    private func findScrollView(in view: UIView) -> UIScrollView? {
        if let scroll = view as? UIScrollView { return scroll }
        return view.subviews.lazy.compactMap { self.findScrollView(in: $0) }.first
    }

    private func waitForLayout(_ condition: () -> Bool) async throws {
        let deadline = ContinuousClock.now + .seconds(3)
        while !condition() && ContinuousClock.now < deadline {
            try await Task.sleep(for: .milliseconds(20))
        }
        XCTAssertTrue(condition(), "選択したタブへのスクロールが反映されませんでした")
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

@MainActor
private final class TabScrollSelection: ObservableObject {
    @Published var authorHandle: String?
}

private struct TabScrollHarness: View {
    @ObservedObject var selection: TabScrollSelection
    let accounts: [TweetFilterAccountSettings]

    var body: some View {
        TweetAccountTabs(
            accounts: accounts, selectedAuthorHandle: selection.authorHandle, isUpdating: false,
            onSelect: { selection.authorHandle = $0 }, onFilter: { _, _ in },
            onEditFilter: { _ in }, onResetFilter: { _ in }
        )
    }
}
