import SwiftUI
import Charts
import HealthKit

struct RootTabView: View {
    @EnvironmentObject private var health: HealthKitManager
    @StateObject private var store = MYCoachStore()
    @State private var selectedProfile = "Jérôme"

    var body: some View {
        TabView {
            DashboardView(profile: $selectedProfile)
                .environmentObject(store)
                .tabItem { Label("Accueil", systemImage: "house.fill") }
            TrackingView(profile: selectedProfile)
                .environmentObject(store)
                .tabItem { Label("Suivi", systemImage: "chart.xyaxis.line") }
            CardioView()
                .tabItem { Label("Cardio", systemImage: "heart.fill") }
            SportView(profile: selectedProfile)
                .environmentObject(store)
                .tabItem { Label("Sport", systemImage: "dumbbell.fill") }
            RecipesView()
                .environmentObject(store)
                .tabItem { Label("Recettes", systemImage: "fork.knife") }
            ProfileView(profile: $selectedProfile)
                .tabItem { Label("Profil", systemImage: "person.crop.circle") }
        }
        .tint(Color(red: 0.45, green: 0.9, blue: 0.55))
        .preferredColorScheme(.dark)
    }
}

struct DashboardView: View {
    @Binding var profile: String
    @EnvironmentObject private var health: HealthKitManager
    @EnvironmentObject private var store: MYCoachStore

    private var motivation: String {
        let messages = ["Chaque effort compte. Continue !", "La régularité construit les résultats.",
                        "Aujourd'hui, fais simplement de ton mieux.", "Un petit progrès reste un progrès.",
                        "Tu construis quelque chose de durable."]
        let day = Calendar.current.ordinality(of: .day, in: .era, for: Date()) ?? 0
        return messages[day % messages.count]
    }

    private var waterGoal: Int { 2000 }
    private var stepsGoal: Int { profile == "Sandy" ? 7000 : 8000 }

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 18) {
                    HStack {
                        VStack(alignment: .leading, spacing: 3) {
                            Text("MY COACH").font(.largeTitle.bold())
                            Text("Ton suivi. Tes progrès. Votre équilibre.")
                                .font(.caption).foregroundStyle(.secondary)
                        }
                        Spacer()
                        Image(systemName: "figure.strengthtraining.traditional")
                            .font(.system(size: 30)).foregroundStyle(.green)
                    }
                    Picker("Espace personnel", selection: $profile) {
                        Text("Jérôme").tag("Jérôme")
                        Text("Sandy").tag("Sandy")
                    }.pickerStyle(.segmented)
                    VStack(alignment: .leading, spacing: 8) {
                        Text("TON OBJECTIF DU JOUR").font(.caption.bold()).foregroundStyle(.secondary)
                        Text(profile == "Sandy" ? "Marcher entre 6 000 et 8 000 pas" : "Construire ta régularité, séance après séance")
                            .font(.title3.bold())
                        Text(motivation).foregroundStyle(.green)
                    }.padding().frame(maxWidth: .infinity, alignment: .leading)
                        .background(.white.opacity(0.06), in: RoundedRectangle(cornerRadius: 18))
                    HStack {
                        MetricTile(title: "Pas / objectif", value: health.todaySteps.map { "\(Int($0).formatted()) / \(stepsGoal)" } ?? "—", icon: "figure.walk")
                        MetricTile(title: "Hydratation", value: "\(store.waterToday(profile: profile)) / \(waterGoal) ml", icon: "drop.fill")
                    }
                    HStack {
                        MetricTile(title: "FC repos", value: health.restingHeartRate.map { "\(Int($0)) bpm" } ?? "—", icon: "heart")
                        MetricTile(title: "Calories actives", value: health.activeEnergyToday.map { "\(Int($0)) kcal" } ?? "—", icon: "flame.fill")
                    }
                    VStack(alignment: .leading, spacing: 6) {
                        HStack { Text("Hydratation du jour").font(.caption.bold()); Spacer(); Text("\(store.waterToday(profile: profile)) / \(waterGoal) ml").font(.caption).monospacedDigit() }
                        ProgressView(value: min(Double(store.waterToday(profile: profile)) / Double(waterGoal), 1)).tint(.cyan)
                    }.padding(.horizontal, 2)
                    HStack(spacing: 10) {
                        Button { store.addWater(profile: profile, milliliters: 250) } label: {
                            Label("+ 250 ml", systemImage: "drop").frame(maxWidth: .infinity).padding(.vertical, 11)
                        }.buttonStyle(.borderedProminent)
                        Button { store.addWater(profile: profile, milliliters: 500) } label: {
                            Label("+ 500 ml", systemImage: "plus").frame(maxWidth: .infinity).padding(.vertical, 11)
                        }.buttonStyle(.bordered)
                    }
                    Button { Task { await health.requestReadAccess() } } label: {
                        Label("Synchroniser Apple Santé", systemImage: "heart.text.square")
                            .frame(maxWidth: .infinity).padding(.vertical, 10)
                    }.buttonStyle(.bordered)
                    if let error = health.lastError {
                        Text(error).font(.footnote).foregroundStyle(.red)
                    }
                    Text("Les données Santé restent soumises aux autorisations iPhone. Les saisies MY COACH sont enregistrées localement sur cet appareil.")
                        .font(.caption2).foregroundStyle(.secondary)
                }.padding()
            }.navigationBarHidden(true)
        }
        .task { await health.refreshToday() }
    }
}

