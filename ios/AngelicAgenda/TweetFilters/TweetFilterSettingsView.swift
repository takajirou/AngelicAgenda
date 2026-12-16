import SwiftUI

struct TweetFilterSettingsView: View {
    @Environment(\.dismiss) private var dismiss
    @StateObject private var viewModel = TweetFilterSettingsViewModel()
    let session: AppSession
    let onSaved: () -> Void

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    Toggle("絞り込みを有効にする", isOn: $viewModel.filteringEnabled)
                } footer: {
                    Text("個別設定とおすすめがない発信元には、この設定を使います。おすすめを使う場合も、日付の条件はここで選べます。")
                }

                Section {
                    Toggle("本文に日付がある告知だけ", isOn: $viewModel.requireDate)
                } footer: {
                    Text("オフの場合は、日付が未記載の出演発表や新商品情報も表示します。日付は投稿本文から自動抽出します。")
                }

                TweetFilterCategorySections(selectedCategories: Binding(
                    get: { viewModel.selectedCategories },
                    set: { viewModel.setCategories($0) }
                ))

                Section {
                    if viewModel.accounts.isEmpty {
                        Text("本人の投稿通知を受信すると、ここにアカウントが表示されます")
                            .foregroundStyle(.secondary)
                    } else {
                        ForEach(viewModel.accounts) { account in
                            NavigationLink {
                                TweetFilterAccountSettingsView(
                                    account: account,
                                    viewModel: viewModel,
                                    session: session,
                                    onSaved: onSaved
                                )
                            } label: {
                                TweetFilterAccountRow(account: account)
                            }
                        }
                    }
                } header: {
                    Text("アカウント別の設定")
                } footer: {
                    Text("通知をオンにしているアカウントは、本人の投稿通知を受信すると表示されます。RT先の作者は追加されません。X側で通知をオフにした変更は自動同期されません。")
                }

                Section {
                    Text("種類は自動分類のため誤りを含むことがあります。日付が不明な告知は「日時未確定」として残せます。元のポストも確認してください。")
                        .font(.footnote)
                        .foregroundStyle(.secondary)
                }
            }
            .disabled(viewModel.isLoading || viewModel.isSaving)
            .navigationTitle("告知の絞り込み")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("キャンセル") { dismiss() }
                }
                ToolbarItem(placement: .confirmationAction) {
                    Button("保存") {
                        Task {
                            if await viewModel.save(
                                serverURL: AngelicServerConfiguration.baseURL,
                                authToken: session.token
                            ) {
                                onSaved()
                                dismiss()
                            }
                        }
                    }
                    .disabled(!viewModel.canSave)
                }
            }
            .overlay {
                if viewModel.isLoading || viewModel.isSaving {
                    ProgressView()
                }
            }
            .task {
                await viewModel.load(
                    serverURL: AngelicServerConfiguration.baseURL,
                    authToken: session.token
                )
            }
            .alert(
                "設定を更新できませんでした",
                isPresented: Binding(
                    get: { viewModel.errorMessage != nil },
                    set: { if !$0 { viewModel.clearError() } }
                )
            ) {
                Button("閉じる", role: .cancel) { viewModel.clearError() }
            } message: {
                Text(viewModel.errorMessage ?? "時間をおいて、もう一度お試しください。")
            }
        }
    }
}

struct TweetFilterAccountSettingsView: View {
    @Environment(\.dismiss) private var dismiss
    @ObservedObject var viewModel: TweetFilterSettingsViewModel
    let account: TweetFilterAccountSettings
    let session: AppSession
    let onSaved: () -> Void
    @State private var filteringEnabled: Bool
    @State private var requireDate: Bool
    @State private var selectedCategories: Set<TweetFilterCategory>

    init(
        account: TweetFilterAccountSettings,
        viewModel: TweetFilterSettingsViewModel,
        session: AppSession,
        onSaved: @escaping () -> Void
    ) {
        self.account = account
        self.viewModel = viewModel
        self.session = session
        self.onSaved = onSaved
        _filteringEnabled = State(initialValue: account.filteringEnabled)
        _requireDate = State(initialValue: account.requireDate)
        _selectedCategories = State(initialValue: Set(account.categories))
    }

