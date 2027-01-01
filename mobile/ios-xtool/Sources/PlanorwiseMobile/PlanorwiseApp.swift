import SwiftUI
import WebKit

@main
struct PlanorwiseApp: App {
    var body: some Scene {
        WindowGroup {
            PlanorwiseWebView()
                .ignoresSafeArea()
                .preferredColorScheme(.dark)
        }
    }
}

struct PlanorwiseWebView: UIViewRepresentable {
    func makeUIView(context: Context) -> WKWebView {
        let cfg = WKWebViewConfiguration()
        cfg.allowsInlineMediaPlayback = true
        cfg.preferences.setValue(true, forKey: "allowFileAccessFromFileURLs")
        let web = WKWebView(frame: .zero, configuration: cfg)
        web.isOpaque = false
        web.backgroundColor = UIColor(red: 0.03, green: 0.02, blue: 0.06, alpha: 1.0)
        web.scrollView.bounces = false

        if let root = Bundle.module.url(forResource: "www", withExtension: nil) {
            let entry = root.appendingPathComponent("src/app/index.html")
            web.loadFileURL(entry, allowingReadAccessTo: root)
        }
        return web
    }

    func updateUIView(_ uiView: WKWebView, context: Context) {}
}
