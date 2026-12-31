import Foundation

// Alle Antworten bleiben im Testprozess. Es gibt keinen Netzwerkzugriff.
private final class FixtureProtocol: URLProtocol {
    override class func canInit(with request: URLRequest) -> Bool { true }
    override class func canonicalRequest(for request: URLRequest) -> URLRequest { request }
    override func stopLoading() {}
    override func startLoading() {
        let url = request.url!
        precondition(url.host == "fixture.invalid" && url.scheme == "https")
        let path = url.lastPathComponent
        let status = path == "status" ? 404 : 200
        let headers = path == "huge" ? ["Content-Length": "99999999"] : [:]
        let reply = HTTPURLResponse(url: url, statusCode: status, httpVersion: nil, headerFields: headers)!
        client?.urlProtocol(self, didReceive: reply, cacheStoragePolicy: .notAllowed)
        let json = path == "broken" ? "?" : #"{"name":"Katalog","apps":[]}"#
        client?.urlProtocol(self, didLoad: Data(json.utf8))
        client?.urlProtocolDidFinishLoading(self)
    }
}

@main enum CatalogTests {
    static func main() async throws {
        for (local, offered, expected): (String, String, VersionState) in [
            ("1.10", "1.9", .older), ("1.10.0", "1.10", .same), ("1", "1.0.1", .newer),
            ("1.09", "1.9", .same), ("0", "0.0", .same), ("1", "2-beta", .unclear),
            ("?", "2", .unclear), ("1..1", "2", .unclear), ("-1", "2", .unclear),
            ("", "2", .unclear), ("1.", "2", .unclear), ("1", "18446744073709551616", .unclear)
        ] {
            precondition(VersionState.compare(installed: local, offered: offered) == expected)
        }
        let base = URL(string: "https://fixture.invalid/path/list.json")!
        for value in ["", "   ", "http://other.invalid/app", "file:///test", "https://u:p@other.invalid/",
                      "https:///empty", "custom://install", "https://x.invalid\\@y.invalid/"] {
            precondition(httpsURL(value, relativeTo: base) == nil)
        }
        let data = Data(#"""
        {"name":"Quelle A","apps":[
          {"bundleIdentifier":"test.one","version":"4","downloadURL":"old.ipa",
           "versions":[{"version":"2.0","downloadURL":"app.ipa"},{"version":"3.1","downloadURL":"next.ipa"}]},
          {"bundleIdentifier":"test.two","version":"8","downloadURL":"https://other.invalid/file.ipa","beta":true},
          {"bundleIdentifier":"test.insecure","version":"8","downloadURL":"http://other.invalid/app.ipa"},
          {"bundleIdentifier":"test.repeat","version":"3","downloadURL":"a.ipa"},
          {"bundleIdentifier":"test.repeat","version":"4","downloadURL":"b.ipa"},
          {"bundleIdentifier":"test.missing","versions":[{},{"version":"8","downloadURL":"ignored.ipa"}]},
          null, {}
        ]}
        """#.utf8)
        let a = try Feed.decode(data, id: base.absoluteString, base: base)
        let b = try Feed.decode(data, id: "https://second.invalid/feed.json", base: base)
        precondition(a.releases["test.one"]?.url?.absoluteString == "https://fixture.invalid/path/app.ipa")
        precondition(a.releases["test.one"]?.version == "2.0")
        precondition(a.releases["test.two"]?.url?.host == "other.invalid")
        precondition(a.releases["test.two"]?.beta == true)
        precondition(a.releases["test.repeat"] == .ambiguous)
        precondition(a.releases["test.insecure"]?.url == nil)
        precondition(a.releases["test.missing"]?.url == nil)
        precondition(a.releases.count == 5)
        precondition((try? Feed.decode(Data("{}".utf8), id: a.id, base: base)) == nil)

        let row = ["id":"test.one", "name":"Test", "version":"1.0"]
        let app = LocalApp.grouped([row])[0]
        let duplicated = LocalApp.grouped([row, row])[0]
        let error = Feed.failed(id: b.id, message: "Offline")
        let saved = Choices.fingerprint(b.id)
        precondition(Match(app, feeds: [a], saved: nil).updateURL != nil)
        precondition(Match(duplicated, feeds: [a], saved: nil).updateURL == nil)
        precondition(Match(app, feeds: [a,b], saved: nil).selected == nil)
        precondition(Match(app, feeds: [a,b], saved: saved).selected?.id == b.id)
        precondition(Match(app, feeds: [b,a], saved: saved).selected?.id == b.id)
        precondition(Match(app, feeds: [a,error], saved: nil).selected == nil)
        precondition(Match(app, feeds: [a,error], saved: saved).selected == nil)
        precondition(Match(app, feeds: [a], saved: saved).selected == nil)
        precondition(Match(app, feeds: [], saved: nil).options.isEmpty)
        let suite = "MKQTests-" + UUID().uuidString
        let defaults = UserDefaults(suiteName: suite)!
        defer { defaults.removePersistentDomain(forName: suite) }
        let choices = Choices(defaults: defaults)
        choices.set(app.id, feed: b.id)
        precondition(Choices(defaults: defaults).lookup(app.id) == saved)
        let stored = String(describing: defaults.persistentDomain(forName: suite))
        precondition(!stored.contains(app.id) && !stored.contains(b.id))
        choices.set(app.id, feed: nil)
        precondition(choices.lookup(app.id) == nil)

        let config = URLSessionConfiguration.ephemeral
        config.protocolClasses = [FixtureProtocol.self]
        let session = URLSession(configuration: config)
        defer { session.invalidateAndCancel() }
        for (path, expected): (String, String?) in [
            ("ok",nil), ("broken",FeedError.malformed.rawValue), ("huge",FeedError.tooLarge.rawValue),
            ("status","HTTP 404")
        ] {
            let result = await FeedClient.load("https://fixture.invalid/" + path, session: session)
            precondition(result.error == expected, "Antwort für \(path) ist \(String(describing: result.error))")
        }
        let invalid = await FeedClient.load("http://fixture.invalid/", session: session)
        precondition(invalid.error == FeedError.invalid.rawValue)
        print("OK · Versionen, Adressen, Kataloge, Auswahl, Speicherung und simulierte HTTP-Antworten")
    }
}
