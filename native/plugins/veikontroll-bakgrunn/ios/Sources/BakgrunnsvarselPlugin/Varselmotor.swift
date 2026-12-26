import Foundation
import CoreLocation
import UserNotifications
import AVFoundation
import UIKit

/// En fare som kan varsles med låst skjerm. Lista kommer fra hazards() i nettappen.
struct Fare {
    let id: String
    let lat: Double
    let lon: Double
    /// Varsle når faren er nærmere enn dette (km). 0 betyr aldri.
    let varselKm: Double
    /// Det som leses opp, for eksempel «Fotoboks».
    let si: String
    let tittel: String
    let under: String
    /// Gjelder uansett kjøreretning (fjelloverganger, Politiloggen med omtrentlig sted).
    let alleRetninger: Bool
}

/// Følger posisjonen også når skjermen er låst, og varsler når en fare foran deg er nær nok.
/// Samme regler som kjøremodus i nettappen: innen 55° av kjøreretningen, eller nærmere enn 250 m.
/// Mens appen er åpen på skjermen, varsler nettappen selv, så motoren holder seg stille.
final class Varselmotor: NSObject, CLLocationManagerDelegate, AVSpeechSynthesizerDelegate {
    private let posisjon = CLLocationManager()
    private let tale = AVSpeechSynthesizer()
    /// CLBackgroundActivitySession (iOS 17+) holder bakgrunnsposisjonen i live.
    private var bakgrunnsokt: AnyObject?
    private var farer: [Fare] = []
    private var varslet: [String: Date] = [:]
    private var kurs: CLLocationDirection?
    private var forrige: CLLocation?
    private(set) var aktiv = false
    var lyd = true
    var vedVarsel: ((String) -> Void)?

    override init() {
        super.init()
        posisjon.delegate = self
        posisjon.desiredAccuracy = kCLLocationAccuracyBestForNavigation
        posisjon.activityType = .automotiveNavigation
        posisjon.distanceFilter = 15
        posisjon.pausesLocationUpdatesAutomatically = false
        tale.delegate = self
    }

    /// allowsBackgroundLocationUpdates krasjer appen hvis «location» mangler i UIBackgroundModes.
    static var harBakgrunnsposisjon: Bool {
        let moduser = Bundle.main.object(forInfoDictionaryKey: "UIBackgroundModes") as? [String] ?? []
        return moduser.contains("location")
    }