struct MetricTile: View {
    let title: String
    let value: String
    let icon: String
    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            Label(title, systemImage: icon).font(.caption).foregroundStyle(.secondary)
            Text(value).font(.headline.bold()).monospacedDigit().minimumScaleFactor(0.75)
        }.frame(maxWidth: .infinity, alignment: .leading).padding()
            .background(.white.opacity(0.06), in: RoundedRectangle(cornerRadius: 16))
    }
}

struct TrackingView: View {
    let profile: String
    @EnvironmentObject private var store: MYCoachStore
    @State private var weight = ""
    @State private var waist = ""
    @State private var hips = ""
    @State private var chest = ""
    @State private var arm = ""
    @State private var thigh = ""

    private var entries: [BodyEntry] { store.entries(for: profile) }

    var body: some View {
        NavigationStack {
            List {
                Section("Nouvelle pesée") {
                    TextField("Poids en kg", text: $weight).keyboardType(.decimalPad)
                    TextField("Tour de taille en cm", text: $waist).keyboardType(.decimalPad)
                    TextField("Tour de hanches en cm", text: $hips).keyboardType(.decimalPad)
                    TextField("Tour de poitrine en cm", text: $chest).keyboardType(.decimalPad)
                    TextField("Tour de bras en cm", text: $arm).keyboardType(.decimalPad)
                    TextField("Tour de cuisse en cm", text: $thigh).keyboardType(.decimalPad)
                    Button("Enregistrer la mesure") {
                        guard let w = Double(weight.replacingOccurrences(of: ",", with: ".")), w > 0 else { return }
                        let v = Double(waist.replacingOccurrences(of: ",", with: "."))
                        let h = Double(hips.replacingOccurrences(of: ",", with: "."))
                        let c = Double(chest.replacingOccurrences(of: ",", with: "."))
                        let a = Double(arm.replacingOccurrences(of: ",", with: "."))
                        let t = Double(thigh.replacingOccurrences(of: ",", with: "."))
                        store.addBody(profile: profile, weight: w, waist: v, hips: h, chest: c, arm: a, thigh: t)
                        weight = ""; waist = ""; hips = ""; chest = ""; arm = ""; thigh = ""
                    }.disabled(Double(weight.replacingOccurrences(of: ",", with: ".")) == nil)
                }
                Section("Évolution du poids") {
                    if entries.count > 1 {
                        Chart(entries) { item in
                            LineMark(x: .value("Date", item.date), y: .value("Poids", item.weight))
                                .interpolationMethod(.catmullRom)
                            PointMark(x: .value("Date", item.date), y: .value("Poids", item.weight))
                        }.frame(height: 190)
                    } else {
                        Text("Ajoute au moins deux pesées pour afficher ta courbe.")
                            .foregroundStyle(.secondary)
                    }
                    if let latest = entries.last {
                        LabeledContent("Dernier poids", value: String(format: "%.1f kg", latest.weight))
                    }
                }
                Section("Historique") {
                    ForEach(entries.reversed()) { item in
                        HStack {
                            Text(item.date.formatted(date: .abbreviated, time: .omitted))
                            Spacer()
                            Text(String(format: "%.1f kg", item.weight)).bold()
                            if let waist = item.waist {
                                Text("· \(Int(waist)) cm").foregroundStyle(.secondary)
                            }
                        }
                    }
                }
                Section("Hydratation du jour") {
                    LabeledContent("Total", value: "\(store.waterToday(profile: profile)) ml")
                    Button("+ 250 ml") { store.addWater(profile: profile, milliliters: 250) }
                    Button("+ 500 ml") { store.addWater(profile: profile, milliliters: 500) }
                }
            }.navigationTitle("Mon suivi")
        }
    }
}

