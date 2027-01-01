import Foundation
import Combine
import HealthKit

struct WorkoutHeartRateSummary {
    let averageBPM: Double
    let maximumBPM: Double
}

struct CardioPoint: Identifiable {
    let id = UUID()
    let date: Date
    let bpm: Double
}

@MainActor
final class HealthKitManager: ObservableObject {
    @Published private(set) var isAvailable = HKHealthStore.isHealthDataAvailable()
    @Published private(set) var authorizationRequested = false
    @Published private(set) var todaySteps: Double?
    @Published private(set) var activeEnergyToday: Double?
    @Published private(set) var walkingDistanceToday: Double?
    @Published private(set) var workoutHeartRates: [UUID: WorkoutHeartRateSummary] = [:]
    @Published private(set) var restingHeartRate: Double?
    @Published private(set) var latestHeartRate: Double?
    @Published private(set) var restingHeartRateHistory: [CardioPoint] = []
    @Published private(set) var workouts: [HKWorkout] = []
    @Published private(set) var isRefreshing = false
    @Published var lastError: String?

    private let store = HKHealthStore()

    private var readTypes: Set<HKObjectType> {
        var types: Set<HKObjectType> = []
        let identifiers: [HKQuantityTypeIdentifier] = [
            .stepCount, .heartRate, .restingHeartRate,
            .activeEnergyBurned, .distanceWalkingRunning
        ]
        identifiers.compactMap { HKObjectType.quantityType(forIdentifier: $0) }
            .forEach { types.insert($0) }
        types.insert(HKObjectType.workoutType())
        return types
    }

    func requestReadAccess() async {
        guard isAvailable else {
            lastError = "Apple Santé n'est pas disponible sur cet appareil."
            return
        }
        do {
            try await store.requestAuthorization(toShare: [], read: readTypes)
            authorizationRequested = true
            await refreshToday()
        } catch {
            lastError = error.localizedDescription
        }
    }

    func refreshToday() async {
        guard isAvailable else { return }
        isRefreshing = true
        lastError = nil
        async let steps: Void = loadToday(.stepCount, unit: .count()) { todaySteps = $0 }
        async let energy: Void = loadToday(.activeEnergyBurned, unit: .kilocalorie()) { activeEnergyToday = $0 }
        async let distance: Void = loadToday(.distanceWalkingRunning, unit: .meter()) { walkingDistanceToday = $0 }
        async let resting: Void = loadRestingHeartRate()
        async let heart: Void = loadLatestHeartRate()
        async let history: Void = loadRestingHeartRateHistory()
        async let sessions: Void = loadRecentWorkouts()
        _ = await (steps, energy, distance, resting, heart, history, sessions)
        isRefreshing = false
    }

    private func loadToday(_ identifier: HKQuantityTypeIdentifier, unit: HKUnit,
                           assign: @escaping @MainActor (Double?) -> Void) async {
        guard let type = HKQuantityType.quantityType(forIdentifier: identifier) else { return }
        let start = Calendar.current.startOfDay(for: Date())
        let predicate = HKQuery.predicateForSamples(withStart: start, end: Date())
        let value: Double? = await withCheckedContinuation { continuation in
            let query = HKStatisticsQuery(quantityType: type, quantitySamplePredicate: predicate,
                                          options: .cumulativeSum) { _, result, _ in
                continuation.resume(returning: result?.sumQuantity()?.doubleValue(for: unit))
            }
            store.execute(query)
        }
        assign(value)
    }

    private func loadRestingHeartRate() async {
        restingHeartRate = await latestQuantity(.restingHeartRate, unit: HKUnit.count().unitDivided(by: .minute()))
    }

    private func loadLatestHeartRate() async {
        latestHeartRate = await latestQuantity(.heartRate, unit: HKUnit.count().unitDivided(by: .minute()))
    }

