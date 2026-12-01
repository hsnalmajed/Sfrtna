import UIKit
import Capacitor
import AppTrackingTransparency
import StoreKit

class SceneDelegate: UIResponder, UIWindowSceneDelegate {
    var window: UIWindow?

    func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options connectionOptions: UIScene.ConnectionOptions) {
        guard let windowScene = scene as? UIWindowScene else { return }

        window = UIWindow(windowScene: windowScene)
        // Our shell (AppDelegate.swift), not the bare Capacitor controller — with
        // the bare one none of the app's own code ran (builds 9–11).
        window?.rootViewController = MainViewController()
        window?.makeKeyAndVisible()

        SceneDelegateProxy.shared.scene(scene, willConnectTo: session, options: connectionOptions)
        // Opened from the home-screen shortcut «وضع الرحلة» (Info.plist).
        if connectionOptions.shortcutItem?.type == TripMode.shortcutType { TripMode.open("") }
    }

    /// The phone keeps at most 64 waiting alerts: trip mode schedules the
    /// next 60 of all kept plans, so each visit moves the window forward.
    func sceneDidBecomeActive(_ scene: UIScene) {
        TripAlerts.rescheduleAll()
        RatePrompt.visit(scene)
        // ATT prompt — must be in sceneDidBecomeActive (not AppDelegate) when
        // SceneDelegate is present; iOS ignores applicationDidBecomeActive then.
        if #available(iOS 14.0, *) {
            // CI only (ios.yml store shots): -sfrAttAllow stands for a visitor
            // who tapped «Allow», so the App Store shots show the app as used,
            // not the system prompt over every page. Users never pass arguments.
            if ProcessInfo.processInfo.arguments.contains("-sfrAttAllow") {
                ATTBridge.notify(.authorized)
                return
            }
            DispatchQueue.main.asyncAfter(deadline: .now() + 1.0) {
                let status = ATTrackingManager.trackingAuthorizationStatus
                guard status == .notDetermined else {
                    ATTBridge.notify(status)
                    return
                }
                ATTrackingManager.requestTrackingAuthorization { granted in
                    DispatchQueue.main.async { ATTBridge.notify(granted) }
                }
            }
        }
    }

    func windowScene(_ windowScene: UIWindowScene, performActionFor shortcutItem: UIApplicationShortcutItem,
                     completionHandler: @escaping (Bool) -> Void) {
        let ours = shortcutItem.type == TripMode.shortcutType
        if ours { TripMode.open("") }
        completionHandler(ours)
    }

    func scene(_ scene: UIScene, openURLContexts URLContexts: Set<UIOpenURLContext>) {
        SceneDelegateProxy.shared.scene(scene, openURLContexts: URLContexts)
    }

    func scene(_ scene: UIScene, continue userActivity: NSUserActivity) {
        SceneDelegateProxy.shared.scene(scene, continue: userActivity)
    }
}

/// Apple's own «rate this app» card (owner 1 Dec: the store showed no stars).
/// Asked once per app version, only from the 4th visit (visits ≥ 1 h apart)
/// and 3 days after the first, never over the tracking prompt; iOS itself
/// shows it at most 3 times a year. Guideline 5.6.1: Apple's API only.
enum RatePrompt {
    private static let d = UserDefaults.standard

    static func visit(_ scene: UIScene) {
        if ProcessInfo.processInfo.arguments.contains("-sfrAttAllow") { return }  // CI store shots
        let now = Date().timeIntervalSince1970
        if d.double(forKey: "sfrFirstOpen") == 0 { d.set(now, forKey: "sfrFirstOpen") }
        if now - d.double(forKey: "sfrLastVisit") >= 3600 {
            d.set(d.integer(forKey: "sfrVisits") + 1, forKey: "sfrVisits")
        }
        d.set(now, forKey: "sfrLastVisit")
        let version = Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String ?? ""
        guard d.integer(forKey: "sfrVisits") >= 4,
              now - d.double(forKey: "sfrFirstOpen") >= 3 * 86_400,
              d.string(forKey: "sfrRatedAsk") != version else { return }
        if #available(iOS 14.0, *), ATTrackingManager.trackingAuthorizationStatus == .notDetermined { return }
        // After a while in the app, not the moment it opens.
        DispatchQueue.main.asyncAfter(deadline: .now() + 25) {
            guard let ws = scene as? UIWindowScene, ws.activationState == .foregroundActive,
                  ws.windows.first(where: { $0.isKeyWindow })?.rootViewController?.presentedViewController == nil
            else { return }
            d.set(version, forKey: "sfrRatedAsk")
            SKStoreReviewController.requestReview(in: ws)
        }
    }
}
