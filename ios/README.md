# iOSアプリ

## 利用フロー

1. メールアドレスと12文字以上のパスワードで利用者登録またはログインする
2. XのWeb画面で本人のXアカウントへログインする
3. 検出した`auth_token`と`ct0`だけをHTTPSでサーバーへ一度送信する
4. Cookieを読み取った直後にXのCookieとWebViewデータを端末から削除する
5. `GET /tweets?limit=50`から本人の保存ポストだけを表示する
6. 告知一覧の絞り込みボタンから、既定および発信元アカウント別にライブチケット・グッズ告知の取得設定を変更する

アプリのセッショントークンはKeychainへ保存します。共通シークレットをアプリへ埋め込む方式は使用しません。X Cookie、パスワード、通知本文はログへ出しません。

絞り込み設定は利用者ごとにバックエンドへ保存されます。初期状態は無効で、既存の挙動と同じく受信したすべてのツイートを表示します。アカウント別設定には、通知タグと投稿IDの一致などで本人の投稿通知を確認できた通知元だけを表示し、RT先だけの作者は追加しません。通知をオンにしていても、本人の通知をまだ受信していないアカウントは表示されません。X側で通知をオフにした変更の自動同期には未対応です。不要になった個別設定は既定値へ戻せます。

一覧は起動時に自動取得し、プル更新と空状態からの再読み込みに対応します。アカウントメニューからX連携解除、ログアウト、アカウント削除を実行できます。

絞り込み有効時は、選んだカテゴリの告知のうち、本文に日付・受付期間が含まれる投稿だけを表示します。画像やリンク先だけの日付は対象になりません。カード内ではAPIの`announcementDates`を「締切／開始／期間／日程」として本文の上に表示します。自動抽出であることと元投稿の確認案内を併記し、年・タイムゾーンの補完や期限切れ判定は行いません。「本日」などは投稿時点の表記です。日付のない投稿や旧サーバーから取得した投稿は「日時未確定」と表示します。

## 注意事項

- Xの非公開Web Cookieと画面仕様に依存するため、X側の変更で動作しなくなる可能性があります。
- CookieはXアカウントと同等の機密情報です。画面共有、スクリーンショット、ログ、Issueへ貼り付けないでください。
- サーバーは利用者ごとにAngelic-Angelプロセスを起動するため、利用者数に応じてCPU・メモリ・接続数を監視してください。
- Xおよび関連サービスの規約を確認したうえで配布してください。

## テスト

`TweetContentClientTests`で日程付きレスポンスと旧サーバーのレスポンスを検証します。`AnnouncementDateCardTests`は幅320ptのカードを標準文字とアクセシビリティ文字サイズで描画し、高さの追従を検証して両方の画像をテスト結果へ添付します。

2026-11-30の検証では、通信クライアント・モデルを一時的なSwift Packageへ参照してmacOS上で`TweetContentClientTests`の5件を実行し、すべて成功しました。iOSシミュレータでは通常実行・並列実行無効の両方でアプリのインストール待ちが継続したため中断しています。iOS上の全テスト実行とカード画像の目視確認は未完了です。シミュレータの実行環境を復旧した後、以下の`test`を実行してください。

```bash
xcodebuild \
  -project AngelicAgenda.xcodeproj \
  -scheme AngelicAgenda \
  -sdk iphonesimulator \
  -destination 'generic/platform=iOS Simulator' \
  -derivedDataPath /tmp/AngelicAgendaDerivedData \
  CODE_SIGNING_ALLOWED=NO \
  build-for-testing
```

シミュレータ上で実行する場合は、利用可能な端末名を指定します。

```bash
xcodebuild \
  -project AngelicAgenda.xcodeproj \
  -scheme AngelicAgenda \
  -destination 'platform=iOS Simulator,name=iPhone 18 Pro' \
  -parallel-testing-enabled NO \
  -derivedDataPath /tmp/AngelicAgendaDerivedData \
  CODE_SIGNING_ALLOWED=NO \
  test
```
