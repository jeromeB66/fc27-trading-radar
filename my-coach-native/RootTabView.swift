import SwiftUI

struct RootTabView: View {
    @EnvironmentObject private var health: HealthKitManager
    @State private var selectedProfile = "Jérôme"

    var body: some View {
        TabView {
            DashboardView(selectedProfile: $selectedProfile)
                .tabItem { Label("Accueil", systemImage: "house.fill") }
            ProfileOverviewView(profile: selectedProfile)
                .tabItem { Label("Profil", systemImage: "person.crop.circle") }
            CardioView()
                .tabItem { Label("Cardio", systemImage: "heart.fill") }
            SportView(profile: selectedProfile)
                .tabItem { Label("Sport", systemImage: "dumbbell.fill") }
            ProgressViewScreen()
                .tabItem { Label("Progression", systemImage: "chart.xyaxis.line") }
        }
        .tint(.green)
    }
}

struct DashboardView: View {
    @Binding var selectedProfile: String
    @EnvironmentObject private var health: HealthKitManager

    private var motivation: String {
        let messages = [
            "Chaque effort compte. Continue !",
            "La régularité construit les résultats.",
            "Aujourd'hui, fais simplement de ton mieux.",
            "Un petit progrès reste un progrès."
        ]
        let day = Calendar.current.ordinality(of: .day, in: .era, for: Date()) ?? 0
        return messages[day % messages.count]
    }

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 18) {
                    Text("MY COACH").font(.largeTitle.bold())
                    Picker("Profil", selection: $selectedProfile) {
                        Text("Jérôme").tag("Jérôme")
                        Text("Sandy").tag("Sandy")
                    }.pickerStyle(.segmented)
                    VStack(alignment: .leading, spacing: 8) {
                        Text("OBJECTIF DU JOUR").font(.caption.bold()).foregroundStyle(.secondary)
                        Text(selectedProfile == "Sandy" ? "Atteindre 6 000 à 8 000 pas" : "Avancer vers ta prochaine séance")
                            .font(.title2.bold())
                        Text(motivation).foregroundStyle(.green)
                    }.padding().frame(maxWidth: .infinity, alignment: .leading)
                        .background(.white.opacity(0.06), in: RoundedRectangle(cornerRadius: 18))
                    HStack {
                        MetricTile(title: "Pas aujourd'hui", value: health.todaySteps.map { "(Int($0))" } ?? "—", icon: "figure.walk")
                        MetricTile(title: "FC repos", value: health.restingHeartRate.map { "(Int($0)) bpm" } ?? "—", icon: "heart")
                    }
                    HStack {
                        MetricTile(title: "Dernière FC", value: health.latestHeartRate.map { "(Int($0)) bpm" } ?? "—", icon: "waveform.path.ecg")
                        MetricTile(title: "Séances importées", value: "(health.workouts.count)", icon: "figure.strengthtraining.traditional")
                    }
                    Button { Task { await health.requestReadAccess() } } label: {
                        Label("Connecter Apple Santé", systemImage: "heart.text.square")
                            .frame(maxWidth: .infinity).padding()
                    }.buttonStyle(.borderedProminent)
                    if let error = health.lastError { Text(error).font(.footnote).foregroundStyle(.red) }
                }.padding()
            }.navigationBarHidden(true)
        }
    }
}

struct MetricTile: View {
    let title: String
    let value: String
    let icon: String
    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            Label(title, systemImage: icon).font(.caption).foregroundStyle(.secondary)
            Text(value).font(.title2.bold()).monospacedDigit()
        }.frame(maxWidth: .infinity, alignment: .leading).padding()
            .background(.white.opacity(0.06), in: RoundedRectangle(cornerRadius: 16))
    }
}

struct ProfileOverviewView: View {
    let profile: String
    var body: some View {
        NavigationStack {
            List {
                Section(profile) {
                    Label("Poids et mensurations", systemImage: "ruler")
                    Label("Objectifs quotidiens", systemImage: "target")
                    Label("Hydratation", systemImage: "drop")
                    Label("Historique personnel", systemImage: "calendar")
                }
                Section("Espace couple") {
                    Label("Recettes partagées", systemImage: "fork.knife")
                    Label("Préparation des repas", systemImage: "carrot")
                }
            }.navigationTitle("Mon profil")
        }
    }
}

struct CardioView: View {
    @EnvironmentObject private var health: HealthKitManager
    var body: some View {
        NavigationStack {
            List {
                Section("Fréquence cardiaque") {
                    LabeledContent("Dernière mesure", value: health.latestHeartRate.map { "(Int($0)) bpm" } ?? "Non disponible")
                    LabeledContent("Au repos", value: health.restingHeartRate.map { "(Int($0)) bpm" } ?? "Non disponible")
                }
                Section("Données disponibles") {
                    Text("Les mesures et graphiques détaillés seront ajoutés à partir de l'historique Santé.")
                    Text("Les zones cardio et la récupération ne seront affichées que si les données nécessaires sont présentes.")
                }
            }.navigationTitle("Cardio")
        }
    }
}

struct SportView: View {
    let profile: String
    var body: some View {
        NavigationStack {
            List {
                if profile == "Jérôme" {
                    Section("Musculation") {
                        Text("Upper A"); Text("Lower A"); Text("Upper B"); Text("Lower B")
                    }
                    Section("Synchronisation") {
                        Text("Les séances enregistrées dans Apple Santé seront importées. Les détails séries / répétitions / charges dépendront des données fournies par Zepp.")
                    }
                } else {
                    Section("Activité de Sandy") {
                        Text("Marche : objectif de 6 000 à 8 000 pas par jour")
                        Text("Piscine : 2 séances par semaine")
                    }
                }
            }.navigationTitle("Sport")
        }
    }
}

struct ProgressViewScreen: View {
    var body: some View {
        NavigationStack {
            List {
                Section("Courbes d'évolution") {
                    Label("Poids", systemImage: "scalemass")
                    Label("Mensurations", systemImage: "ruler")
                    Label("Cardio", systemImage: "heart")
                    Label("Activité et entraînements", systemImage: "figure.run")
                }
                Text("Les graphiques seront alimentés par les historiques personnels synchronisés.")
            }.navigationTitle("Progression")
        }
    }
}
