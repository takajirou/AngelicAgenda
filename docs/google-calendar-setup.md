# Googleカレンダー連携

告知カードの「Googleカレンダーに登録」を押すと、本人のメインカレンダーに予定を作成する。初回だけシステムのGoogle認証画面を開き、次回からバックエンドが保存した接続情報で登録する。GoogleのアクセストークンやクライアントシークレットはiOSへ返さない。

## Google Cloudの設定

1. Google Cloudでプロジェクトを選び、Google Calendar APIを有効にする。
2. Google Auth Platformの同意画面を設定する。開発中は利用するGoogleアカウントをテストユーザーに登録する。公開時にはGoogleの公開・審査要件を確認する。
3. OAuthクライアントを**ウェブ アプリケーション**として作成する。認証コードの交換とトークン更新はサーバーで行うため、iOSクライアントではない。
4. 承認済みリダイレクトURIに、バックエンドのHTTPS URLを完全一致で登録する。既定のサーバーなら `https://agenda-api.takajirou.app/integrations/google-calendar/callback`。この経路をプロキシやCloudflare Accessの対話ログインで遮らない。
5. 次の値をバックエンドに設定して再起動する。シークレットをGitやiOSの設定へ含めない。

| 設定名 | 内容 |
| --- | --- |
| `GOOGLE_CALENDAR_CLIENT_ID` | `….apps.googleusercontent.com` |
| `GOOGLE_CALENDAR_CLIENT_SECRET` または `GOOGLE_CALENDAR_CLIENT_SECRET_FILE` | OAuthクライアントシークレットまたはファイルの絶対パス |
| `GOOGLE_CALENDAR_REDIRECT_URI` | 上記のHTTPSコールバックURL |
| `X_SESSION_ENCRYPTION_KEY` または同名の `_FILE` | 既存の暗号鍵。Google用には別用途の鍵を導出する |

