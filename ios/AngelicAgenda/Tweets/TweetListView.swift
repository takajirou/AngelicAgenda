import SwiftUI

struct TweetListView: View {
    @EnvironmentObject private var authentication: AuthenticationViewModel
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @ObservedObject var viewModel: TweetListViewModel
    @StateObject private var filterSettings = TweetFilterSettingsViewModel()
    @StateObject private var googleCalendar = GoogleCalendarViewModel()
    let session: AppSession
    @State private var pendingDestructiveAction: DestructiveAction?
    @State private var isFilterSettingsPresented = false
    @State private var editingFilterAccount: TweetFilterAccountSettings?

    var body: some View {
        NavigationStack {
            TabView(selection: selectedAccountPage) {
                accountContent(for: nil)
                    .tag(AccountPage.all)
                ForEach(filterSettings.accounts) { account in
                    accountContent(for: account.authorHandle)
                        .tag(AccountPage.author(account.authorHandle.lowercased()))
                }
            }
            .tabViewStyle(.page(indexDisplayMode: .never))
            .accessibilityIdentifier("account-pages")
            .animation(reduceMotion ? nil : .easeInOut(duration: 0.2), value: viewModel.selectedAuthorHandle)
            .onChange(of: googleCalendar.requiresAuthentication) { _, required in
                if required { authentication.invalidateSession() }
            }
            .onChange(of: filterSettings.accounts.map(\.authorHandle)) { _, handles in
                viewModel.reconcileAccountSelection(authorHandles: handles)
            }
            .safeAreaInset(edge: .top, spacing: 0) {
                VStack(spacing: 0) {
                    TweetAccountTabs(
                        accounts: filterSettings.accounts,
                        selectedAuthorHandle: viewModel.selectedAuthorHandle,
                        isUpdating: filterSettings.isLoading || filterSettings.isSaving || viewModel.isLoading,
                        onSelect: viewModel.selectAccount,
                        onFilter: { account, settings in
                            Task { await applyFilter(settings, to: account) }
                        },
                        onEditFilter: { account in
                            viewModel.selectAccount(account.authorHandle)
                            editingFilterAccount = account
                        },
                        onResetFilter: { account in
                            Task { await resetFilter(for: account) }
                        }
                    )
                    if filterSettings.isSaving {
                        ProgressView("絞り込みを保存しています")
                            .font(.caption)
                            .padding(8)
                    }
                    if let message = googleCalendar.errorMessage {
                        VStack(alignment: .leading, spacing: 8) {
                            Label(message, systemImage: "calendar.badge.exclamationmark")
                            Button("閉じる") { googleCalendar.clearError() }
                        }
                        .font(.caption)
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .padding(12)
                        .background(Color(.secondarySystemBackground))
                    }
                    if let message = filterSettings.errorMessage {
                        VStack(alignment: .leading, spacing: 8) {
                            Label(message, systemImage: "exclamationmark.triangle")
                            Button("設定を再読み込み") {
                                Task { await loadFilterSettings() }
                            }
                        }
                        .font(.caption)
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .padding(12)
                        .background(Color(.secondarySystemBackground))
                    }
                }
            }
            .navigationTitle("告知")
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) {
                    Menu {
                        if googleCalendar.statusErrorMessage != nil {
                            Button("連携状態を再読み込み") { Task { await googleCalendar.load(session: session) } }
                        } else if !googleCalendar.available {
                            Text("Googleカレンダー連携は現在利用できません")
                        } else if googleCalendar.connected {
                            Text("Googleカレンダー連携済み")
                            Button("Googleとの連携を解除", role: .destructive) { pendingDestructiveAction = .disconnectGoogleCalendar }
                        } else {
                            Button("Googleカレンダーを連携") { Task { await googleCalendar.connect(session: session) } }
                        }
                    } label: { Image(systemName: googleCalendar.connected ? "calendar.badge.checkmark" : "calendar.badge.plus") }
                    .accessibilityLabel("Googleカレンダー")
                    .disabled(googleCalendar.isLoading || googleCalendar.isWorking)
                }
                ToolbarItem(placement: .topBarTrailing) {
                    Button {
                        isFilterSettingsPresented = true
                    } label: {
                        Image(systemName: "line.3.horizontal.decrease.circle")
                    }
                    .accessibilityLabel("告知の絞り込み")
                    .disabled(filterSettings.isLoading || filterSettings.isSaving || viewModel.isLoading)
                }
                ToolbarItem(placement: .topBarTrailing) {
                    Menu {
                        Text(session.user.email)
                        Button("X連携を解除", role: .destructive) {
                            pendingDestructiveAction = .disconnectX
                        }
                        Button("ログアウト") {
                            Task {
                                viewModel.reset()
                                await authentication.logout()
                            }
                        }
                        Button("アカウントを削除", role: .destructive) {
                            pendingDestructiveAction = .deleteAccount
                        }
                    } label: {
                        Image(systemName: "person.crop.circle")
                            .accessibilityLabel("アカウント")
                    }
                }
            }
            .sheet(isPresented: $isFilterSettingsPresented) {
                TweetFilterSettingsView(session: session) {
                    Task { await load() }
                }
            }
            .sheet(item: $editingFilterAccount) { account in
                NavigationStack {
                    TweetFilterAccountSettingsView(
                        account: account, viewModel: filterSettings, session: session,
                        onSaved: { Task { await loadTweets() } }
                    )
                    .toolbar {
                        ToolbarItem(placement: .cancellationAction) {
                            Button("キャンセル") { editingFilterAccount = nil }
                        }
                    }
                }
            }
            .task(id: session.token) {
                await load()
            }
            .alert(
                "更新できませんでした",
                isPresented: Binding(
                    get: { !viewModel.tweets.isEmpty && viewModel.errorMessage != nil },
                    set: { if !$0 { viewModel.clearError() } }
                )
            ) {
                Button("閉じる", role: .cancel) { viewModel.clearError() }
            } message: {
                Text(viewModel.errorMessage ?? "時間をおいて、もう一度お試しください。")
            }
            .confirmationDialog(
                pendingDestructiveAction?.title ?? "",
                isPresented: Binding(
                    get: { pendingDestructiveAction != nil },
                    set: { if !$0 { pendingDestructiveAction = nil } }
                ),
                titleVisibility: .visible
            ) {
                Button(pendingDestructiveAction?.buttonTitle ?? "実行", role: .destructive) {
                    let action = pendingDestructiveAction
                    pendingDestructiveAction = nil
                    Task {
                        switch action {
                        case .disconnectX:
                            viewModel.reset()
                            await authentication.disconnectX()
                        case .deleteAccount:
                            viewModel.reset()
                            await authentication.deleteAccount()
                        case .disconnectGoogleCalendar:
                            await googleCalendar.disconnect(session: session)
                        case nil: break
                        }
                    }
                }
                Button("キャンセル", role: .cancel) { pendingDestructiveAction = nil }
            } message: {
                Text(pendingDestructiveAction?.message ?? "")
            }
        }
    }

    private var selectedAccountPage: Binding<AccountPage> {
        Binding(
            get: { viewModel.selectedAuthorHandle.map(AccountPage.author) ?? .all },
            set: { page in
                switch page {
                case .all: viewModel.selectAccount(nil)
                case .author(let handle): viewModel.selectAccount(handle)
                }
            }
        )
    }

    private func accountContent(for authorHandle: String?) -> some View {
        let tweets = viewModel.tweets(forAccount: authorHandle)
        return Group {
            if viewModel.isLoading && viewModel.tweets.isEmpty {
                ProgressView("告知を読み込んでいます")
            } else if let errorMessage = viewModel.errorMessage, viewModel.tweets.isEmpty {
                ContentUnavailableView {
                    Label("告知を取得できません", systemImage: "exclamationmark.triangle")
                } description: {
                    Text(errorMessage)
                } actions: {
                    Button("再試行") {
                        Task { await load() }
                    }
                }
            } else if tweets.isEmpty {
                ContentUnavailableView {
                    Label("告知はまだありません", systemImage: "bell.badge")
                } description: {
                    Text(authorHandle == nil
                         ? "Xから受信したポストがここに表示されます"
                         : "このアカウントの告知はまだありません。三角ボタンから絞り込みを変更できます。")
                } actions: {
                    Button("再読み込み") {
                        Task { await load() }
                    }
                }
            } else {
                List(tweets) { tweet in
                    TweetContentRow(tweet: tweet, googleCalendar: googleCalendar, session: session)
                }
                .listStyle(.plain)
                .refreshable {
                    await load()
                }
            }
        }
    }

    private func load() async {
        guard !filterSettings.isSaving else { return }
        async let tweets: () = loadTweets()
        async let settings: () = loadFilterSettings()
        async let calendar: () = googleCalendar.load(session: session)
        _ = await (tweets, settings, calendar)
        if googleCalendar.requiresAuthentication { authentication.invalidateSession() }
    }

    private func loadFilterSettings() async {
        await filterSettings.load(
            serverURL: AngelicServerConfiguration.baseURL,
            authToken: session.token
        )
    }

    private func applyFilter(_ settings: TweetFilterSettings, to account: TweetFilterAccountSettings) async {
        viewModel.selectAccount(account.authorHandle)
        let saved = await filterSettings.saveAccount(
            authorHandle: account.authorHandle,
            filteringEnabled: settings.filteringEnabled,
            selectedCategories: Set(settings.categories),
            requireDate: settings.requireDate,
            serverURL: AngelicServerConfiguration.baseURL,
            authToken: session.token
        )
        if saved { await loadTweets() }
    }

    private func resetFilter(for account: TweetFilterAccountSettings) async {
        viewModel.selectAccount(account.authorHandle)
        let saved = await filterSettings.resetAccount(
            authorHandle: account.authorHandle,
            serverURL: AngelicServerConfiguration.baseURL,
            authToken: session.token
        )
        if saved { await loadTweets() }
    }

    private func loadTweets() async {
        await viewModel.load(
            serverURL: AngelicServerConfiguration.baseURL,
            authToken: session.token
        )
        if viewModel.requiresAuthentication {
            authentication.invalidateSession()
        }
    }
}

