# AngelicAgenda API

NestJS、PostgreSQL、Angelic-Angelを組み合わせたマルチユーザーAPIです。利用者ごとに認証、Xセッション、通知リスナー、保存ポストを分離します。

## セキュリティモデル

- アプリ利用者はメールアドレスと12文字以上のパスワードで登録・ログインする
- パスワードはランダムsalt、サーバー専用pepper、scryptで一方向ハッシュ化する
- API認証には30日で失効するランダムなBearerトークンを使い、DBにはHMACハッシュだけを保存する
- X CookieとPush登録情報を含む設定はAES-256-GCMで暗号化してPostgreSQLへ保存する
- 復号した設定は実行中だけtmpfsへ権限`0600`で配置し、ログへ出さない
- Angelic-Angelを利用者ごとに1プロセス起動し、署名付き内部Webhookで利用者を特定する
- 投稿は`user_id`と投稿IDの組で重複排除し、本人のBearerトークンでのみ取得できる
- X連携解除とアカウント削除で、リスナー・暗号化設定・利用者データを削除する

## 必須環境変数

| 変数 | 内容 |
| --- | --- |
| `DATABASE_URL` | PostgreSQL接続URL |
| `AUTH_PEPPER`または`AUTH_PEPPER_FILE` | 32文字以上の認証用秘密値 |
| `X_SESSION_ENCRYPTION_KEY`または`X_SESSION_ENCRYPTION_KEY_FILE` | 32バイトを表す64桁の16進数 |
| `ANGELIC_ANGEL_BINARY_PATH` | Angelic-Angel実行ファイルの絶対パス |
| `ANGELIC_ANGEL_CONFIG_DIRECTORY` | 復号した実行時設定を置くtmpfs上の絶対パス |
| `WEBHOOK_BASE_URL` | `http://127.0.0.1:3000/webhooks/x/` |
| `MAX_ACTIVE_X_SESSIONS` | 同時に保持する利用者別Xセッション数。既定値20 |

## APIフロー

1. `POST /auth/register`または`POST /auth/login`でアプリセッションを取得する
2. Bearerトークン付きで`POST /integrations/angelic-angel/session`を呼び、本人のX Cookieを登録する
3. Angelic-Angelが`data.type`が`tweet`の通知だけを`POST /webhooks/x/{userId}/{signature}`へ転送する
4. `GET /tweets?limit=50`で本人の保存ポストだけを取得する
5. `PUT /tweet-filter-settings`で既定の絞り込みを設定し、`GET /tweet-filter-settings/accounts`から発信元ごとの設定を管理する
6. `DELETE /integrations/angelic-angel/session`でX連携を解除する
7. `DELETE /auth/account`でアカウントと関連データを削除する

詳細な入出力は[`openapi.yaml`](./openapi.yaml)を参照してください。

## 開発コマンド

```bash
npm ci
npm run lint
npm test
npm run test:e2e
npm run build
```

## 開発用DB管理画面

