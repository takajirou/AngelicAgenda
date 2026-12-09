// scripts/generate-tweet-filter-categories.mjsによる自動生成。変更時は共有カタログを編集してください。
import Foundation

enum TweetFilterGroup: String, CaseIterable, Identifiable {
    case tickets
    case media
    case events
    case shopping
    case community
    case games
    case news
    var id: String { rawValue }
    var title: String {
        switch self {
        case .tickets: "チケット・公演"
        case .media: "出演・配信・作品"
        case .events: "イベント・お店"
        case .shopping: "商品・キャンペーン"
        case .community: "ファン活動・募集"
        case .games: "ゲーム・サービス"
        case .news: "重要なお知らせ"
        }
    }
    var categories: [TweetFilterCategory] { TweetFilterCategory.allCases.filter { $0.group == self } }
}

enum TweetFilterCategory: String, Codable, CaseIterable, Identifiable, Sendable {
    case liveTicket = "live_ticket"
    case goods = "goods"
    case mediaAppearance = "media_appearance"
    case event = "event"
    case livePerformance = "live_performance"
    case livestream = "livestream"
    case videoRelease = "video_release"
    case musicRelease = "music_release"
    case screenRelease = "screen_release"
    case publication = "publication"
    case mediaArticle = "media_article"
    case fanMeet = "fan_meet"
    case exhibition = "exhibition"
    case popupStore = "popup_store"
    case collaboration = "collaboration"
    case newProduct = "new_product"
    case restock = "restock"
    case sale = "sale"
    case purchaseBonus = "purchase_bonus"
    case giveaway = "giveaway"
    case fanclub = "fanclub"
    case voting = "voting"
    case recruitment = "recruitment"
    case gameRelease = "game_release"
    case gameEvent = "game_event"
    case competition = "competition"
    case serviceUpdate = "service_update"
    case digitalProduct = "digital_product"
    case reservation = "reservation"
    case importantUpdate = "important_update"
    case activityUpdate = "activity_update"
    var id: String { rawValue }
    var title: String {
        switch self {
        case .liveTicket: "ライブチケット"
        case .goods: "グッズ告知"
        case .mediaAppearance: "番組出演情報"
        case .event: "イベント情報"
        case .livePerformance: "ライブ・公演情報"
        case .livestream: "生配信情報"
        case .videoRelease: "動画公開情報"
        case .musicRelease: "音楽リリース情報"
        case .screenRelease: "映像作品情報"
        case .publication: "書籍・雑誌情報"
        case .mediaArticle: "メディア掲載情報"
        case .fanMeet: "特典会情報"
        case .exhibition: "展示・上映情報"
        case .popupStore: "店舗・ポップアップ情報"
        case .collaboration: "コラボ情報"
        case .newProduct: "新商品情報"
        case .restock: "再販・再入荷情報"
        case .sale: "セール・クーポン情報"
        case .purchaseBonus: "購入特典情報"
        case .giveaway: "プレゼント・懸賞情報"
        case .fanclub: "ファンクラブ情報"
        case .voting: "投票・応援企画"
        case .recruitment: "募集・公募情報"
        case .gameRelease: "ゲーム発売・予約情報"
        case .gameEvent: "ゲーム内イベント情報"
        case .competition: "大会・競技情報"
        case .serviceUpdate: "アプリ・サービス情報"
        case .digitalProduct: "デジタル商品情報"
        case .reservation: "予約・整理券情報"
        case .importantUpdate: "重要なお知らせ"
        case .activityUpdate: "活動に関するお知らせ"
        }
    }
    var explanation: String {
        switch self {
        case .liveTicket: "先行抽選、一般発売、チケット申込受付"
        case .goods: "グッズの販売、予約、受注生産、会場物販"
        case .mediaAppearance: "テレビ、ラジオ、ネット番組への出演や再放送"
        case .event: "ファンミーティング、トークショー、交流会"
        case .livePerformance: "ツアー、フェス、舞台、追加公演、出演者発表"
        case .livestream: "生配信、配信ライブ、インスタライブ"
        case .videoRelease: "MV、ライブ映像、予告編、プレミア公開"
        case .musicRelease: "新曲、アルバム、音源配信、先行試聴"
        case .screenRelease: "映画、ドラマ、アニメ、Blu-ray・DVD"
        case .publication: "写真集、書籍、雑誌の発売、表紙、特集"
        case .mediaArticle: "インタビュー、Web記事、新聞への掲載"
        case .fanMeet: "サイン会、握手会、撮影会、お渡し会"
        case .exhibition: "展覧会、写真展、展示会、上映会、舞台挨拶"
        case .popupStore: "期間限定店、コラボカフェ、出店、店舗限定企画"
        case .collaboration: "アーティスト、ブランド、作品とのコラボ企画"
        case .newProduct: "新作商品、限定商品、新シリーズの発表"
        case .restock: "売り切れ商品の再入荷、再販売、追加販売"
        case .sale: "値下げ、割引コード、ポイント還元"
        case .purchaseBonus: "店舗別特典、購入者限定特典、ノベルティ"
        case .giveaway: "抽選プレゼント、懸賞、フォロー＆リポスト企画"
        case .fanclub: "入会受付、会員限定コンテンツや企画"
        case .voting: "人気投票、ランキング投票、リクエスト募集"
        case .recruitment: "オーディション、コンテスト、作品や出演者の募集"
        case .gameRelease: "ゲーム新作発売、予約、体験版、事前登録"
        case .gameEvent: "期間限定イベント、ガチャ、ログイン特典"
        case .competition: "eスポーツ大会、試合、観戦や参加の受付"
        case .serviceUpdate: "新サービス、機能公開、先行利用、βテスト"
        case .digitalProduct: "ダウンロード作品、LINEスタンプ、デジタル特典"
        case .reservation: "来店予約、入場予約、整理券の配布"
        case .importantUpdate: "中止、延期、時間や会場の変更、払い戻し"
        case .activityUpdate: "活動休止や再開、メンバーの加入や卒業"
        }
    }
    var group: TweetFilterGroup {
        switch self {
        case .liveTicket: .tickets
        case .goods: .shopping
        case .mediaAppearance: .media
        case .event: .events
        case .livePerformance: .tickets
        case .livestream: .media
        case .videoRelease: .media
        case .musicRelease: .media
        case .screenRelease: .media
        case .publication: .media
        case .mediaArticle: .media
        case .fanMeet: .events
        case .exhibition: .events
        case .popupStore: .events
        case .collaboration: .shopping
        case .newProduct: .shopping
        case .restock: .shopping
        case .sale: .shopping
        case .purchaseBonus: .shopping
        case .giveaway: .shopping
        case .fanclub: .community
        case .voting: .community
        case .recruitment: .community
        case .gameRelease: .games
        case .gameEvent: .games
        case .competition: .games
        case .serviceUpdate: .games
        case .digitalProduct: .shopping
        case .reservation: .events
        case .importantUpdate: .news
        case .activityUpdate: .news
        }
    }
}
