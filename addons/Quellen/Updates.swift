import SwiftUI
import UIKit

@objc(MKQuellenEntry)
@MainActor final class QuellenEntry: NSObject {
    @objc static func controller() -> UIViewController {
        UIHostingController(rootView: UpdatesView())
    }
}

private enum Prompt: Identifiable {
    case message(String)
    case confirm(LocalApp, Candidate, URL)

    var id: String {
        switch self {
        case .message(let text): return text
        case .confirm(let app, _, _): return app.id
        }
    }
}

@MainActor private final class UpdateModel: ObservableObject {
    @Published var prompt: Prompt?
    @Published private(set) var apps: [LocalApp]?
    @Published private(set) var ids: [String] = []
    @Published private(set) var feeds: [Feed] = []
    @Published private(set) var checked: Date?
    @Published private(set) var busy = false
    private let choices = Choices()
    private var request: Task<Void, Never>?

    private static func sourceIDs() -> [String] {
        let saved = UserDefaults.standard.stringArray(forKey: "LCAltStoreSourceURLs") ?? []
        var seen = Set<String>()
        return saved.filter { seen.insert($0).inserted }
    }

    private static func visibleApps() -> [LocalApp]? {
        MKQVisibleApps().map(LocalApp.grouped)
    }

    func sync() {
        let latest = Self.sourceIDs()
        if latest != ids {
            stop()
            ids = latest
            feeds = []
            checked = nil
        }
        let visible = Self.visibleApps()
        if apps != visible {
            prompt = nil
            apps = visible
        }
    }

    func conceal() {
        stop()
        apps = nil
        prompt = nil
    }

    private func stop() {
        request?.cancel()
        request = nil
        busy = false
    }

    func check() {
        sync()
        guard !busy, !ids.isEmpty else { return }
        busy = true
        prompt = nil
        feeds = []
        checked = nil
        request = Task { [weak self, ids] in
            let result = await FeedClient.fetch(ids)
            guard !Task.isCancelled, let self else { return }
            self.sync()
            guard ids == self.ids, !Task.isCancelled else { return }
            self.feeds = result
            self.checked = Date()
            self.busy = false
            self.request = nil
        }
    }

    func openSources() {
        if !MKQSelect("sources") {
            prompt = .message("Aktiviere die Quellenverwaltung in LiveContainer und blende den Tab „Quellen“ ein.")
        }
    }

    func match(_ app: LocalApp) -> Match {
        Match(app, feeds: feeds, saved: choices.lookup(app.id))
    }

    func remember(_ app: LocalApp, _ feed: String?) {
        sync()
        guard apps?.contains(app) == true, feed.map(ids.contains) ?? true else { return }
        choices.set(app.id, feed: feed)
        objectWillChange.send()
    }

    func forward(_ app: LocalApp, _ source: Candidate, _ url: URL) {
        sync()
        let current = match(app)
        guard apps?.contains(app) == true, current.selected == source, current.updateURL == url,
              ids.contains(source.id), httpsURL(url.absoluteString) != nil else {
            prompt = .message("Die App oder Quelle hat sich geändert. Prüfe die Quellen erneut.")
            return
        }
        guard MKQSelect("apps") else {
            prompt = .message("Der Apps-Tab von LiveContainer ist nicht verfügbar.")
            return
        }
        // Dem Apps-Tab Zeit zum Einblenden geben. Bei zwischenzeitlichen
        // Änderungen oder einem Wechsel in den Hintergrund abbrechen.
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.5) {
            guard UIApplication.shared.applicationState == .active, MKQIsSelected("apps"),
                  Self.sourceIDs().contains(source.id), Self.visibleApps()?.contains(app) == true else { return }
            NotificationCenter.default.post(name: .init("InstallAppNotification"), object: ["url": url])
        }
    }
}

private struct UpdatesView: View {
    @StateObject private var model = UpdateModel()
    @State private var visible = false
    @Environment(\.scenePhase) private var phase

