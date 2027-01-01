import SwiftUI
import Charts
import HealthKit

struct CardioView: View {
    @EnvironmentObject private var health: HealthKitManager

    var body: some View {
        NavigationStack {
            List {
                Section("Aujourd'hui") {
                    LabeledContent("Fréquence cardiaque récente",
                                   value: health.latestHeartRate.map { "\(Int($0)) bpm" } ?? "—")
                    LabeledContent("Fréquence au repos",
                                   value: health.restingHeartRate.map { "\(Int($0)) bpm" } ?? "—")
                    LabeledContent("Calories actives",
                                   value: health.activeEnergyToday.map { "\(Int($0)) kcal" } ?? "—")
                    LabeledContent("Distance marche/course",
                                   value: health.walkingDistanceToday.map { String(format: "%.2f km", $0 / 1000) } ?? "—")
                }
                Section("Fréquence au repos · 30 jours") {
                    if health.restingHeartRateHistory.isEmpty {
                        Text("Pas encore assez de relevés. Vérifie que Zepp synchronise les mesures dans Apple Santé.")
                            .foregroundStyle(.secondary)
                    } else {
                        Chart(health.restingHeartRateHistory) { point in
                            LineMark(x: .value("Date", point.date), y: .value("BPM", point.bpm))
                                .interpolationMethod(.catmullRom)
                            PointMark(x: .value("Date", point.date), y: .value("BPM", point.bpm))
                        }
                        .frame(height: 210)
                        .chartYScale(domain: .automatic(includesZero: false))
                    }
                }
                Section("Séances importées") {
                    Text("\(health.workouts.count) séance(s) enregistrée(s) sur les 30 derniers jours.")
                    ForEach(health.workouts.prefix(8), id: \.uuid) { workout in
                        HStack {
                            VStack(alignment: .leading) {
                                Text(workout.workoutActivityType.name).bold()
                                Text(workout.startDate.formatted(date: .abbreviated, time: .shortened))
                                    .font(.caption).foregroundStyle(.secondary)
                            }
                            Spacer()
                            VStack(alignment: .trailing, spacing: 3) {
                                Text("\(Int(workout.duration / 60)) min")
                                    .font(.subheadline.monospacedDigit())
                                if let hr = health.workoutHeartRates[workout.uuid] {
                                    Text("FC moy. \(Int(hr.averageBPM)) · max \(Int(hr.maximumBPM))")
                                        .font(.caption2).foregroundStyle(.secondary)
                                }
                            }
                        }
                    }
                }
                Section {
                    Button {
                        Task { await health.refreshToday() }
                    } label: {
                        Label(health.isRefreshing ? "Actualisation…" : "Actualiser les données Santé",
                              systemImage: "arrow.clockwise")
                    }.disabled(health.isRefreshing)
                }
                Text("Les données affichées sont celles qu'Apple Santé reçoit effectivement de Zepp et des autres sources autorisées. Une valeur absente ne signifie pas zéro.")
                    .font(.footnote).foregroundStyle(.secondary)
            }
            .navigationTitle("Cardio")
            .task { await health.refreshToday() }
        }
    }
}
