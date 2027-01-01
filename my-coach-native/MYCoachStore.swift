import Foundation
import Combine

struct BodyEntry: Identifiable, Codable {
    var id = UUID()
    var profile: String
    var date: Date
    var weight: Double
    var waist: Double?
    var hips: Double?
    var chest: Double?
    var arm: Double?
    var thigh: Double?
}

struct HydrationEntry: Identifiable, Codable {
    var id = UUID()
    var profile: String
    var date: Date
    var milliliters: Int
}

struct TrainingEntry: Identifiable, Codable {
    var id = UUID()
    var profile: String
    var date: Date
    var title: String
    var durationMinutes: Int
    var notes: String
}

struct ExerciseSet: Identifiable, Codable {
    var id = UUID()
    var reps: Int
    var loadKg: Double
    var completed: Bool
}

struct ExerciseLog: Identifiable, Codable {
    var id = UUID()
    var profile: String
    var sessionName: String
    var exerciseName: String
    var date: Date
    var sets: [ExerciseSet]
}

struct Recipe: Identifiable, Codable {
    var id = UUID()
    var title: String
    var ingredients: String
    var instructions: String
    var calories: Int
    var protein: Int
}

@MainActor
final class MYCoachStore: ObservableObject {
    @Published var bodyEntries: [BodyEntry] = [] { didSet { save(bodyEntries, key: "bodyEntries") } }
    @Published var hydrationEntries: [HydrationEntry] = [] { didSet { save(hydrationEntries, key: "hydrationEntries") } }
    @Published var trainingEntries: [TrainingEntry] = [] { didSet { save(trainingEntries, key: "trainingEntries") } }
    @Published var exerciseLogs: [ExerciseLog] = [] { didSet { save(exerciseLogs, key: "exerciseLogs") } }
    @Published var recipes: [Recipe] = [] { didSet { save(recipes, key: "recipes") } }

    init() {
        bodyEntries = load([BodyEntry].self, key: "bodyEntries") ?? []
        hydrationEntries = load([HydrationEntry].self, key: "hydrationEntries") ?? []
        trainingEntries = load([TrainingEntry].self, key: "trainingEntries") ?? []
        exerciseLogs = load([ExerciseLog].self, key: "exerciseLogs") ?? []
        recipes = load([Recipe].self, key: "recipes") ?? Self.starterRecipes
    }

    func addWater(profile: String, milliliters: Int) {
        hydrationEntries.append(HydrationEntry(profile: profile, date: Date(), milliliters: milliliters))
    }

    func waterToday(profile: String) -> Int {
        hydrationEntries.filter { $0.profile == profile && Calendar.current.isDateInToday($0.date) }
            .reduce(0) { $0 + $1.milliliters }
    }

    func addBody(profile: String, weight: Double, waist: Double? = nil, hips: Double? = nil,
                 chest: Double? = nil, arm: Double? = nil, thigh: Double? = nil) {
        bodyEntries.append(BodyEntry(profile: profile, date: Date(), weight: weight,
                                     waist: waist, hips: hips, chest: chest, arm: arm, thigh: thigh))
    }

    func addTraining(profile: String, title: String, duration: Int, notes: String) {
        trainingEntries.append(TrainingEntry(profile: profile, date: Date(), title: title,
                                             durationMinutes: duration, notes: notes))
    }

    func addExerciseLog(profile: String, session: String, exercise: String, sets: [ExerciseSet]) {
        exerciseLogs.append(ExerciseLog(profile: profile, sessionName: session,
                                        exerciseName: exercise, date: Date(), sets: sets))
    }

    func entries(for profile: String) -> [BodyEntry] {
        bodyEntries.filter { $0.profile == profile }.sorted { $0.date < $1.date }
    }

    func exercises(for profile: String) -> [ExerciseLog] {
        exerciseLogs.filter { $0.profile == profile }.sorted { $0.date > $1.date }
    }

    private func save<T: Encodable>(_ value: T, key: String) {
        guard let data = try? JSONEncoder().encode(value) else { return }
        UserDefaults.standard.set(data, forKey: "mycoach.\(key)")
    }

    private func load<T: Decodable>(_ type: T.Type, key: String) -> T? {
        guard let data = UserDefaults.standard.data(forKey: "mycoach.\(key)") else { return nil }
        return try? JSONDecoder().decode(type, from: data)
    }

    static let starterRecipes: [Recipe] = [
        Recipe(title: "Poulet, riz et légumes", ingredients: "Poulet, riz basmati, courgettes, huile d'olive, épices.",
               instructions: "Cuire le riz. Faire dorer le poulet puis cuire les légumes. Assembler et assaisonner.",
               calories: 560, protein: 48),
        Recipe(title: "Saumon et pommes de terre", ingredients: "Saumon, pommes de terre, haricots verts, citron.",
               instructions: "Cuire les pommes de terre et les haricots. Cuire le saumon au four ou à la poêle. Ajouter le citron.",
               calories: 610, protein: 38),
        Recipe(title: "Bowl fromage blanc et fruits", ingredients: "Fromage blanc, flocons d'avoine, fruit de saison, amandes.",
               instructions: "Verser le fromage blanc, ajouter les flocons, les fruits coupés et les amandes.",
               calories: 390, protein: 27)
    ]
}