private enum AccountPage: Hashable {
    case all
    case author(String)
}

private enum DestructiveAction {
    case disconnectX
    case deleteAccount
    case disconnectGoogleCalendar

    var title: String {
        switch self {
        case .disconnectGoogleCalendar: "Googleカレンダーとの連携を解除しますか？"
        case .disconnectX: "X連携を解除しますか？"
        case .deleteAccount: "アカウントを削除しますか？"
        }
    }

    var buttonTitle: String {
        switch self {
        case .disconnectGoogleCalendar: "Googleとの連携を解除"
        case .disconnectX: "X連携を解除"
        case .deleteAccount: "完全に削除"
        }
    }

    var message: String {
        switch self {
        case .disconnectGoogleCalendar: "保存したGoogle接続情報を削除します。登録した予定はGoogleカレンダーに残ります。"
        case .disconnectX: "通知の受信を停止し、保存したX接続情報を削除します。"
        case .deleteAccount: "X連携、保存したポスト、ログイン情報を削除します。この操作は取り消せません。"
        }
    }
}

struct TweetContentRow: View {
    let tweet: TweetContent
    var googleCalendar: GoogleCalendarViewModel? = nil
    var session: AppSession? = nil

    var body: some View {
        HStack(alignment: .top, spacing: 12) {
            ProfileImage(url: tweet.profileImageUrl)

            VStack(alignment: .leading, spacing: 10) {
                HStack(alignment: .firstTextBaseline) {
                    Text(tweet.authorDisplayName)
                        .font(.headline)
                    if let authorHandle = tweet.authorHandle {
                        Text("@\(authorHandle)")
                            .font(.subheadline)
                            .foregroundStyle(.secondary)
                            .lineLimit(1)
                    }
                    Spacer(minLength: 0)
                }

                if let dates = tweet.announcementDates, !dates.isEmpty {
                    VStack(alignment: .leading, spacing: 8) {
                        Label("日程（自動抽出）", systemImage: "calendar")
                            .font(.caption)
                            .foregroundStyle(.secondary)
                        ForEach(dates) { date in
                            VStack(alignment: .leading, spacing: 2) {
                                Text(date.kind.title)
                                    .font(.caption.weight(.semibold))
                                    .foregroundStyle(.secondary)
                                Text(date.text)
                                    .font(.subheadline.weight(.semibold))
                                    .fixedSize(horizontal: false, vertical: true)
                                    .textSelection(.enabled)
                            }
                            .accessibilityElement(children: .combine)
                        }
                        Text("投稿時点の表記です。日時は元のポストで確認してください")
                            .font(.caption2)
                            .foregroundStyle(.secondary)
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .padding(12)
                    .background(Color(.secondarySystemBackground), in: RoundedRectangle(cornerRadius: 12))
                } else {
                    Label("日時未確定", systemImage: "calendar.badge.questionmark")
                        .font(.caption)
                        .foregroundStyle(.secondary)
                }

                Text(tweet.text)
                    .font(.body)
                    .textSelection(.enabled)

                if let googleCalendar, let session {
                    CalendarEventActionsView(tweet: tweet, viewModel: googleCalendar, session: session)
                }

                HStack {
                    Text(tweet.receivedAt.formatted(date: .abbreviated, time: .shortened))
                        .font(.caption)
                        .foregroundStyle(.secondary)
                    Spacer()
                    Link("元のポストを開く", destination: tweet.originalUrl)
                        .font(.caption.weight(.semibold))
                }
            }
        }
        .padding(.vertical, 6)
    }
}

struct ProfileImage: View {
    let url: URL?

    var body: some View {
        Group {
            if let url {
                AsyncImage(url: url) { phase in
                    switch phase {
                    case .success(let image):
                        image
                            .resizable()
                            .scaledToFill()
                    case .empty:
                        ProgressView()
                            .controlSize(.small)
                    case .failure:
                        placeholder
                    @unknown default:
                        placeholder
                    }
                }
            } else {
                placeholder
            }
        }
        .frame(width: 44, height: 44)
        .background(Color(.secondarySystemBackground))
        .clipShape(Circle())
        .overlay {
            Circle()
                .stroke(Color(.separator), lineWidth: 0.5)
        }
        .accessibilityHidden(true)
    }

    private var placeholder: some View {
        Image(systemName: "person.crop.circle.fill")
            .resizable()
            .scaledToFit()
            .foregroundStyle(.tertiary)
            .padding(4)
    }
}
