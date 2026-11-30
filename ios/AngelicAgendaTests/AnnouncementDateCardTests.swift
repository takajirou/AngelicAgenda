import SwiftUI
import UIKit
import XCTest
@testable import AngelicAgenda

@MainActor
final class AnnouncementDateCardTests: XCTestCase {
    func testCardExpandsForLargeTextOnCompactScreen() throws {
        let decoder = JSONDecoder()
        decoder.dateDecodingStrategy = .iso8601
        let tweet = try decoder.decode(TweetContent.self, from: Data("""
        {
          "tweetId": "123",
          "text": "新作グッズの受注販売を開始します！受付期間：12月1日(火) 10:00〜12月7日(月) 23:59。予約締切：12月7日(月) 23:59まで。詳細は元のポストをご確認ください。",
          "authorDisplayName": "公式グッズのお知らせ",
          "authorHandle": "official",
          "originalUrl": "https://x.com/i/web/status/123",
          "receivedAt": "2026-11-30T12:00:00Z",
          "announcementDates": [
            {"text": "12月1日(火) 10:00〜12月7日(月) 23:59", "kind": "period"},
            {"text": "12月7日(月) 23:59", "kind": "deadline"}
          ]
        }
        """.utf8))

        let standard = try render(tweet, textSize: .large)
        let accessible = try render(tweet, textSize: .accessibility3)
        XCTAssertGreaterThan(accessible.size.height, standard.size.height)
        for (name, image) in [("告知カード・標準文字", standard), ("告知カード・大きい文字", accessible)] {
            let attachment = XCTAttachment(image: image)
            attachment.name = name
            attachment.lifetime = .keepAlways
            add(attachment)
        }
    }

    private func render(_ tweet: TweetContent, textSize: DynamicTypeSize) throws -> UIImage {
        let renderer = ImageRenderer(content:
            TweetContentRow(tweet: tweet)
                .padding(16)
                .frame(width: 320)
                .background(Color(.systemBackground))
                .dynamicTypeSize(textSize)
                .environment(\.colorScheme, .light)
        )
        renderer.scale = 2
        return try XCTUnwrap(renderer.uiImage)
    }
}