    var body: some View {
        Form {
            Section {
                TweetFilterAccountRow(account: account)
                Toggle("このアカウントを絞り込む", isOn: $filteringEnabled)
            } footer: {
                Text("選んだ種類のいずれかに一致する告知を表示します。保存した選択は、この発信元を見る利用者向けのおすすめの集計に使います。")
            }

            Section {
                Toggle("本文に日付がある告知だけ", isOn: $requireDate)
            } footer: {
                Text("オフの場合は、日付が未記載の告知も表示します。画像やリンク先の日付は自動抽出できません。")
            }

            TweetFilterCategorySections(selectedCategories: $selectedCategories)

            if account.isOverridden {
                Section {
                    Button("既定の設定に戻す", role: .destructive) {
                        Task {
                            if await viewModel.resetAccount(
                                authorHandle: account.authorHandle,
                                serverURL: AngelicServerConfiguration.baseURL,
                                authToken: session.token
                            ) {
                                onSaved()
                                dismiss()
                            }
                        }
                    }
                } footer: {
                    Text("この発信元の個別設定と選択履歴を削除します。おすすめがあれば適用し、それ以外は全体の既定設定を使います。")
                }
            }
        }
        .disabled(viewModel.isLoading || viewModel.isSaving)
        .navigationTitle("@\(account.authorHandle)")
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            ToolbarItem(placement: .confirmationAction) {
                Button("保存") {
                    Task {
                        if await viewModel.saveAccount(
                            authorHandle: account.authorHandle,
                            filteringEnabled: filteringEnabled,
                            selectedCategories: selectedCategories,
                            requireDate: requireDate,
                            serverURL: AngelicServerConfiguration.baseURL,
                            authToken: session.token
                        ) {
                            onSaved()
                            dismiss()
                        }
                    }
                }
                .disabled(viewModel.isLoading || viewModel.isSaving || selectedCategories.isEmpty)
            }
        }
        .overlay {
            if viewModel.isSaving {
                ProgressView()
            }
        }
        .alert("設定を更新できませんでした", isPresented: Binding(
            get: { viewModel.errorMessage != nil },
            set: { if !$0 { viewModel.clearError() } }
        )) {
            Button("閉じる", role: .cancel) { viewModel.clearError() }
        } message: {
            Text(viewModel.errorMessage ?? "時間をおいて、もう一度お試しください。")
        }
    }
}

private struct TweetFilterAccountRow: View {
    let account: TweetFilterAccountSettings

    var body: some View {
        HStack(spacing: 12) {
            TweetFilterAccountImage(url: account.profileImageUrl)
            VStack(alignment: .leading, spacing: 2) {
                Text(account.authorDisplayName)
                    .lineLimit(1)
                Text("@\(account.authorHandle)")
                    .font(.caption)
                    .foregroundStyle(.secondary)
                    .lineLimit(1)
                Text(summary)
                    .font(.caption2)
                    .foregroundStyle(.secondary)
                    .lineLimit(1)
            }
        }
    }

    private var summary: String {
        if account.isRecommended { return "おすすめ・" + account.summary }
        guard account.filteringEnabled else {
            return account.isOverridden ? "個別設定・すべて表示" : "既定の設定を使用"
        }
        return (account.isOverridden ? "個別設定・" : "既定・") + account.summary
    }
}

private struct TweetFilterAccountImage: View {
    let url: URL?

    var body: some View {
        Group {
            if let url {
                AsyncImage(url: url) { phase in
                    if case .success(let image) = phase {
                        image.resizable().scaledToFill()
                    } else {
                        placeholder
                    }
                }
            } else {
                placeholder
            }
        }
        .frame(width: 40, height: 40)
        .background(Color(.secondarySystemBackground))
        .clipShape(Circle())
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
