import SwiftUI

struct TweetAccountTabs: View {
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @Namespace private var selectionNamespace
    @State private var scrollPosition: String?

    let accounts: [TweetFilterAccountSettings]
    let selectedAuthorHandle: String?
    let isUpdating: Bool
    let onSelect: (String?) -> Void
    let onFilter: (TweetFilterAccountSettings, TweetFilterSettings) -> Void
    let onEditFilter: (TweetFilterAccountSettings) -> Void
    let onResetFilter: (TweetFilterAccountSettings) -> Void

    var body: some View {
        ScrollView(.horizontal) {
            HStack(alignment: .bottom, spacing: 24) {
                ForEach(tabItems) { item in
                    if let account = item.account {
                        accountTab(account)
                    } else {
                        allAccountsTab
                    }
                }
            }
            .padding(.horizontal, 16)
            .animation(selectionAnimation, value: selectedAuthorHandle)
            .scrollTargetLayout()
        }
        .scrollIndicators(.hidden)
        .scrollPosition(id: $scrollPosition, anchor: .center)
        .fixedSize(horizontal: false, vertical: true)
        .onChange(of: selectedAuthorHandle, initial: true) { _, _ in
            centerSelectedAccount()
        }
        .onChange(of: accounts.map(\.authorHandle)) { _, _ in
            centerSelectedAccount()
        }
        .buttonStyle(.plain)
        .foregroundStyle(.primary)
        .background(Color(.systemBackground))
        .overlay(alignment: .bottom) { Divider() }
    }

    // スクロール先には、後付けの.id()ではなくForEach自体のIDを使う。
    private var tabItems: [AccountTabItem] {
        [AccountTabItem(id: tabID(for: nil), account: nil)] + accounts.map {
            AccountTabItem(id: tabID(for: $0.authorHandle), account: $0)
        }
    }

    private var allAccountsTab: some View {
        Button {
            onSelect(nil)
        } label: {
            Text("全て")
                .font(.headline)
                .padding(.horizontal, 8)
                .frame(minHeight: 56)
                .padding(.bottom, 10)
                .overlay(alignment: .bottom) {
                    underline(isSelected: selectedAuthorHandle == nil)
                }
        }
        .accessibilityAddTraits(selectedAuthorHandle == nil ? .isSelected : [])
        .accessibilityIdentifier("account-tab-all")
    }

    private func accountTab(_ account: TweetFilterAccountSettings) -> some View {
        let isSelected = selectedAuthorHandle == account.authorHandle.lowercased()
        return HStack(spacing: 0) {
            Button {
                onSelect(account.authorHandle)
            } label: {
                HStack(spacing: 10) {
                    ProfileImage(url: account.profileImageUrl)
                    Text(account.authorDisplayName)
                        .font(.headline)
                        .fixedSize()
                }
                .frame(minHeight: 56)
                .contentShape(Rectangle())
            }
            .accessibilityLabel("\(account.authorDisplayName)、@\(account.authorHandle)")
            .accessibilityAddTraits(isSelected ? .isSelected : [])
            .accessibilityIdentifier("account-tab-\(account.authorHandle.lowercased())")

            filterMenu(for: account)
                .disabled(isUpdating)
                .accessibilityLabel("\(account.authorDisplayName)の絞り込み")
                .accessibilityValue(account.isRecommended ? "おすすめ・\(account.summary)" : account.summary)
                .accessibilityIdentifier("account-filter-\(account.authorHandle.lowercased())")
        }
        .padding(.bottom, 10)
        .overlay(alignment: .bottom) { underline(isSelected: isSelected) }
    }

    private func filterMenu(for account: TweetFilterAccountSettings) -> some View {
        Menu {
            Section(account.isRecommended ? "おすすめ・\(account.summary)" : "\(account.authorDisplayName)の絞り込み") {
                Button("すべてのポスト") {
                    onFilter(account, TweetFilterSettings(
                        filteringEnabled: false, categories: account.categories, requireDate: account.requireDate
                    ))
                }
                Button("告知をすべて選択") {
                    onFilter(account, TweetFilterSettings(
                        filteringEnabled: true, categories: TweetFilterCategory.allCases, requireDate: account.requireDate
                    ))
                }
            }
            ForEach(TweetFilterGroup.allCases) { group in
                Menu(group.title) {
                    ForEach(group.categories) { category in
                        Toggle(category.title, isOn: Binding(
                            get: { account.filteringEnabled && account.categories.contains(category) },
                            set: { onFilter(account, account.selecting(category, selected: $0)) }
                        ))
                        .menuActionDismissBehavior(.disabled)
                        .disabled(account.filteringEnabled && account.categories.count == 1 && account.categories.contains(category))
                    }
                }
            }
            Toggle("本文に日付がある告知だけ", isOn: Binding(
                get: { account.requireDate },
                set: { value in
                    onFilter(account, TweetFilterSettings(
                        filteringEnabled: account.filteringEnabled, categories: account.categories, requireDate: value
                    ))
                }
            ))
            .menuActionDismissBehavior(.disabled)
            Button("まとめて選択・編集") { onEditFilter(account) }
            if account.isOverridden {
                Button("既定の設定に戻す") { onResetFilter(account) }
            }
        } label: {
            Image(systemName: "triangle.fill")
                .font(.system(size: 12))
                .rotationEffect(.degrees(180))
                .foregroundStyle(.secondary)
                .frame(minWidth: 44, minHeight: 56)
                .contentShape(Rectangle())
        }
    }

    private func tabID(for authorHandle: String?) -> String {
        authorHandle.map { "account-\($0.lowercased())" } ?? "all"
    }

    private func centerSelectedAccount() {
        withAnimation(selectionAnimation) {
            scrollPosition = tabID(for: selectedAuthorHandle)
        }
    }

    private var selectionAnimation: Animation? {
        reduceMotion ? nil : .spring(response: 0.32, dampingFraction: 0.9)
    }

    @ViewBuilder
    private func underline(isSelected: Bool) -> some View {
        if isSelected {
            Rectangle()
                .fill(Color.primary)
                .frame(height: 3)
                .matchedGeometryEffect(id: "selected-account-underline", in: selectionNamespace)
                .accessibilityHidden(true)
        }
    }
}

private struct AccountTabItem: Identifiable {
    let id: String
    let account: TweetFilterAccountSettings?
}
