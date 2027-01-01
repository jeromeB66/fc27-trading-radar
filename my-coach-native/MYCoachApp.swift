import SwiftUI

@main
struct MYCoachApp: App {
    @StateObject private var health = HealthKitManager()

    var body: some Scene {
        WindowGroup {
            RootTabView()
                .environmentObject(health)
                .preferredColorScheme(.dark)
        }
    }
}
