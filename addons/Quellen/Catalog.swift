import Foundation
import CryptoKit

struct LocalApp: Identifiable, Equatable {
    let id: String
    let name: String
    let version: String
    let copies: Int

    static func grouped(_ rows: [[String: String]]) -> [LocalApp] {
        let groups = Dictionary(grouping: rows, by: { $0["id"] ?? "" })
        return groups.compactMap { key, copies -> LocalApp? in
            guard !key.isEmpty, let item = copies.first else { return nil }
            return LocalApp(id: key, name: item["name"] ?? key,
                            version: item["version"] ?? "?", copies: copies.count)
        }.sorted { $0.name.localizedStandardCompare($1.name) == .orderedAscending }
    }
}

enum VersionState: String {
    case newer = "Update verfügbar"
    case same = "Gleiche Version"
    case older = "Installierte Version ist neuer"
    case unclear = "Versionen nicht vergleichbar"

    static func compare(installed: String, offered: String) -> Self {
        func parts(_ value: String) -> [UInt64]? {
            let text = value.trimmingCharacters(in: .whitespacesAndNewlines)
            guard !text.isEmpty, text.utf8.count <= 100 else { return nil }
            var result: [UInt64] = []
            for part in text.split(separator: ".", omittingEmptySubsequences: false) {
                guard part.utf8.allSatisfy({ (48...57).contains($0) }),
                      let number = UInt64(part) else { return nil }
                result.append(number)
            }
            while result.last == 0 { result.removeLast() }
            return result
        }
        guard let local = parts(installed), let remote = parts(offered) else { return .unclear }
        if local == remote { return .same }
        return local.lexicographicallyPrecedes(remote) ? .newer : .older
    }
}

func httpsURL(_ text: String, relativeTo base: URL? = nil) -> URL? {
    guard !text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty, !text.contains("\\"),
          let url = URL(string: text, relativeTo: base)?.absoluteURL,
          url.scheme?.lowercased() == "https", url.host?.isEmpty == false,
          url.user == nil, url.password == nil else { return nil }
    return url
}

struct Release: Equatable {
    let version: String
    let url: URL?
    let warning: String?
    let beta: Bool

    static let ambiguous = Release(version: "?", url: nil, warning: "Mehrfach in dieser Quelle", beta: false)
}

struct Feed: Identifiable, Equatable {
    let id: String
    let name: String
    let host: String
    let releases: [String: Release]
    let error: String?

    static func failed(id: String, message: String) -> Self {
        let host = httpsURL(id)?.host ?? "Ungültige Quelle"
        return Feed(id: id, name: host, host: host, releases: [:], error: message)
    }

    // Entfernt Steuerzeichen, die Quellenangaben im Dialog verschieben könnten.
    private static func label(_ value: String, limit: Int) -> String {
        let blocked = CharacterSet.controlCharacters.union(.newlines)
        let chars = value.unicodeScalars.prefix(limit).map { blocked.contains($0) ? " " : String($0) }
        return chars.joined().trimmingCharacters(in: .whitespacesAndNewlines)
    }

    static func decode(_ data: Data, id: String, base: URL) throws -> Self {
        typealias Record = [String: Any]
        guard let root = try JSONSerialization.jsonObject(with: data) as? Record,
              let rawName = root["name"] as? String,
              let apps = root["apps"] as? [Any] else { throw FeedError.malformed }
        let name = label(rawName, limit: 64)
        guard !name.isEmpty else { throw FeedError.malformed }
        var entries = [String: Release]()
        for case let app as Record in apps {
            guard let key = app["bundleIdentifier"] as? String, !key.isEmpty else { continue }
            if entries[key] != nil {
                entries[key] = .ambiguous
                continue
            }
            // AltStore nennt die aktuelle Ausgabe zuerst. Keine ältere Version
            // wählen, wenn der erste Eintrag keine nutzbare Adresse enthält.
            let versions = app["versions"] as? [Any]
            let record = versions?.first.map { $0 as? Record ?? [:] } ?? app
            let raw = record["version"] as? String ?? "?"
            let version = label(raw, limit: 100)
            let valid = !version.isEmpty && version == raw.trimmingCharacters(in: .whitespacesAndNewlines)
            let link = httpsURL(record["downloadURL"] as? String ?? "", relativeTo: base)
            let beta = (app["beta"] as? Bool == true) || (record["beta"] as? Bool == true)
            entries[key] = Release(version: valid ? version : "?", url: link,
                                   warning: link == nil ? "Kein gültiger HTTPS-Download" : nil,
                                   beta: beta)
        }
        return Feed(id: id, name: name, host: httpsURL(id)?.host ?? "",
                    releases: entries, error: nil)
    }
}

enum FeedError: String, Error {
    case malformed = "Kein lesbares AltStore-Format"
    case invalid = "HTTPS-Adresse ohne eingebettete Zugangsdaten erforderlich"
    case tooLarge = "Quelle größer als 8 MiB"
}

struct Candidate: Identifiable, Equatable {
    let id: String
    let index: Int
    let name: String
    let host: String
    let release: Release
    var sourceLabel: String { "\(index) · \(name)" }
}

struct Match {
    let app: LocalApp
    let options: [Candidate]
    let selected: Candidate?
    let remembered: Bool

    init(_ app: LocalApp, feeds: [Feed], saved: String?) {
        self.app = app
        options = feeds.enumerated().compactMap { offset, feed in
            guard let release = feed.releases[app.id] else { return nil }
            return Candidate(id: feed.id, index: offset+1, name: feed.name, host: feed.host, release: release)
        }
        remembered = saved != nil
        if let saved {
            selected = options.first { Choices.fingerprint($0.id) == saved }
        } else if options.count == 1, feeds.allSatisfy({ $0.error == nil }) {
            selected = options.first
        } else {
            selected = nil
        }
    }

    var state: VersionState? {
        guard let selected, app.copies == 1 else { return nil }
        return .compare(installed: app.version, offered: selected.release.version)
    }

    var updateURL: URL? {
        guard state == .newer else { return nil }
        return selected?.release.url
    }
}

struct Choices {
    private let defaults: UserDefaults
    private let key = "io.github.mattisklein.quellen.prefs.v1"

    init(defaults: UserDefaults = .standard) { self.defaults = defaults }

    static func fingerprint(_ value: String) -> String {
        Data(SHA256.hash(data: Data(value.utf8))).base64EncodedString()
    }

    private var saved: [String: String] {
        defaults.dictionary(forKey: key) as? [String: String] ?? [:]
    }

    func lookup(_ appID: String) -> String? { saved[Self.fingerprint(appID)] }

    func set(_ appID: String, feed: String?) {
        var next = saved
        next[Self.fingerprint(appID)] = feed.map(Self.fingerprint)
        defaults.set(next, forKey: key)
    }
}