struct SportView: View {
    let profile: String
    @EnvironmentObject private var health: HealthKitManager
    @EnvironmentObject private var store: MYCoachStore
    @State private var title = ""
    @State private var duration = "60"
    @State private var notes = ""

    var body: some View {
        NavigationStack {
            List {
                if profile == "Jérôme" {
                    Section("Programme musculation") {
                        Label("Upper A · Haut du corps", systemImage: "dumbbell")
                        Label("Lower A · Bas du corps", systemImage: "figure.strengthtraining.traditional")
                        Label("Upper B · Haut du corps", systemImage: "dumbbell")
                        Label("Lower B · Bas du corps", systemImage: "figure.strengthtraining.traditional")
                    }
                } else {
                    Section("Objectifs de Sandy") {
                        Label("Marche : 6 000 à 8 000 pas par jour", systemImage: "figure.walk")
                        Label("Natation : 2 séances par semaine", systemImage: "figure.pool.swim")
                    }
                }
                if profile == "Jérôme" {
                    Section("Carnet de musculation") {
                        NavigationLink {
                            ExerciseJournalView(profile: profile)
                        } label: {
                            Label("Exercices, séries, répétitions et charges", systemImage: "list.clipboard")
                        }
                    }
                }
                Section("Enregistrer une séance") {
                    TextField("Nom de la séance", text: $title)
                    TextField("Durée en minutes", text: $duration).keyboardType(.numberPad)
                    TextField("Notes (facultatif)", text: $notes)
                    Button("Ajouter à mon historique") {
                        guard !title.trimmingCharacters(in: .whitespaces).isEmpty else { return }
                        store.addTraining(profile: profile, title: title, duration: Int(duration) ?? 0, notes: notes)
                        title = ""; duration = "60"; notes = ""
                    }.disabled(title.trimmingCharacters(in: .whitespaces).isEmpty)
                }
                Section("Séances Apple Santé · 30 derniers jours") {
                    if health.workouts.isEmpty {
                        Text("Aucune séance importée pour le moment. Vérifie que Zepp enregistre bien les entraînements dans Santé.")
                            .foregroundStyle(.secondary)
                    } else {
                        ForEach(health.workouts, id: \.uuid) { workout in
                            VStack(alignment: .leading) {
                                Text(workout.workoutActivityType.name).bold()
                                Text("\(workout.startDate.formatted(date: .abbreviated, time: .shortened)) · \(Int(workout.duration / 60)) min")
                                    .font(.caption).foregroundStyle(.secondary)
                            }
                        }
                    }
                }
                Section("Mon historique MY COACH") {
                    ForEach(store.trainingEntries.filter { $0.profile == profile }.sorted { $0.date > $1.date }) { item in
                        VStack(alignment: .leading) {
                            Text(item.title).bold()
                            Text("\(item.date.formatted(date: .abbreviated, time: .omitted)) · \(item.durationMinutes) min")
                                .font(.caption).foregroundStyle(.secondary)
                            if !item.notes.isEmpty { Text(item.notes).font(.caption) }
                        }
                    }
                }
                Text("Les exercices, séries, répétitions et charges seront détaillés dans le carnet de musculation. Apple Santé ne transmet pas toujours ces informations depuis Zepp.")
                    .font(.footnote).foregroundStyle(.secondary)
            }.navigationTitle("Sport")
        }
    }
}

