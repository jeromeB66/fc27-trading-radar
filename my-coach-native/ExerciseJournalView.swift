import SwiftUI

struct ExerciseJournalView: View {
    let profile: String
    @EnvironmentObject private var store: MYCoachStore
    @State private var session = "Upper A"
    @State private var exercise = "Chest press"
    @State private var reps = ["12", "10", "10"]
    @State private var loads = ["20", "22.5", "22.5"]
    @State private var notice = false

    private let sessions = ["Upper A", "Lower A", "Upper B", "Lower B"]
    private let exercisesBySession: [String: [String]] = [
        "Upper A": ["Chest press", "Tirage vertical", "Développé incliné Smith", "Rowing poulie assis", "Élévations latérales", "Curl biceps", "Extension triceps corde"],
        "Lower A": ["Presse à cuisses", "Leg curl assis", "Leg extension", "Hip thrust", "Mollets", "Crunch poulie"],
        "Upper B": ["Développé incliné machine", "Tirage vertical prise neutre", "Chest press convergente", "Rowing poitrine appuyée", "Oiseau machine", "Élévations latérales", "Curl biceps", "Extension triceps au-dessus de la tête"],
        "Lower B": ["Hack squat / presse", "Leg curl couché", "Fentes Smith", "Hip thrust", "Leg extension", "Mollets", "Gainage"]
    ]

    private var logs: [ExerciseLog] { store.exercises(for: profile) }

    var body: some View {
        Form {
            Section("Séance") {
                Picker("Programme", selection: $session) {
                    ForEach(sessions, id: \.self) { Text($0).tag($0) }
                }
                Picker("Exercice", selection: $exercise) {
                    ForEach(exercisesBySession[session] ?? [], id: \.self) { Text($0).tag($0) }
                }
                .onChange(of: session) { _, newValue in
                    exercise = exercisesBySession[newValue]?.first ?? ""
                }
            }
            Section("Séries") {
                ForEach(reps.indices, id: \.self) { index in
                    VStack(alignment: .leading, spacing: 8) {
                        Text("Série \(index + 1)").font(.caption.bold()).foregroundStyle(.secondary)
                        HStack {
                            VStack(alignment: .leading) {
                                Text("Répétitions").font(.caption2).foregroundStyle(.secondary)
                                TextField("10", text: $reps[index]).keyboardType(.numberPad)
                                    .textFieldStyle(.roundedBorder).frame(maxWidth: 100)
                            }
                            VStack(alignment: .leading) {
                                Text("Charge (kg)").font(.caption2).foregroundStyle(.secondary)
                                TextField("20", text: $loads[index]).keyboardType(.decimalPad)
                                    .textFieldStyle(.roundedBorder).frame(maxWidth: 120)
                            }
                        }
                    }.padding(.vertical, 4)
                }
                Button { reps.append("10"); loads.append(loads.last ?? "0") } label: {
                    Label("Ajouter une série", systemImage: "plus.circle")
                }
                Button {
                    let sets = reps.indices.map { index in
                        ExerciseSet(reps: Int(reps[index]) ?? 0,
                                    loadKg: Double(loads[index].replacingOccurrences(of: ",", with: ".")) ?? 0,
                                    completed: true)
                    }
                    store.addExerciseLog(profile: profile, session: session, exercise: exercise, sets: sets)
                    reps = ["12", "10", "10"]
                    loads = ["0", "0", "0"]
                    notice = true
                } label: {
                    Label("Enregistrer cet exercice", systemImage: "checkmark.circle.fill")
                        .frame(maxWidth: .infinity)
                }.buttonStyle(.borderedProminent)
            }
            Section("Historique récent") {
                if logs.isEmpty {
                    Text("Tes exercices enregistrés apparaîtront ici.")
                        .foregroundStyle(.secondary)
                } else {
                    ForEach(logs.prefix(40)) { log in
                        VStack(alignment: .leading, spacing: 5) {
                            HStack {
                                Text(log.exerciseName).bold()
                                Spacer()
                                Text(log.date.formatted(date: .abbreviated, time: .omitted))
                                    .font(.caption).foregroundStyle(.secondary)
                            }
                            Text("\(log.sessionName) · " + log.sets.map { "\($0.reps) × \(String(format: "%.1f", $0.loadKg)) kg" }.joined(separator: "  /  "))
                                .font(.caption).foregroundStyle(.secondary)
                        }.padding(.vertical, 3)
                    }
                }
            }
        }
        .navigationTitle("Carnet musculation")
        .alert("Exercice enregistré", isPresented: $notice) {
            Button("Continuer", role: .cancel) { }
        } message: {
            Text("Tes séries, répétitions et charges sont sauvegardées sur cet iPhone.")
        }
    }
}