開発用Docker Composeには[pgweb](https://github.com/sosedoff/pgweb)を含めています。プロジェクトルートで起動し、ブラウザから`http://localhost:8081`を開くとPostgreSQLのテーブルとデータを確認・編集できます。

```bash
docker compose up --build --detach
```

pgwebはCompose内のPostgreSQLへ自動接続するため、接続情報の入力は不要です。開発環境では外部から管理画面へアクセスできないよう、ホスト側の`127.0.0.1`だけに公開しています。本番環境はホストのポートへ公開せず、認証付きのCloudflare Tunnel経由でのみアクセスできます。

管理画面を止める場合は、次を実行します。

```bash
docker compose stop pgweb
```

Dockerイメージは[sh1ma/Angelic-Angel](https://github.com/sh1ma/Angelic-Angel)を固定コミットからビルドします。ライセンス本文はイメージ内の`/usr/share/doc/angelic-angel/LICENSE`へ含めています。

X Web Pushのうち、ツイート以外（メンションなど）の通知はAngelic-Angel内で破棄します。受信境界での防御として、Webhook側でも`data.type === "tweet"`を再検証し、条件を満たさないデータは保存しません。

## ツイートの絞り込み

既存のライブチケット・グッズに加え、番組出演、イベント、生配信、作品公開、再入荷、重要なお知らせなど29種類を追加した計31種類に対応します。複数選択はOR条件で、選んだ種類のいずれかに一致する告知を表示します。全アカウント共通の既定設定と、直接通知を確認できた発信元ごとの個別設定を保存できます。個別設定がない場合は発信元別のおすすめを適用し、おすすめがない場合は全体の既定設定を使います。日付条件には本人の設定が適用されます。

手動で保存した絞り込みの変更を利用者・発信元ごとに直近20件保持します。各利用者の履歴の過半数で有効だった種類に1票を割り当てます。履歴のない旧版の個別設定は現在の選択1回分として扱います。直接通知を確認済みで個別設定を保存した人が3人以上いる発信元について、その過半数が支持する種類をすべておすすめにします。「すべてのポスト」は各種類への支持を0として数えます。おすすめの自動適用や一覧の閲覧は履歴に加えません。個別設定のリセットと利用者の削除で該当履歴も削除します。APIが返すのは適用結果で、他の利用者の選択履歴やIDは返しません。

有効な投稿通知は現在の表示設定にかかわらず保存し、`GET /tweets`で絞り込みます。後から種類や日付条件を変えても、受信済みデータを確認できます。旧バージョンで受信時に破棄された通知は復元できません。

`requireDate`を`false`にすると、日付が未記載の出演発表やイベント情報も対象になります。`true`の場合は投稿本文から有効な日付表現を抽出できる告知だけを表示します。発信元名やURL内だけの日付は条件を満たしません。既存DBの設定とフィールドを省略した旧クライアントの保存は`true`を維持し、新規利用者の既定設定は`filteringEnabled: false`、全31種類、`requireDate: false`です。

```json
{
  "filteringEnabled": true,
  "categories": ["media_appearance", "event", "livestream"],
  "requireDate": false
}
```

分類は本文と発信元名の対象語、本文の告知語を使うルールベースです。URLは判定対象から除き、通常投稿への誤反応を抑えます。中止・延期など明示的な語は単独でも分類します。完全な分類精度は保証せず、元投稿を確認できる状態を維持します。

種類のID・表示名・グループ・分類語・サンプルの原本は[`shared/tweet-filter-categories.json`](../shared/tweet-filter-categories.json)です。変更後は以下でTypeScript、Swift、OpenAPIの列挙値を同期します。生成済みファイルも同時にコミットしてください。

```bash
npm run generate:filters
npm run check:filters
```

サーバー起動時のトランザクションで、既存の2種類制限を全31種類へ拡張し、日付条件の列を追加します。旧設定・通知は削除しません。移行は再実行可能で、隔離DBのPostgreSQLテストで旧制約からの移行と値の保持を検証しています。新カテゴリを理解するiOS版とバックエンドを合わせて更新してください。

`announcementDates`として本文の日付部分をAPIへ追加し、一覧取得とWebhook応答で同じ抽出処理を使います。日付の用途は前後の語句から`deadline`（締切）、`start`（開始）、`period`（期間）、`date`（用途未確定の日程）に推定します。公演日などを無条件に締切とみなすことはありません。元の本文を保持し、取得時に再計算するため、DB移行なしで保存済み投稿にも反映されます。

例：`グッズ予約は12月7日(月) 23:59まで` → `[{"text":"12月7日(月) 23:59","kind":"deadline"}]`。`受付期間：12/1 10:00〜12/7 23:59`は期間全体を抜粋します。

対応表記は`12月7日`、`2026年12月7日`、`12/7`、`2026/12/7`、`12.7`、`2026-12-07`、`本日`・`今日`・`明日`・`明後日`と、それに続く曜日・時刻です。全角数字、`12月1日〜7日`の月省略期間にも対応します。不正な月日・時刻は抽出しません。年やタイムゾーン、相対日付の絶対日時は推測しません。用途判定も自動推定なので、アプリでは元投稿への導線と確認案内を表示します。

画像・リンク先だけの日付、月だけの表記、曜日だけの表記などは対象外です。開始日・公演日だけでも日付条件は満たします。日付があることと、締切を特定できることは区別します。期限切れかどうかの自動判定は行いません。現行の一覧処理は、絞り込み有効時に直近100件を候補にするため、それより古い投稿を検索する機能はありません。

分類規則は`TweetClassifierService`へ分離しており、誤判定の事例を単体テストへ追加しながら改善できます。外部AIへ本文を送信しないため、MVPでは通信障害や外部サービスへのデータ送信は発生しません。

Xプロフィールアイコンは取得から180日間キャッシュし、期限到達後の通知受信時にX APIから更新します。更新に失敗した場合は、保存済みのアイコンを継続利用します。

## アカウント別設定の通知元

投稿URLの作者を無条件に候補へ追加すると、RT先の作者も混ざります。そのため、通知の`type`が`tweet`で、`tag`が`tweet-投稿ID`または`tweet_投稿ID`として投稿URLのIDと一致し、RTのタイトル・本文表現がない場合だけ通知元として登録します。タグがない通知や、上下のタグが食い違う通知は候補に追加しません。明示的な`scribe_target`が`tweet`以外の場合も対象外です。投稿そのものの保存条件は従来どおりで、設定候補の判定とは分離しています。

設定一覧・個別設定の適用は`user_tweet_source_accounts.direct_notification_confirmed = true`のアカウントだけを対象にします。確認前のアカウントへの設定保存は404を返します。一覧表示の絞り込み結果が0件でも、直接通知を確認できた通知元は候補に残ります。

バックエンド起動時に確認フラグを追加し、保存済み通知のタグ・本文を同じ条件で検証して通知元を復元します。RT先だけの候補や証拠不足の候補は非表示にしますが、投稿・旧候補・個別設定を削除しません。以前フィルターで保存されなかった通知は復元できないため、次の直接通知の受信後に候補へ表示されます。初回移行では保存済み通知を走査するため、データ量が多い環境では起動時間に注意してください。処理は再実行しても結果を維持する設計です。

これは受信通知からの確認であり、Xの通知オン一覧そのものの同期ではありません。通知をオンにしても未受信のアカウントは表示されず、X側で後から通知をオフにした変更にも自動追従しません。完全な同期は別の連携設計が必要です。通知の形式は非公開仕様なので、タグ一致を含めて完全なRT判別を保証するものではありません。参考：[Angelic-Angelの受信方式](https://github.com/sh1ma/Angelic-Angel/tree/169a098e2025cc6e41a50fc8d521c483e21d9b6d)、[Web Pushの観測例とRTのタグ差](https://blog.nest.moe/posts/receive-latest-tweets-by-web-push/en)。

通常の単体・HTTP統合テストに加え、通知元の移行・RT除外・設定のユーザー分離、旧カテゴリ制限からの移行と新設定の保存は実際のPostgreSQLでも検証できます。既存データに触れない専用の使い捨てDBを使用してください。

```bash
docker run --detach --rm --name angelic-agenda-source-test \
  --tmpfs /var/lib/postgresql/data:rw \
  -e POSTGRES_USER=notification_test -e POSTGRES_DB=notification_test \
  -e POSTGRES_HOST_AUTH_METHOD=trust -p 127.0.0.1:55432:5432 postgres:17
TEST_DATABASE_URL=postgres://notification_test@127.0.0.1:55432/notification_test npm run test:postgres
docker stop angelic-agenda-source-test
```

## Googleカレンダーへの登録

告知カードから、初回のGoogle認証後にメインカレンダーへ予定を登録できます。日時が曖昧な場合は確認・編集して登録します。OAuth設定、環境変数、デプロイ方法、保存範囲は [Googleカレンダー設定手順](../docs/google-calendar-setup.md) を参照してください。設定がない環境では連携機能のみ無効になります。
