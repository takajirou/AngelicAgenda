import SwiftUI

struct TweetListView: View {
    @EnvironmentObject private var authentication: AuthenticationViewModel
    @ObservedObject var viewModel: TweetListViewModel
    let session: AppSession
    @State private var pendingDestructiveAction: DestructiveAction?
    @State private var isFilterSettingsPresented = false

    var body: some View {
        NavigationStack {
            Group {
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
                } else if viewModel.tweets.isEmpty {
                    ContentUnavailableView {
                        Label("告知はまだありません", systemImage: "bell.badge")
                    } description: {
                        Text("Xから受信したポストがここに表示されます")
                    } actions: {
                        Button("再読み込み") {
                            Task { await load() }
                        }
                    }
                } else {
                    List(viewModel.tweets) { tweet in
                        TweetContentRow(tweet: tweet)
                    }
                    .listStyle(.plain)
                    .refreshable {
                        await load()
                    }
                }
            }
            .navigationTitle("告知")
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) {
                    Button {
                        isFilterSettingsPresented = true
                    } label: {
                        Image(systemName: "line.3.horizontal.decrease.circle")
                    }
                    .accessibilityLabel("告知の絞り込み")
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
                        viewModel.reset()
                        switch action {
                        case .disconnectX: await authentication.disconnectX()
                        case .deleteAccount: await authentication.deleteAccount()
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

    private func load() async {
        await viewModel.load(
            serverURL: AngelicServerConfiguration.baseURL,
            authToken: session.token
        )
        if viewModel.requiresAuthentication {
            authentication.invalidateSession()
        }
    }
}

private enum DestructiveAction {
    case disconnectX
    case deleteAccount

    var title: String {
        switch self {
        case .disconnectX: "X連携を解除しますか？"
        case .deleteAccount: "アカウントを削除しますか？"
        }
    }

    var buttonTitle: String {
        switch self {
        case .disconnectX: "X連携を解除"
        case .deleteAccount: "完全に削除"
        }
    }

    var message: String {
        switch self {
        case .disconnectX: "通知の受信を停止し、保存したX接続情報を削除します。"
        case .deleteAccount: "X連携、保存したポスト、ログイン情報を削除します。この操作は取り消せません。"
        }
    }
}

struct TweetContentRow: View {
    let tweet: TweetContent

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

private struct ProfileImage: View {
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
