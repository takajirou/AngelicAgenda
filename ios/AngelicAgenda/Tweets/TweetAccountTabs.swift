import SwiftUI

struct TweetAccountTabs: View {
    let accounts: [TweetFilterAccountSettings]
    let selectedAuthorHandle: String?
    let isUpdating: Bool
    let onSelect: (String?) -> Void
    let onFilter: (TweetFilterAccountSettings, TweetFilterPreset) -> Void
    let onResetFilter: (TweetFilterAccountSettings) -> Void

    var body: some View {
        ScrollViewReader { proxy in
            ScrollView(.horizontal) {
                HStack(alignment: .bottom, spacing: 24) {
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
                    .id("all")

                    ForEach(accounts) { account in
                        accountTab(account)
                            .id("account-\(account.authorHandle.lowercased())")
                    }
                }
                .padding(.horizontal, 16)
            }
            .scrollIndicators(.hidden)
            .fixedSize(horizontal: false, vertical: true)
            .onChange(of: selectedAuthorHandle) { _, handle in
                withAnimation {
                    proxy.scrollTo(handle.map { "account-\($0)" } ?? "all", anchor: .center)
                }
            }
        }
        .buttonStyle(.plain)
        .foregroundStyle(.primary)
        .background(Color(.systemBackground))
        .overlay(alignment: .bottom) { Divider() }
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

            Menu {
                Section("\(account.authorDisplayName)の絞り込み") {
                    ForEach(TweetFilterPreset.allCases) { preset in
                        Button {
                            onFilter(account, preset)
                        } label: {
                            if preset.matches(account) {
                                Label(preset.title, systemImage: "checkmark")
                            } else {
                                Text(preset.title)
                            }
                        }
                    }
                }
                if account.isOverridden {
                    Button("既定の設定に戻す") { onResetFilter(account) }
                }
                Text("告知の絞り込みでは、本文に日付がある投稿を表示します")
            } label: {
                Image(systemName: "triangle.fill")
                    .font(.system(size: 12))
                    .rotationEffect(.degrees(180))
                    .foregroundStyle(.secondary)
                    .frame(minWidth: 44, minHeight: 56)
                    .contentShape(Rectangle())
            }
            .disabled(isUpdating)
            .accessibilityLabel("\(account.authorDisplayName)の絞り込み")
            .accessibilityValue(TweetFilterPreset.allCases.first { $0.matches(account) }?.title ?? "")
            .accessibilityIdentifier("account-filter-\(account.authorHandle.lowercased())")
        }
        .padding(.bottom, 10)
        .overlay(alignment: .bottom) { underline(isSelected: isSelected) }
    }

    private func underline(isSelected: Bool) -> some View {
        Rectangle()
            .fill(isSelected ? Color.primary : Color.clear)
            .frame(height: 3)
            .accessibilityHidden(true)
    }
}
