import SwiftUI

struct CalendarEventActionsView: View {
    let tweet: TweetContent
    @ObservedObject var viewModel: GoogleCalendarViewModel
    let session: AppSession
    @State private var editing: CalendarEventCandidate?

    var body: some View {
        if let candidates = tweet.calendarCandidates, viewModel.available {
            VStack(alignment: .leading, spacing: 12) {
                ForEach(candidates) { candidate in
                    VStack(alignment: .leading, spacing: 6) {
                        Text(candidate.displayTitle)
                            .font(.subheadline.weight(.semibold))
                            .fixedSize(horizontal: false, vertical: true)
                        Text(candidate.scheduleText)
                            .font(.subheadline)
                            .fixedSize(horizontal: false, vertical: true)
                        Label("ジャンル：\(candidate.genreTitle)", systemImage: "tag")
                            .font(.caption)
                            .foregroundStyle(.secondary)
                        if let details = candidate.details {
                            Text(details.summary)
                                .font(.caption)
                                .foregroundStyle(.secondary)
                                .fixedSize(horizontal: false, vertical: true)
                        }
                        if !candidate.location.isEmpty {
                            Label("会場：\(candidate.location)", systemImage: "mappin.and.ellipse")
                                .font(.caption)
                                .foregroundStyle(.secondary)
                        }
                        ForEach(candidate.notes.filter { $0 != "日本時間として登録します" }, id: \.self) { note in
                            Text(note).font(.caption).foregroundStyle(.secondary)
                        }
                        if candidate.requiresReview {
                            Label("予定の内容・日時の確認が必要です", systemImage: "pencil.circle")
                                .font(.caption)
                                .foregroundStyle(.secondary)
                        }
                        if let saved = viewModel.registrations["\(tweet.id):\(candidate.id)"] {
                            Link(destination: saved.htmlUrl) {
                                Label("登録済み・Googleカレンダーで開く", systemImage: "calendar.badge.checkmark")
                            }
                        } else {
                            Button {
                                if candidate.requiresReview || candidate.draft == nil {
                                    editing = candidate
                                } else if let draft = candidate.draft {
                                    Task { await viewModel.register(tweetId: tweet.id, draft: draft, session: session) }
                                }
                            } label: {
                                HStack {
                                    if viewModel.busyKey == "\(tweet.id):\(candidate.id)" { ProgressView().controlSize(.small) }
                                    Label(candidate.requiresReview || candidate.draft == nil ? "確認してカレンダー登録" : "Googleカレンダーに登録", systemImage: "calendar.badge.plus")
                                }
                            }
                            .disabled(viewModel.isWorking || viewModel.isLoading)
                            Button("内容を編集") { editing = candidate }
                                .disabled(viewModel.isWorking)
                        }
                    }
                    .font(.caption)
                }
                Text("Googleのメインカレンダーに登録します。初回のみ連携が必要です。登録時に予定の内容と元投稿の本文・URLをGoogleへ送信します。")
                    .font(.caption2)
                    .foregroundStyle(.secondary)
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(12)
            .background(Color(.secondarySystemBackground), in: RoundedRectangle(cornerRadius: 12))
            .buttonStyle(.borderless)
            .sheet(item: $editing) { candidate in
                CalendarEventEditorView(candidate: candidate, tweet: tweet, viewModel: viewModel, session: session)
            }
        }
    }
}

private struct CalendarEventEditorView: View {
    @Environment(\.dismiss) private var dismiss
    let candidate: CalendarEventCandidate
    let tweet: TweetContent
    @ObservedObject var viewModel: GoogleCalendarViewModel
    let session: AppSession
    @State private var title: String
    @State private var start: Date
    @State private var end: Date
    @State private var allDay: Bool
    @State private var location: String
    @State private var details: String
    @State private var confirmed = false

    init(candidate: CalendarEventCandidate, tweet: TweetContent, viewModel: GoogleCalendarViewModel, session: AppSession) {
        self.candidate = candidate
        self.tweet = tweet
        self.viewModel = viewModel
        self.session = session
        _title = State(initialValue: candidate.displayTitle)
        let start = candidate.startAt ?? Date()
        _start = State(initialValue: start)
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = TimeZone(identifier: candidate.timeZone) ?? .current
        let end = candidate.endAt ?? (candidate.allDay ? (calendar.date(byAdding: .day, value: 1, to: start) ?? start) : start.addingTimeInterval(3600))
        _end = State(initialValue: candidate.allDay ? (calendar.date(byAdding: .day, value: -1, to: end) ?? start) : end)
        _allDay = State(initialValue: candidate.allDay)
        _location = State(initialValue: candidate.location)
        _details = State(initialValue: candidate.details?.summary ?? "")
    }

    private var draft: CalendarEventDraft {
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = TimeZone(identifier: candidate.timeZone) ?? .current
        return CalendarEventDraft(
            candidateId: candidate.id, reviewed: confirmed, title: title,
            startAt: allDay ? calendar.startOfDay(for: start) : start,
            endAt: allDay ? (calendar.date(byAdding: .day, value: 1, to: calendar.startOfDay(for: end)) ?? end) : end,
            allDay: allDay, timeZone: candidate.timeZone, location: location, details: details
        )
    }

    var body: some View {
        NavigationStack {
            Form {
                Section("予定の内容") {
                    Label("ジャンル：\(candidate.genreTitle)", systemImage: "tag")
                        .foregroundStyle(.secondary)
                    TextField("タイトル", text: $title)
                    TextField("内容（出演者・番組名・イベント名など）", text: $details, axis: .vertical)
                        .lineLimit(3...10)
                    TextField("場所（任意）", text: $location)
                    Toggle("終日", isOn: $allDay)
                    DatePicker("開始", selection: $start, displayedComponents: allDay ? [.date] : [.date, .hourAndMinute])
                    DatePicker("終了", selection: $end, displayedComponents: allDay ? [.date] : [.date, .hourAndMinute])
                }
                Section("抽出結果の確認") {
                    if !candidate.sourceText.isEmpty { Text(candidate.sourceText) }
                    ForEach(candidate.notes, id: \.self) { note in Text(note).font(.footnote) }
                    Link("元のポストを確認", destination: tweet.originalUrl)
                    Toggle("予定の内容と日時を確認しました", isOn: $confirmed)
                }
                if !draft.isValid {
                    Text("タイトルは200文字、内容は2000文字以内で入力し、終了を開始より後にしてください。期間は366日以内です。")
                        .font(.footnote).foregroundStyle(.secondary)
                }
            }
            .environment(\.timeZone, TimeZone(identifier: candidate.timeZone) ?? .current)
            .disabled(viewModel.isWorking)
            .navigationTitle("カレンダー登録")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("キャンセル") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    Button("登録") {
                        Task {
                            if await viewModel.register(tweetId: tweet.id, draft: draft, session: session) { dismiss() }
                        }
                    }
                    .disabled(!confirmed || !draft.isValid || viewModel.isWorking)
                }
            }
            .alert("登録できませんでした", isPresented: Binding(get: { viewModel.errorMessage != nil }, set: { if !$0 { viewModel.clearError() } })) {
                Button("閉じる", role: .cancel) { viewModel.clearError() }
            } message: { Text(viewModel.errorMessage ?? "もう一度お試しください。") }
        }
    }
}