    var body: some View {
        NavigationStack {
            List {
                controls
                if let apps = model.apps {
                    if apps.isEmpty {
                        Text("Keine sichtbaren, ungesperrten Apps mit Bundle-ID.").foregroundStyle(.secondary)
                    } else if model.checked != nil {
                        results(apps)
                    }
                } else if visible && phase == .active {
                    Text("LiveContainer stellt die benötigte App-Liste nicht bereit.")
                }
                sources
            }
            .navigationTitle("Updates")
            .alert(item: $model.prompt, content: makeAlert)
        }
        .onAppear {
            visible = true
            if UIApplication.shared.applicationState == .active { model.sync() }
        }
        .onDisappear {
            visible = false
            model.conceal()
        }
        .onReceive(NotificationCenter.default.publisher(for: UIApplication.willResignActiveNotification)) { _ in
            model.conceal()
        }
        .onReceive(NotificationCenter.default.publisher(for: UIApplication.didBecomeActiveNotification)) { _ in
            if visible { model.sync() }
        }
        .onChange(of: phase) { next in
            if visible && next == .active { model.sync() } else { model.conceal() }
        }
        .onReceive(NotificationCenter.default.publisher(for: .init("LCUIAppListDidChangeNotification"))) { _ in
            if visible && phase == .active { model.sync() }
        }
        .onReceive(NotificationCenter.default.publisher(for: .init("LCUITabSelectionDidChangeNotification"))) { event in
            if event.object as? String == "io.github.mattisklein.quellen", UIApplication.shared.applicationState == .active {
                model.sync()
            } else {
                model.conceal()
            }
        }
    }

    private var controls: some View {
        Section {
            Button(action: model.check) {
                HStack {
                    Label(model.busy ? "Quellen werden geprüft …" : "Quellen prüfen", systemImage: "arrow.clockwise")
                    Spacer()
                    if model.busy { ProgressView() }
                }
            }
            .disabled(model.busy || model.ids.isEmpty || model.apps == nil)
            Button(action: model.openSources) {
                Label("Quellen in LiveContainer verwalten", systemImage: "books.vertical")
            }
        } footer: {
            VStack(alignment: .leading, spacing: 5) {
                if let checked = model.checked {
                    Text("Geprüft am \(checked.formatted(date: .numeric, time: .shortened))")
                }
                Text("Die Prüfung lädt nur die Kataloge. Der Abgleich per Bundle-ID erfolgt auf diesem Gerät. Ein Treffer belegt keine Herkunft.")
            }
        }
    }

    private var sources: some View {
        Section("Quellen · \(model.ids.count)") {
            if model.ids.isEmpty {
                Text("Füge im Quellen-Tab eine AltStore-Quelle hinzu und kehre hierher zurück.")
            } else if model.checked != nil {
                ForEach(Array(model.feeds.enumerated()), id: \.element.id) { index, feed in
                    VStack(alignment: .leading, spacing: 4) {
                        Text("\(index+1) · \(feed.name)")
                        if let error = feed.error {
                            Label(error, systemImage: "exclamationmark.triangle").font(.footnote).foregroundStyle(.orange)
                        } else {
                            Text("\(feed.host) · \(feed.releases.count) Einträge").font(.caption).foregroundStyle(.secondary)
                        }
                    }
                }
            } else {
                ForEach(Array(model.ids.enumerated()), id: \.element) { index, id in
                    Text("\(index+1) · \(httpsURL(id)?.host ?? "Keine gültige HTTPS-Adresse")")
                }
            }
        }
    }