    private func latestQuantity(_ identifier: HKQuantityTypeIdentifier, unit: HKUnit) async -> Double? {
        guard let type = HKQuantityType.quantityType(forIdentifier: identifier) else { return nil }
        return await withCheckedContinuation { continuation in
            let sort = NSSortDescriptor(key: HKSampleSortIdentifierEndDate, ascending: false)
            let query = HKSampleQuery(sampleType: type, predicate: nil, limit: 1,
                                      sortDescriptors: [sort]) { _, samples, _ in
                let sample = samples?.first as? HKQuantitySample
                continuation.resume(returning: sample?.quantity.doubleValue(for: unit))
            }
            store.execute(query)
        }
    }

    private func loadRestingHeartRateHistory() async {
        guard let type = HKQuantityType.quantityType(forIdentifier: .restingHeartRate) else { return }
        let start = Calendar.current.date(byAdding: .day, value: -30, to: Date()) ?? Date()
        let predicate = HKQuery.predicateForSamples(withStart: start, end: Date())
        let sort = NSSortDescriptor(key: HKSampleSortIdentifierEndDate, ascending: true)
        restingHeartRateHistory = await withCheckedContinuation { continuation in
            let query = HKSampleQuery(sampleType: type, predicate: predicate, limit: 500,
                                      sortDescriptors: [sort]) { _, samples, _ in
                let points = (samples as? [HKQuantitySample] ?? []).map {
                    CardioPoint(date: $0.endDate,
                                bpm: $0.quantity.doubleValue(for: HKUnit.count().unitDivided(by: .minute())))
                }
                continuation.resume(returning: points)
            }
            store.execute(query)
        }
    }

    private func loadRecentWorkouts() async {
        let start = Calendar.current.date(byAdding: .day, value: -30, to: Date()) ?? Date()
        let predicate = HKQuery.predicateForSamples(withStart: start, end: Date())
        let sort = NSSortDescriptor(key: HKSampleSortIdentifierEndDate, ascending: false)
        workouts = await withCheckedContinuation { continuation in
            let query = HKSampleQuery(sampleType: .workoutType(), predicate: predicate,
                                      limit: 30, sortDescriptors: [sort]) { _, samples, _ in
                continuation.resume(returning: (samples as? [HKWorkout]) ?? [])
            }
            store.execute(query)
        }
        await loadWorkoutHeartRates()
    }

    private func loadWorkoutHeartRates() async {
        guard let type = HKQuantityType.quantityType(forIdentifier: .heartRate) else { return }
        let start = Calendar.current.date(byAdding: .day, value: -30, to: Date()) ?? Date()
        let predicate = HKQuery.predicateForSamples(withStart: start, end: Date())
        let samples: [HKQuantitySample] = await withCheckedContinuation { continuation in
            let query = HKSampleQuery(sampleType: type, predicate: predicate, limit: 20000,
                                      sortDescriptors: nil) { _, results, _ in
                continuation.resume(returning: (results as? [HKQuantitySample]) ?? [])
            }
            store.execute(query)
        }
        let bpmUnit = HKUnit.count().unitDivided(by: .minute())
        var summaries: [UUID: WorkoutHeartRateSummary] = [:]
        for workout in workouts {
            let values = samples.filter {
                $0.endDate >= workout.startDate && $0.startDate <= workout.endDate
            }.map { $0.quantity.doubleValue(for: bpmUnit) }
            if let maximum = values.max(), !values.isEmpty {
                summaries[workout.uuid] = WorkoutHeartRateSummary(
                    averageBPM: values.reduce(0, +) / Double(values.count),
                    maximumBPM: maximum
                )
            }
        }
        workoutHeartRates = summaries
    }
}

extension HKWorkoutActivityType {
    var name: String {
        switch self {
        case .walking: return "Marche"
        case .running: return "Course"
        case .cycling: return "Vélo"
        case .swimming: return "Natation"
        case .traditionalStrengthTraining: return "Musculation"
        case .functionalStrengthTraining: return "Renforcement"
        case .highIntensityIntervalTraining: return "HIIT"
        default: return "Entraînement"
        }
    }
}
