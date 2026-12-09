import SwiftUI

struct TweetFilterCategorySections: View {
    @Binding var selectedCategories: Set<TweetFilterCategory>

    var body: some View {
        Section {
            Text("\(selectedCategories.count)種類を選択中")
                .foregroundStyle(.secondary)
            Button("すべて選択") {
                selectedCategories = Set(TweetFilterCategory.allCases)
            }
            .disabled(selectedCategories.count == TweetFilterCategory.allCases.count)
            Button("選択をクリア") {
                selectedCategories.removeAll()
            }
            .disabled(selectedCategories.isEmpty)
        } footer: {
            Text("複数選択できます。選んだ種類のいずれかに当てはまる告知を表示します。保存するには1種類以上選んでください。")
        }
        ForEach(TweetFilterGroup.allCases) { group in
            Section(group.title) {
                ForEach(group.categories) { category in
                    Toggle(isOn: Binding(
                        get: { selectedCategories.contains(category) },
                        set: { selected in
                            if selected {
                                selectedCategories.insert(category)
                            } else if selectedCategories.count > 1 {
                                selectedCategories.remove(category)
                            }
                        }
                    )) {
                        VStack(alignment: .leading, spacing: 4) {
                            Text(category.title)
                            Text(category.explanation)
                                .font(.caption)
                                .foregroundStyle(.secondary)
                        }
                    }
                    .disabled(selectedCategories.count == 1 && selectedCategories.contains(category))
                }
            }
        }
    }
}