    @ViewBuilder private func results(_ apps: [LocalApp]) -> some View {
        let matches = apps.map(model.match)
        let updates = matches.filter { $0.updateURL != nil }
        let others = matches.filter { !$0.options.isEmpty && $0.updateURL == nil }
        let unknown = matches.filter { $0.options.isEmpty }
        let errors = model.feeds.contains { $0.error != nil }
        if errors {
            Label("Einige Quellen fehlen im Abgleich. Details stehen unten.", systemImage: "exclamationmark.triangle")
                .font(.footnote).foregroundStyle(.orange)
        }
        if !updates.isEmpty {
            Section("Updates · \(updates.count)") {
                ForEach(updates, id: \.app.id) { row($0) }
            }
        }
        if !others.isEmpty {
            Section("Weitere Treffer · \(others.count)") {
                ForEach(others, id: \.app.id) { row($0) }
            }
        }
        if !unknown.isEmpty {
            Section {
                DisclosureGroup("Ohne Treffer · \(unknown.count)") {
                    ForEach(unknown, id: \.app.id) { match in
                        VStack(alignment: .leading, spacing: 4) {
                            title(match.app)
                            if match.remembered { forget(match.app) }
                        }
                    }
                }
            }
        }
    }

    private func title(_ app: LocalApp) -> some View {
        VStack(alignment: .leading, spacing: 2) {
            Text(app.name).font(.headline)
            Text(app.id).font(.caption).foregroundStyle(.secondary)
            if app.copies > 1 {
                Text("Bundle-ID mehrfach installiert. Keine eindeutige Auswahl.").font(.footnote)
            } else {
                Text("Installiert · \(app.version)").font(.subheadline)
            }
        }
    }

    private func row(_ match: Match) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            title(match.app)
            if match.selected == nil {
                Text(match.remembered ? "Gemerkte Quelle nicht verfügbar. Bitte neu wählen." : "Bitte eine Quelle auswählen.")
                    .font(.footnote).foregroundStyle(.secondary)
            }
            ForEach(match.options) { source in
                let selected = match.selected == source
                Button {
                    model.remember(match.app, source.id)
                } label: {
                    HStack {
                        Image(systemName: selected ? "checkmark.circle.fill" : "circle")
                            .foregroundStyle(selected ? Color.accentColor : Color.secondary)
                        VStack(alignment: .leading, spacing: 2) {
                            Text(source.sourceLabel).font(.subheadline.weight(.medium))
                            Text("\(source.host) · \(source.release.version)\(source.release.beta ? " · Beta" : "")")
                                .font(.caption).foregroundStyle(.secondary)
                            if let warning = source.release.warning {
                                Text(warning).font(.caption).foregroundStyle(.orange)
                            }
                        }
                    }
                    .frame(maxWidth: .infinity, minHeight: 44, alignment: .leading)
                    .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .accessibilityAddTraits(selected ? .isSelected : [])
            }
            if match.remembered { forget(match.app) }
            if let source = match.selected, let url = match.updateURL {
                Button("Aktualisieren …") { model.prompt = .confirm(match.app, source, url) }
                    .buttonStyle(.borderedProminent)
            } else if let state = match.state, match.selected?.release.warning == nil {
                Text(state.rawValue).font(.footnote).foregroundStyle(.secondary)
            }
        }
        .padding(.vertical, 4)
    }

    private func forget(_ app: LocalApp) -> some View {
        Button("Zuordnung vergessen") { model.remember(app, nil) }
            .font(.footnote).buttonStyle(.borderless)
    }

    private func makeAlert(_ prompt: Prompt) -> Alert {
        switch prompt {
        case .message(let message):
            return Alert(title: Text("Quellen"), message: Text(message), dismissButton: .default(Text("OK")))
        case .confirm(let app, let source, let url):
            let beta = source.release.beta ? " · Beta" : ""
            let message = """
            \(app.name) · \(app.version) → \(source.release.version)\(beta)
            \(app.id)

            Quelle \(source.sourceLabel)
            \(source.host)
            Download von \(url.host ?? "")

            LiveContainer kann den Download sofort starten. Vertraue nur bekannten Quellen.
            """
            return Alert(title: Text("An LiveContainer übergeben?"), message: Text(message),
                         primaryButton: .default(Text("Übergeben")) { model.forward(app, source, url) },
                         secondaryButton: .cancel(Text("Abbrechen")))
        }
    }
}
