// macOS-only backend for the offline layout contract. No browser application, user
// profile, network server, screenshot or display window. stdin/stdout are JSON.
import AppKit
import WebKit

struct FixtureError: LocalizedError {
    let message: String
    init(_ message: String) { self.message = message }
    var errorDescription: String? { message }
}

@MainActor
final class FixtureLoader: NSObject, WKNavigationDelegate {
    private var ready: CheckedContinuation<Void, Error>?
    func load(_ html: String, in view: WKWebView) async throws {
        try await withCheckedThrowingContinuation { continuation in
            ready = continuation
            view.navigationDelegate = self
            view.loadHTMLString(html, baseURL: nil)
        }
    }
    func webView(_ view: WKWebView, didFinish navigation: WKNavigation!) {
        ready?.resume(); ready = nil
    }
    func webView(_ view: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        ready?.resume(throwing: error); ready = nil
    }
    func webView(_ view: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
        ready?.resume(throwing: error); ready = nil
    }
}

@MainActor
func measure() async throws {
    let data = FileHandle.standardInput.readDataToEndOfFile()
    guard let input = try JSONSerialization.jsonObject(with: data) as? [String: Any],
          let html = input["html"] as? String, let cases = input["cases"] as? [[String: Any]], !cases.isEmpty
    else { throw FixtureError("Expected html and non-empty cases from the local test runner") }
    let config = WKWebViewConfiguration()
    config.websiteDataStore = .nonPersistent()
    let view = WKWebView(frame: NSRect(x: 0, y: 0, width: 800, height: 600), configuration: config)
    let window = NSWindow(contentRect: view.frame, styleMask: [.borderless], backing: .buffered, defer: false)
    window.isReleasedWhenClosed = false
    window.contentView = view  // The window is never ordered onscreen.
    defer { view.stopLoading(); window.close() }
    let loader = FixtureLoader()
    try await loader.load(html, in: view)
    var results: [Any] = []
    for spec in cases {
        guard let width = spec["width"] as? Int, let height = spec["height"] as? Int,
              (1...8192).contains(width), (1...8192).contains(height)
        else { throw FixtureError("Case has an invalid CSS viewport: \(spec)") }
        let size = NSSize(width: width, height: height)
        window.setContentSize(size)
        view.setFrameSize(size)
        // WebKit's layout process receives the resize asynchronously. Never run
        // the checks at a guessed size or count an unmeasured case as a pass.
        var matched = false
        for _ in 0..<40 {
            let actual = try await view.evaluateJavaScript("[innerWidth, innerHeight]") as? [Int]
            if actual == [width, height] { matched = true; break }
            try await Task.sleep(nanoseconds: 10_000_000)
        }
        guard matched else { throw FixtureError("WebKit did not reach \(width)×\(height)") }
        let raw: Any = try await withCheckedThrowingContinuation { continuation in
            view.callAsyncJavaScript("return JSON.stringify(await window.checkLayoutCase(spec));",
                arguments: ["spec": spec], in: nil, in: .page) { result in continuation.resume(with: result) }
        }
        guard let json = raw as? String, let bytes = json.data(using: .utf8)
        else { throw FixtureError("Fixture did not return JSON") }
        results.append(try JSONSerialization.jsonObject(with: bytes))
    }
    let version = Bundle(for: WKWebView.self).object(forInfoDictionaryKey: "CFBundleVersion") as? String ?? "unknown"
    let output: [String: Any] = ["engine": "system WebKit \(version)", "results": results]
    FileHandle.standardOutput.write(try JSONSerialization.data(withJSONObject: output))
    FileHandle.standardOutput.write(Data([10]))
}

let app = NSApplication.shared
app.setActivationPolicy(.prohibited)
let timeout = Timer.scheduledTimer(withTimeInterval: 90, repeats: false) { _ in
    FileHandle.standardError.write(Data("Offline WebKit layout test timed out\n".utf8)); exit(1)
}
Task { @MainActor in
    do { try await measure(); exit(0) }
    catch { FileHandle.standardError.write(Data("Offline WebKit: \(error.localizedDescription)\n".utf8)); exit(1) }
}
app.run()