初回の同意には `https://www.googleapis.com/auth/calendar.events.owned` を要求する。このスコープは本人所有のカレンダーの予定にアクセスできるため、アプリが作った予定だけの権限ではない。本実装の操作対象は `primary` のみで、予定の一覧取得・更新・削除は行わない。認証はofflineアクセス、state、PKCE S256を使う。[GoogleのOAuth仕様](https://developers.google.com/identity/protocols/oauth2/web-server)、[予定作成APIと権限](https://developers.google.com/workspace/calendar/api/v3/reference/events/insert)を参照。

3つのGoogle設定が揃わない環境では `status.available=false` を返し、通常の告知一覧は利用できる。値の形式が不正な場合は設定エラーとなる。

## 起動方法

開発用Composeはルートの `.env` に任意のGoogle設定を追加し、通常どおり起動する。

GitHub Actionsで本番へ配信する場合は、リポジトリの **Settings → Environments → production → Environment secrets** に `GOOGLE_CALENDAR_CLIENT_ID`、`GOOGLE_CALENDAR_CLIENT_SECRET`、`GOOGLE_CALENDAR_REDIRECT_URI` を登録する。3つすべてを登録すると、デプロイ処理がシークレットファイルの生成と追加Compose設定の選択を行う。一部だけの登録はエラーにする。設定を含むコードを`main`へ反映した後、`Deploy production`を再実行する。ローカル`.env`の編集だけでは本番へ反映されない。

手動で本番Composeを使う場合は `deploy/secrets/google_calendar_client_secret` にシークレットを保存し、環境変数または使用中のenvファイルにIDとリダイレクトURIを設定する。既存の起動コマンドに次の追加ファイルを含める。

```sh
docker compose -f deploy/compose.production.yml -f deploy/compose.google-calendar.yml up -d --build backend
```

k3sでは既存の `angelic-agenda-secrets` とは別に `google-calendar-oauth` Secretを用意する。`deploy/secrets/google_calendar_client_id`、`google_calendar_client_secret`、`google_calendar_redirect_uri` の各ファイルに値だけを保存して実行する。

```sh
kubectl -n angelic-agenda create secret generic google-calendar-oauth \
  --from-file=client_id=deploy/secrets/google_calendar_client_id \
  --from-file=client_secret=deploy/secrets/google_calendar_client_secret \
  --from-file=redirect_uri=deploy/secrets/google_calendar_redirect_uri \
  --dry-run=client -o yaml | kubectl apply -f -
kubectl -n angelic-agenda rollout restart deployment/backend
```

Secretは任意参照なので、未作成でも既存環境は起動する。Composeの追加ファイルやSecret設定だけではコードは配信されないため、変更を含むバックエンドイメージとiOSアプリも配布する。

## 日時抽出と操作

- 解析するのは保存済みの**通知本文**。外部サイトや画像の内容、リンク先の全文を調べる機能は含まない。外部AIへ本文を送信しない。
- アカウント名と本文から、出演者、番組名、イベント名、会場、日程、締切、受付期間を読み取り候補を作る。過去に保存した投稿も一覧取得時に解析する。
- 日本時間を使用する。年の省略・相対日付は通知日時（なければ受信日時）から補完し、必ず確認画面を通す。終了時刻がない場合や日時未確定の告知も入力して登録できる。
- 時刻のない明確な日付は終日、時刻付きの締切はその時刻から1分の予定とする。終日の終了日はGoogle仕様の排他的な翌日を送る。[予定作成の仕様](https://developers.google.com/workspace/calendar/api/guides/create-events)を参照。
- 内容と日程が明確な候補はワンタップ、補完がある候補は「確認してカレンダー登録」。編集画面でタイトル・内容・場所・開始・終了・終日を変更できる。登録時、予定内容と元投稿の本文・URLをGoogleに送ることをカードに表示する。
- Googleの予定IDは利用者・連携ID・投稿・候補から固定生成する。同時操作や応答消失後の再試行でも、同じ候補は新規予定を増やさない。登録済みの予定はGoogleで開いて編集する。
- 再連携時は別アカウントの可能性があるため、以前の登録表示を引き継がない。解除やアプリのアカウント削除でGoogle上の予定は削除しない。

### 具体的な内容の読み取り

予定名は「音楽の時間」のように番組名・イベント名だけを表示し、その下へ「日程：12月25日 19:00〜21:00」を分けて表示する。日程の下に「ジャンル：番組出演情報」などの分類を表示する。出演者と予定の用途は説明欄に残し、Googleの説明欄にもジャンルを記載する。ジャンルが不明な場合は「未分類」とする。本文の「」や『』の中の名前を優先し、ラベルや周辺のキーワードがなくても名前の候補にする。引用だけでイベントの種類が不明な場合や複数の名前がある場合は確認を求める。番組名・イベント名のラベル、かぎ括弧、出演者欄、出演を示す文、会場欄などの記載をルールで読み取る。Googleの説明欄にも抽出した内容と元投稿を残す。タイトル、内容、場所は登録前に編集できる。

本文の出演者記載を優先する。本人の告知と思われる場合にアカウント名から出演者を補完するが、必ず「アカウント名から推定」と表示して確認を求める。会場や出演者の記載がない場合は不明のままにする。番組名・イベント名が不明、または複数の名称があって日程との対応が曖昧な場合も確認対象にする。一般的な表記が対象で、文脈の完全な理解は保証しない。画像やリンク先の取得、外部AIへの送信は行わない。

公演日と申込締切は別の候補として保持する。今回の内容抽出では候補IDを変えないため、すでに登録した候補を別予定として増やさない。登録済み予定のタイトルや説明は自動更新せず、Google側で修正する。

## 保存・エラー時の挙動

接続情報はAES-256-GCMで利用者に結びつけて暗号化し、DBに保存する。期限切れアクセストークンは自動更新する。権限取消時はGoogleの再連携を求め、アプリからはログアウトしない。接続解除でローカル接続情報と登録履歴を削除し、Googleへ失効要求を送る。失効要求に失敗した場合はその旨を表示する。

OAuth stateはハッシュ、PKCE verifierは暗号化して保存する。認証開始から10分で失効し、同じstateは一度しか使えない。新しい認証開始や解除は古い認証処理の保存も無効化する。期限切れflowは次回の認証開始時に削除する。プロキシのアクセスログや監視サービスには、コールバックのクエリ（code/state）を記録しない。

接続情報・登録履歴は解除またはアプリアカウント削除まで保持する。暗号鍵を失うと再連携が必要になる。元通知の保持方針は既存と同じで、この機能では本文の複製をDBに追加保存しない。

API仕様は [OpenAPI](../backend/openapi.yaml)、設計判断は [ADR](adr/0002-google-calendar-registration.md) を参照。

## 動作確認

```sh
npm --prefix backend test
npm --prefix backend run test:e2e
TEST_DATABASE_URL='隔離したテストDBのURL' npm --prefix backend run test:postgres
```

iOSは `GoogleCalendarTests` で初回認証後の登録、再認証、取消、通信エラー、日時・コールバック検証を確認する。実アカウントでは初回認証→登録→連打・再試行→Googleで予定確認→解除を確認する。Google Cloud未設定の状態では実Googleへの認証・登録は検証できない。

### 2026-12-10の検証結果

- バックエンド単体178件、HTTP統合34件、隔離PostgreSQLの8件が成功。
- Google連携と投稿クライアントのSwiftテスト16件を、一時Swift PackageでmacOS上から実行して成功。
- iOSのアプリと全テストの `build-for-testing` が成功。lint、OpenAPIの内部参照、Composeとk3sの設定生成も成功。
- Google CloudのOAuth設定は未投入のため、実Googleでの認証・予定登録は未確認。iOSシミュレータのUI実行も未確認であり、上記Swiftテストは画面操作の検証を含まない。

本番デプロイへの受け渡しでは、Google設定あり・なしのCompose生成、ID/URIが不足する3ケースの失敗、既存SecretとGoogle用ファイルのマウントを確認した。ワークフローのYAML読み込みも成功。Windows PowerShellでのスクリプト実行と本番デプロイは未確認。

具体的なイベント内容の拡張では、単体189件・HTTP統合37件・Swift通信と状態管理16件が成功した。番組名・出演者・会場が通知の受信から一覧取得まで保たれること、登録内容の編集、アカウント名による推定時の確認必須化を含む。iOSのテスト用ビルド、lint、バックエンドビルド、OpenAPI内部参照も確認済み。実機のUI操作と実Googleへの登録は未確認で、本番には未反映。

イベント名と日程の表示修正では、旧サーバーの「日程：イベント名」の補正、括弧内の名前の優先、終日・年またぎ・日時未確定の表示を確認する。Googleへ送る開始・終了日時と既存の候補IDは変えない。