    func start() {
        if posisjon.authorizationStatus == .notDetermined {
            posisjon.requestWhenInUseAuthorization()
        }
        if Varselmotor.harBakgrunnsposisjon {
            posisjon.allowsBackgroundLocationUpdates = true
            posisjon.showsBackgroundLocationIndicator = true
        }
        if #available(iOS 17.0, *), bakgrunnsokt == nil {
            bakgrunnsokt = CLBackgroundActivitySession()
        }
        posisjon.startUpdatingLocation()
        aktiv = true
    }

    func stopp() {
        posisjon.stopUpdatingLocation()
        if Varselmotor.harBakgrunnsposisjon {
            posisjon.allowsBackgroundLocationUpdates = false
        }
        if #available(iOS 17.0, *) {
            (bakgrunnsokt as? CLBackgroundActivitySession)?.invalidate()
        }
        bakgrunnsokt = nil
        aktiv = false
        forrige = nil
        kurs = nil
        tale.stopSpeaking(at: .immediate)
    }

    func oppdater(farer nye: [Fare], varslet ider: [String]) {
        farer = nye
        let naa = Date()
        for id in ider where varslet[id] == nil {
            varslet[id] = naa
        }
    }

    // MARK: - Posisjon

    func locationManager(_ manager: CLLocationManager, didUpdateLocations locations: [CLLocation]) {
        guard let her = locations.last, her.horizontalAccuracy >= 0, her.horizontalAccuracy <= 100 else { return }
        if her.course >= 0 && her.speed > 2 {
            kurs = her.course
        } else if let forrige = forrige, her.distance(from: forrige) > 15 {
            kurs = Varselmotor.retning(fra: forrige.coordinate, til: her.coordinate)
        }
        if forrige == nil || her.distance(from: forrige!) > 15 {
            forrige = her
        }
        let naa = Date()
        varslet = varslet.filter { naa.timeIntervalSince($0.value) < 30 * 60 }

        guard UIApplication.shared.applicationState != .active else { return }

        // Bare den nærmeste nye faren per posisjon, så opplesningene ikke går i hverandre.
        var nermest: (fare: Fare, km: Double)?
        for fare in farer where fare.varselKm > 0 && varslet[fare.id] == nil {
            let km = her.distance(from: CLLocation(latitude: fare.lat, longitude: fare.lon)) / 1000
            guard km <= fare.varselKm, foran(fare, km: km, fra: her.coordinate) else { continue }
            if nermest == nil || km < nermest!.km {
                nermest = (fare: fare, km: km)
            }
        }
        if let treff = nermest {
            varsle(treff.fare, km: treff.km)
        }
    }

    func locationManager(_ manager: CLLocationManager, didFailWithError error: Error) {
        // Mistet GPS en stund. CLLocationManager prøver videre av seg selv.
    }

    private func foran(_ fare: Fare, km: Double, fra her: CLLocationCoordinate2D) -> Bool {
        guard !fare.alleRetninger, km >= 0.25, let kurs = kurs else { return true }
        let mot = Varselmotor.retning(fra: her, til: CLLocationCoordinate2D(latitude: fare.lat, longitude: fare.lon))
        return Varselmotor.vinkel(mot, kurs) <= 55
    }

    static func retning(fra a: CLLocationCoordinate2D, til b: CLLocationCoordinate2D) -> Double {
        let f1 = a.latitude * .pi / 180
        let f2 = b.latitude * .pi / 180
        let dl = (b.longitude - a.longitude) * .pi / 180
        let y = sin(dl) * cos(f2)
        let x = cos(f1) * sin(f2) - sin(f1) * cos(f2) * cos(dl)
        return (atan2(y, x) * 180 / .pi + 360).truncatingRemainder(dividingBy: 360)
    }

    static func vinkel(_ a: Double, _ b: Double) -> Double {
        let d = abs(a - b).truncatingRemainder(dividingBy: 360)
        return d > 180 ? 360 - d : d
    }

    /// Samme som sayDist() i nettappen: «800 meter», «2,5 kilometer».
    static func avstandTekst(_ km: Double) -> String {
        let meter = km * 1000
        if meter < 1000 {
            return "\(max(100, Int((meter / 100).rounded()) * 100)) meter"
        }
        let halve = (km * 2).rounded() / 2
        let tekst = halve == halve.rounded()
            ? String(Int(halve))
            : String(format: "%.1f", halve).replacingOccurrences(of: ".", with: ",")
        return tekst + " kilometer"
    }

    // MARK: - Varsel og opplesning

    private func varsle(_ fare: Fare, km: Double) {
        varslet[fare.id] = Date()
        let avstand = Varselmotor.avstandTekst(km)
        let setning = fare.alleRetninger ? "\(fare.si), cirka \(avstand) unna" : "\(fare.si) om \(avstand)"

        let innhold = UNMutableNotificationContent()
        innhold.title = fare.tittel
        let naar = fare.alleRetninger ? "Cirka \(avstand) unna" : "Om \(avstand)"
        innhold.body = fare.under.isEmpty ? naar : "\(naar) · \(fare.under)"
        innhold.sound = .default
        innhold.threadIdentifier = "fare"
        let foresporsel = UNNotificationRequest(identifier: "fare-" + fare.id, content: innhold, trigger: nil)
        UNUserNotificationCenter.current().add(foresporsel, withCompletionHandler: nil)

        if lyd { si(setning) }
        vedVarsel?(fare.id)
    }

    private func si(_ tekst: String) {
        let okt = AVAudioSession.sharedInstance()
        try? okt.setCategory(.playback, mode: .spokenAudio, options: [.mixWithOthers, .duckOthers])
        try? okt.setActive(true)
        let ytring = AVSpeechUtterance(string: tekst)
        ytring.voice = AVSpeechSynthesisVoice(language: "nb-NO")
        ytring.rate = AVSpeechUtteranceDefaultSpeechRate * 1.05
        tale.speak(ytring)
    }

    func speechSynthesizer(_ synthesizer: AVSpeechSynthesizer, didFinish utterance: AVSpeechUtterance) {
        // Slipp musikken opp igjen når opplesningen er ferdig.
        if !synthesizer.isSpeaking {
            try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation)
        }
    }
}
