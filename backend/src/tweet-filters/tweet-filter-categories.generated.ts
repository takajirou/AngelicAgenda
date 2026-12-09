// scripts/generate-tweet-filter-categories.mjsによる自動生成。変更時は共有カタログを編集してください。
export const tweetFilterCatalog = [
  {
    "id": "live_ticket",
    "title": "ライブチケット",
    "explanation": "先行抽選、一般発売、チケット申込受付",
    "group": "tickets",
    "subjectTerms": [
      "ライブ",
      "live",
      "公演",
      "コンサート",
      "concert",
      "ツアー",
      "チケット",
      "ticket",
      "プレイガイド"
    ],
    "actionTerms": [
      "先行",
      "抽選",
      "受付",
      "申込",
      "申し込み",
      "一般発売",
      "販売開始",
      "発売開始"
    ],
    "example": "ライブチケットの先行抽選受付は12/7まで"
  },
  {
    "id": "goods",
    "title": "グッズ告知",
    "explanation": "グッズの販売、予約、受注生産、会場物販",
    "group": "shopping",
    "subjectTerms": [
      "グッズ",
      "goods",
      "物販",
      "商品",
      "アイテム",
      "merch",
      "受注生産"
    ],
    "actionTerms": [
      "販売",
      "発売",
      "予約",
      "受注",
      "通販",
      "オンラインストア",
      "再販",
      "購入",
      "ラインナップ"
    ],
    "example": "NEW GOODSの予約販売を開始しました"
  },
  {
    "id": "media_appearance",
    "title": "番組出演情報",
    "explanation": "テレビ、ラジオ、ネット番組への出演や再放送",
    "group": "media",
    "subjectTerms": [
      "番組",
      "テレビ",
      "ラジオ",
      "ネット番組",
      "地上波",
      "bs放送",
      "cs放送"
    ],
    "actionTerms": [
      "出演",
      "ゲスト",
      "放送",
      "オンエア",
      "再放送",
      "登場"
    ],
    "example": "テレビ番組へのゲスト出演が決定しました"
  },
  {
    "id": "event",
    "title": "イベント情報",
    "explanation": "ファンミーティング、トークショー、交流会",
    "group": "events",
    "subjectTerms": [
      "イベント",
      "ファンミ",
      "トークショー",
      "交流会"
    ],
    "actionTerms": [
      "開催",
      "出演",
      "参加",
      "受付",
      "決定",
      "申込",
      "実施",
      "登壇"
    ],
    "example": "ファンミーティング開催決定！参加受付を開始します"
  },
  {
    "id": "live_performance",
    "title": "ライブ・公演情報",
    "explanation": "ツアー、フェス、舞台、追加公演、出演者発表",
    "group": "tickets",
    "subjectTerms": [
      "ライブ",
      "公演",
      "ツアー",
      "フェス",
      "コンサート",
      "舞台"
    ],
    "actionTerms": [
      "開催",
      "出演",
      "決定",
      "発表",
      "開幕",
      "追加",
      "上演"
    ],
    "example": "全国ツアーの追加公演が決定しました"
  },
  {
    "id": "livestream",
    "title": "生配信情報",
    "explanation": "生配信、配信ライブ、インスタライブ",
    "group": "media",
    "subjectTerms": [
      "生配信",
      "ライブ配信",
      "配信ライブ",
      "インスタライブ",
      "youtube live",
      "スペース配信"
    ],
    "actionTerms": [
      "配信します",
      "配信決定",
      "実施",
      "行います",
      "開始",
      "お届け",
      "スタート",
      "予定"
    ],
    "example": "YouTube Liveで生配信を行います"
  },
  {
    "id": "video_release",
    "title": "動画公開情報",
    "explanation": "MV、ライブ映像、予告編、プレミア公開",
    "group": "media",
    "subjectTerms": [
      "mv",
      "ミュージックビデオ",
      "ライブ映像",
      "予告編",
      "動画",
      "プレミア公開"
    ],
    "actionTerms": [
      "公開",
      "解禁",
      "配信開始",
      "プレミア公開"
    ],
    "example": "新曲のMVをプレミア公開します"
  },
  {
    "id": "music_release",
    "title": "音楽リリース情報",
    "explanation": "新曲、アルバム、音源配信、先行試聴",
    "group": "media",
    "subjectTerms": [
      "新曲",
      "アルバム",
      "シングル",
      "音源",
      "ミニアルバム"
    ],
    "actionTerms": [
      "リリース",
      "発売",
      "配信開始",
      "予約",
      "解禁",
      "試聴"
    ],
    "example": "ニューアルバムのリリースが決定しました"
  },
  {
    "id": "screen_release",
    "title": "映像作品情報",
    "explanation": "映画、ドラマ、アニメ、Blu-ray・DVD",
    "group": "media",
    "subjectTerms": [
      "映画",
      "ドラマ",
      "アニメ",
      "blu-ray",
      "ブルーレイ",
      "dvd"
    ],
    "actionTerms": [
      "公開",
      "放送",
      "発売",
      "予約",
      "配信",
      "上映"
    ],
    "example": "ライブBlu-rayの発売が決定しました"
  },
  {
    "id": "publication",
    "title": "書籍・雑誌情報",
    "explanation": "写真集、書籍、雑誌の発売、表紙、特集",
    "group": "media",
    "subjectTerms": [
      "写真集",
      "書籍",
      "雑誌",
      "表紙",
      "ムック",
      "電子書籍"
    ],
    "actionTerms": [
      "発売",
      "予約",
      "掲載",
      "登場",
      "特集",
      "公開"
    ],
    "example": "写真集の発売と予約受付が決定しました"
  },
  {
    "id": "media_article",
    "title": "メディア掲載情報",
    "explanation": "インタビュー、Web記事、新聞への掲載",
    "group": "media",
    "subjectTerms": [
      "インタビュー",
      "web記事",
      "新聞",
      "取材記事",
      "対談",
      "コラム"
    ],
    "actionTerms": [
      "掲載",
      "公開",
      "配信",
      "登場",
      "更新"
    ],
    "example": "インタビュー記事がWebで公開されました"
  },
  {
    "id": "fan_meet",
    "title": "特典会情報",
    "explanation": "サイン会、握手会、撮影会、お渡し会",
    "group": "events",
    "subjectTerms": [
      "サイン会",
      "握手会",
      "撮影会",
      "お渡し会",
      "特典会",
      "チェキ会"
    ],
    "actionTerms": [
      "開催",
      "参加",
      "受付",
      "決定",
      "実施",
      "申込",
      "予約"
    ],
    "example": "サイン会の開催と参加受付が決定しました"
  },
  {
    "id": "exhibition",
    "title": "展示・上映情報",
    "explanation": "展覧会、写真展、展示会、上映会、舞台挨拶",
    "group": "events",
    "subjectTerms": [
      "展覧会",
      "写真展",
      "展示会",
      "上映会",
      "舞台挨拶",
      "舞台あいさつ"
    ],
    "actionTerms": [
      "開催",
      "決定",
      "受付",
      "実施",
      "登壇",
      "公開"
    ],
    "example": "写真展の開催が決定しました"
  },
  {
    "id": "popup_store",
    "title": "店舗・ポップアップ情報",
    "explanation": "期間限定店、コラボカフェ、出店、店舗限定企画",
    "group": "events",
    "subjectTerms": [
      "ポップアップ",
      "popup",
      "pop-up",
      "期間限定店",
      "コラボカフェ",
      "出店",
      "店舗限定"
    ],
    "actionTerms": [
      "開催",
      "オープン",
      "開店",
      "決定",
      "営業",
      "受付",
      "予約"
    ],
    "example": "期間限定ポップアップストアがオープンします"
  },
  {
    "id": "collaboration",
    "title": "コラボ情報",
    "explanation": "アーティスト、ブランド、作品とのコラボ企画",
    "group": "shopping",
    "subjectTerms": [
      "コラボ",
      "コラボレーション",
      "collaboration"
    ],
    "actionTerms": [
      "開催",
      "実施",
      "決定",
      "発売",
      "販売",
      "登場",
      "発表",
      "開始"
    ],
    "example": "新ブランドとのコラボ企画が決定しました"
  },
  {
    "id": "new_product",
    "title": "新商品情報",
    "explanation": "新作商品、限定商品、新シリーズの発表",
    "group": "shopping",
    "subjectTerms": [
      "新商品",
      "新作商品",
      "限定商品",
      "新シリーズ",
      "新作グッズ"
    ],
    "actionTerms": [
      "発売",
      "販売",
      "登場",
      "予約",
      "発表",
      "公開",
      "開始"
    ],
    "example": "新商品の発売が決定しました"
  },
  {
    "id": "restock",
    "title": "再販・再入荷情報",
    "explanation": "売り切れ商品の再入荷、再販売、追加販売",
    "group": "shopping",
    "subjectTerms": [
      "再販",
      "再入荷",
      "追加販売",
      "再販売"
    ],
    "actionTerms": [],
    "example": "人気商品の再入荷をお知らせします"
  },
  {
    "id": "sale",
    "title": "セール・クーポン情報",
    "explanation": "値下げ、割引コード、ポイント還元",
    "group": "shopping",
    "subjectTerms": [
      "セール",
      "クーポン",
      "値下げ",
      "割引",
      "ポイント還元"
    ],
    "actionTerms": [
      "開催",
      "配布",
      "開始",
      "実施",
      "発行",
      "利用",
      "進呈",
      "プレゼント"
    ],
    "example": "期間限定セールを開催します"
  },
  {
    "id": "purchase_bonus",
    "title": "購入特典情報",
    "explanation": "店舗別特典、購入者限定特典、ノベルティ",
    "group": "shopping",
    "subjectTerms": [
      "購入特典",
      "購入者特典",
      "店舗別特典",
      "購入者限定",
      "ノベルティ",
      "先着特典"
    ],
    "actionTerms": [
      "公開",
      "配布",
      "決定",
      "プレゼント",
      "付属",
      "発表",
      "実施",
      "進呈"
    ],
    "example": "店舗別購入特典の内容を公開しました"
  },
  {
    "id": "giveaway",
    "title": "プレゼント・懸賞情報",
    "explanation": "抽選プレゼント、懸賞、フォロー＆リポスト企画",
    "group": "shopping",
    "subjectTerms": [
      "プレゼント",
      "懸賞",
      "フォロー&リポスト",
      "フォロー&rt"
    ],
    "actionTerms": [
      "応募",
      "抽選",
      "当たる",
      "キャンペーン",
      "募集",
      "開催",
      "贈呈"
    ],
    "example": "抽選でグッズが当たるプレゼントキャンペーンを開催します"
  },
  {
    "id": "fanclub",
    "title": "ファンクラブ情報",
    "explanation": "入会受付、会員限定コンテンツや企画",
    "group": "community",
    "subjectTerms": [
      "ファンクラブ",
      "会員限定",
      "fc限定",
      "入会受付"
    ],
    "actionTerms": [
      "受付",
      "公開",
      "更新",
      "開始",
      "募集",
      "開催",
      "決定",
      "配信"
    ],
    "example": "ファンクラブ会員限定コンテンツを公開しました"
  },
  {
    "id": "voting",
    "title": "投票・応援企画",
    "explanation": "人気投票、ランキング投票、リクエスト募集",
    "group": "community",
    "subjectTerms": [
      "投票",
      "リクエスト",
      "応援企画"
    ],
    "actionTerms": [
      "受付",
      "開始",
      "募集",
      "参加",
      "お願い",
      "実施",
      "開催"
    ],
    "example": "人気投票の受付を開始します"
  },
  {
    "id": "recruitment",
    "title": "募集・公募情報",
    "explanation": "オーディション、コンテスト、作品や出演者の募集",
    "group": "community",
    "subjectTerms": [
      "オーディション",
      "コンテスト",
      "作品募集",
      "出演者募集",
      "公募"
    ],
    "actionTerms": [
      "募集",
      "受付",
      "開催",
      "応募",
      "開始",
      "エントリー"
    ],
    "example": "オーディションのエントリー受付を開始します"
  },
  {
    "id": "game_release",
    "title": "ゲーム発売・予約情報",
    "explanation": "ゲーム新作発売、予約、体験版、事前登録",
    "group": "games",
    "subjectTerms": [
      "ゲーム",
      "新作タイトル",
      "体験版",
      "事前登録"
    ],
    "actionTerms": [
      "発売",
      "予約",
      "配信開始",
      "公開",
      "受付",
      "開始",
      "リリース"
    ],
    "example": "新作ゲームの予約受付を開始します"
  },
  {
    "id": "game_event",
    "title": "ゲーム内イベント情報",
    "explanation": "期間限定イベント、ガチャ、ログイン特典",
    "group": "games",
    "subjectTerms": [
      "ゲーム内",
      "ガチャ",
      "ログインボーナス",
      "ログイン特典",
      "ゲームイベント",
      "期間限定イベント"
    ],
    "actionTerms": [
      "開催",
      "開始",
      "登場",
      "配布",
      "実施",
      "更新",
      "追加"
    ],
    "example": "期間限定ガチャが登場します"
  },
  {
    "id": "competition",
    "title": "大会・競技情報",
    "explanation": "eスポーツ大会、試合、観戦や参加の受付",
    "group": "games",
    "subjectTerms": [
      "大会",
      "試合",
      "eスポーツ",
      "esports",
      "観戦"
    ],
    "actionTerms": [
      "開催",
      "受付",
      "参加",
      "募集",
      "決定",
      "エントリー",
      "対戦"
    ],
    "example": "eスポーツ大会の参加エントリーを受付中です"
  },
  {
    "id": "service_update",
    "title": "アプリ・サービス情報",
    "explanation": "新サービス、機能公開、先行利用、βテスト",
    "group": "games",
    "subjectTerms": [
      "アプリ",
      "新サービス",
      "新機能",
      "先行利用",
      "βテスト",
      "ベータテスト"
    ],
    "actionTerms": [
      "公開",
      "開始",
      "リリース",
      "募集",
      "提供",
      "受付",
      "追加",
      "アップデート"
    ],
    "example": "アプリの新機能を公開しました"
  },
  {
    "id": "digital_product",
    "title": "デジタル商品情報",
    "explanation": "ダウンロード作品、LINEスタンプ、デジタル特典",
    "group": "shopping",
    "subjectTerms": [
      "ダウンロード作品",
      "lineスタンプ",
      "デジタル特典",
      "デジタル商品",
      "デジタル写真集"
    ],
    "actionTerms": [
      "発売",
      "販売",
      "配信",
      "公開",
      "登場",
      "配布",
      "開始"
    ],
    "example": "新しいLINEスタンプを販売開始しました"
  },
  {
    "id": "reservation",
    "title": "予約・整理券情報",
    "explanation": "来店予約、入場予約、整理券の配布",
    "group": "events",
    "subjectTerms": [
      "来店予約",
      "入場予約",
      "整理券",
      "入店予約"
    ],
    "actionTerms": [
      "受付",
      "配布",
      "開始",
      "予約",
      "発行",
      "申込"
    ],
    "example": "入場整理券の配布を開始します"
  },
  {
    "id": "important_update",
    "title": "重要なお知らせ",
    "explanation": "中止、延期、時間や会場の変更、払い戻し",
    "group": "news",
    "subjectTerms": [
      "開催中止",
      "公演中止",
      "イベント中止",
      "開催延期",
      "公演延期",
      "時間変更",
      "会場変更",
      "払い戻し",
      "払戻",
      "重要なお知らせ",
      "中止",
      "延期",
      "払戻し",
      "会場を変更",
      "時間を変更"
    ],
    "actionTerms": [],
    "example": "公演延期とチケット払い戻しのお知らせ"
  },
  {
    "id": "activity_update",
    "title": "活動に関するお知らせ",
    "explanation": "活動休止や再開、メンバーの加入や卒業",
    "group": "news",
    "subjectTerms": [
      "活動休止",
      "活動再開",
      "新メンバー",
      "メンバー加入",
      "メンバー卒業",
      "卒業のお知らせ",
      "脱退",
      "解散",
      "活動終了",
      "メンバーの加入",
      "メンバーの卒業",
      "卒業を発表",
      "加入のお知らせ"
    ],
    "actionTerms": [],
    "example": "活動再開のお知らせ"
  }
] as const;

export type TweetFilterCategory = (typeof tweetFilterCatalog)[number]['id'];
export const tweetFilterCategories: readonly TweetFilterCategory[] = tweetFilterCatalog.map((category) => category.id);
