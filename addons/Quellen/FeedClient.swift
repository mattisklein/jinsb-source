import Foundation

private final class FeedRedirects: NSObject, URLSessionTaskDelegate {
    func urlSession(_ session: URLSession, task: URLSessionTask,
                    willPerformHTTPRedirection response: HTTPURLResponse,
                    newRequest request: URLRequest,
                    completionHandler: @escaping (URLRequest?) -> Void) {
        let allowed = request.url.flatMap { httpsURL($0.absoluteString) } != nil
        completionHandler(allowed ? request : nil)
    }
}

enum FeedClient {
    static func fetch(_ ids: [String]) async -> [Feed] {
        let config = URLSessionConfiguration.ephemeral
        config.urlCache = nil
        config.urlCredentialStorage = nil
        config.httpCookieStorage = nil
        config.httpShouldSetCookies = false
        config.timeoutIntervalForRequest = 15
        config.timeoutIntervalForResource = 35
        let session = URLSession(configuration: config, delegate: FeedRedirects(), delegateQueue: nil)
        defer { session.invalidateAndCancel() }
        return await withTaskGroup(of: (Int, Feed).self) { group in
            var results = [Feed?](repeating: nil, count: ids.count)
            var cursor = ids.indices.makeIterator()
            func addNext(_ group: inout TaskGroup<(Int, Feed)>) {
                guard !Task.isCancelled, let index = cursor.next() else { return }
                group.addTask { (index, await load(ids[index], session: session)) }
            }
            for _ in 0..<4 { addNext(&group) }
            for await (index, feed) in group {
                results[index] = feed
                addNext(&group)
            }
            return results.compactMap { $0 }
        }
    }

    static func load(_ id: String, session: URLSession) async -> Feed {
        guard let url = httpsURL(id) else { return .failed(id: id, message: FeedError.invalid.rawValue) }
        do {
            let (bytes, response) = try await session.bytes(from: url)
            defer { bytes.task.cancel() }
            guard let http = response as? HTTPURLResponse, let target = response.url,
                  httpsURL(target.absoluteString) != nil else { throw FeedError.invalid }
            guard (200...299).contains(http.statusCode) else {
                return .failed(id: id, message: "HTTP \(http.statusCode)")
            }
            let limit = 8 * 1024 * 1024
            guard response.expectedContentLength <= limit else { throw FeedError.tooLarge }
            var data = Data()
            for try await byte in bytes {
                guard data.count < limit else { throw FeedError.tooLarge }
                data.append(byte)
            }
            try Task.checkCancellation()
            return try Feed.decode(data, id: id, base: url)
        } catch let error as FeedError {
            return .failed(id: id, message: error.rawValue)
        } catch let error as URLError {
            return .failed(id: id, message: error.code == .timedOut ? "Zeitüberschreitung" : "Quelle nicht erreichbar")
        } catch {
            return .failed(id: id, message: FeedError.malformed.rawValue)
        }
    }
}
