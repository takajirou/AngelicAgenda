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
                    Text("アカウント別の設定がない発信元には、この設定を使います。")
                }

                Section("既定で表示する告知") {
                    ForEach(TweetFilterCategory.allCases) { category in
                        Toggle(
                            isOn: Binding(
                                get: { viewModel.selectedCategories.contains(category) },
                                set: { viewModel.setSelected(category, selected: $0) }
                            )
                        ) {
                            VStack(alignment: .leading, spacing: 4) {
                                Text(category.title)
                                Text(category.explanation)
                                    .font(.caption)
                                    .foregroundStyle(.secondary)
                            }
                        }
                        .disabled(
                            viewModel.selectedCategories.count == 1
                                && viewModel.selectedCategories.contains(category)
                        )
                    }
                }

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
                    Text("絞り込みを有効にすると、選んだ種類の告知のうち、本文に日付や受付期間がある投稿だけを表示します。日付が画像やリンク先にしかない投稿は対象になりません。")
                        .font(.footnote)
                        .foregroundStyle(.secondary)
                }
            }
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

private struct TweetFilterAccountSettingsView: View {
    @Environment(\.dismiss) private var dismiss
    @ObservedObject var viewModel: TweetFilterSettingsViewModel
    let account: TweetFilterAccountSettings
    let session: AppSession
    let onSaved: () -> Void
    @State private var filteringEnabled: Bool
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
        _selectedCategories = State(initialValue: Set(account.categories))
    }

    var body: some View {
        Form {
            Section {
                TweetFilterAccountRow(account: account)
                Toggle("このアカウントを絞り込む", isOn: $filteringEnabled)
            } footer: {
                Text("有効の場合は、選んだ種類の告知のうち本文に日付や受付期間がある投稿だけを表示します。無効の場合は、受信したすべてのポストを表示します。")
            }

            Section("表示する告知") {
                ForEach(TweetFilterCategory.allCases) { category in
                    Toggle(
                        isOn: Binding(
                            get: { selectedCategories.contains(category) },
                            set: { setSelected(category, selected: $0) }
                        )
                    ) {
                        VStack(alignment: .leading, spacing: 4) {
                            Text(category.title)
                            Text(category.explanation)
                                .font(.caption)
                                .foregroundStyle(.secondary)
                        }
                    }
                    .disabled(
                        selectedCategories.count == 1
                            && selectedCategories.contains(category)
                    )
                }
            }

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
                    Text("このアカウントの個別設定を削除し、全体の既定設定を使います。")
                }
            }
        }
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
    }

    private func setSelected(_ category: TweetFilterCategory, selected: Bool) {
        if selected {
            selectedCategories.insert(category)
        } else if selectedCategories.count > 1 {
            selectedCategories.remove(category)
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
        guard account.filteringEnabled else {
            return account.isOverridden ? "個別設定・すべて表示" : "既定の設定を使用"
        }
        let categoryNames = account.categories.map(\.title).joined(separator: "・")
        return account.isOverridden ? "個別設定・\(categoryNames)" : "既定・\(categoryNames)"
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