struct RecipesView: View {
    @EnvironmentObject private var store: MYCoachStore
    @State private var showingAdd = false
    var body: some View {
        NavigationStack {
            List {
                Section("Espace couple") {
                    Text("Recettes communes, portions ajustables pour chacun et préparation des repas.")
                        .font(.footnote).foregroundStyle(.secondary)
                }
                ForEach(store.recipes) { recipe in
                    NavigationLink {
                        RecipeDetailView(recipe: recipe)
                    } label: {
                        VStack(alignment: .leading, spacing: 5) {
                            Text(recipe.title).bold()
                            Text("\(recipe.calories) kcal · \(recipe.protein) g protéines")
                                .font(.caption).foregroundStyle(.secondary)
                        }
                    }
                }
            }
            .navigationTitle("Recettes")
            .toolbar { ToolbarItem(placement: .topBarTrailing) {
                Button { showingAdd = true } label: { Image(systemName: "plus") }
            } }
            .sheet(isPresented: $showingAdd) { AddRecipeView().environmentObject(store) }
        }
    }
}

struct RecipeDetailView: View {
    let recipe: Recipe
    var body: some View {
        List {
            Section("Valeurs indicatives") {
                LabeledContent("Calories", value: "\(recipe.calories) kcal")
                LabeledContent("Protéines", value: "\(recipe.protein) g")
            }
            Section("Ingrédients") { Text(recipe.ingredients) }
            Section("Préparation") { Text(recipe.instructions) }
        }.navigationTitle(recipe.title)
    }
}

struct AddRecipeView: View {
    @EnvironmentObject private var store: MYCoachStore
    @Environment(\.dismiss) private var dismiss
    @State private var title = ""
    @State private var ingredients = ""
    @State private var instructions = ""
    @State private var calories = ""
    @State private var protein = ""
    var body: some View {
        NavigationStack {
            Form {
                TextField("Nom de la recette", text: $title)
                TextField("Ingrédients et quantités", text: $ingredients, axis: .vertical)
                TextField("Instructions", text: $instructions, axis: .vertical)
                TextField("Calories par portion", text: $calories).keyboardType(.numberPad)
                TextField("Protéines (g)", text: $protein).keyboardType(.numberPad)
            }
            .navigationTitle("Nouvelle recette")
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Annuler") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Enregistrer") {
                        store.recipes.append(Recipe(title: title, ingredients: ingredients,
                                                    instructions: instructions,
                                                    calories: Int(calories) ?? 0, protein: Int(protein) ?? 0))
                        dismiss()
                    }.disabled(title.isEmpty)
                }
            }
        }
    }
}

struct ProfileView: View {
    @Binding var profile: String
    var body: some View {
        NavigationStack {
            List {
                Section("Espaces personnels") {
                    Picker("Profil actif", selection: $profile) {
                        Text("Jérôme").tag("Jérôme")
                        Text("Sandy").tag("Sandy")
                    }
                    Text("Chaque profil conserve ses pesées, son hydratation et son historique d'entraînement sur cet appareil.")
                        .font(.footnote).foregroundStyle(.secondary)
                }
                Section("Espace couple") {
                    Label("Recettes partagées", systemImage: "fork.knife")
                    Label("Préparation des repas", systemImage: "carrot")
                    Label("Objectifs communs", systemImage: "person.2")
                }
                Section("Confidentialité") {
                    Text("Les données de suivi sont actuellement stockées localement. Le partage entre deux iPhone nécessitera une connexion sécurisée et une base cloud.")
                        .font(.footnote).foregroundStyle(.secondary)
                }
            }.navigationTitle("Profil")
        }
    }
}
