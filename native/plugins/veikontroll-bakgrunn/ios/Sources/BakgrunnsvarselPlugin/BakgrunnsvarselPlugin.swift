import Foundation
import Capacitor
import UserNotifications

/// Capacitor-plugin: varsler om farer foran deg også når skjermen er låst.
/// Nettappen sender farelista med oppdater(). Pluginen følger GPS-en selv i bakgrunnen,
/// og varsler med lokalt varsel og opplesning når appen ikke er åpen på skjermen.
/// NB: Capacitor finner klassen med første «@objc(…)» i fila. Ikke legg flere slike her.
@objc(BakgrunnsvarselPlugin)
public class BakgrunnsvarselPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "BakgrunnsvarselPlugin"
    public let jsName = "Bakgrunnsvarsel"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "start", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "stopp", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "oppdater", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "status", returnType: CAPPluginReturnPromise)
    ]

    /// Lages og brukes bare på hovedtråden (CLLocationManager krever det).
    private var motor: Varselmotor?

    private func hentMotor() -> Varselmotor {
        if let motor = motor { return motor }
        let ny = Varselmotor()
        ny.vedVarsel = { [weak self] id in
            self?.notifyListeners("varslet", data: ["id": id])
        }
        motor = ny
        return ny
    }

    /// Starter bakgrunnsvarsler. Ber om lov til varsler første gang.
    @objc func start(_ call: CAPPluginCall) {
        let lyd = call.getBool("lyd") ?? true
        UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound]) { tillatt, _ in
            DispatchQueue.main.async {
                let motor = self.hentMotor()
                motor.lyd = lyd
                motor.start()
                call.resolve(["varsler": tillatt, "bakgrunn": Varselmotor.harBakgrunnsposisjon])
            }
        }
    }

    @objc func stopp(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            self.motor?.stopp()
            UNUserNotificationCenter.current().removeAllDeliveredNotifications()
            call.resolve()
        }
    }

    /// Ny fareliste fra nettappen: [{id, lat, lon, varselKm, si, tittel, under, alle}].
    /// «varslet» er id-er nettappen allerede har lest opp, så de ikke varsles to ganger.
    @objc func oppdater(_ call: CAPPluginCall) {
        let liste = call.getArray("farer", JSObject.self) ?? []
        let farer: [Fare] = liste.compactMap { o in
            guard let id = o["id"] as? String,
                  let lat = BakgrunnsvarselPlugin.tall(o["lat"]),
                  let lon = BakgrunnsvarselPlugin.tall(o["lon"]) else { return nil }
            return Fare(id: id, lat: lat, lon: lon,
                        varselKm: BakgrunnsvarselPlugin.tall(o["varselKm"]) ?? 0,
                        si: o["si"] as? String ?? "",
                        tittel: o["tittel"] as? String ?? "Fare foran",
                        under: o["under"] as? String ?? "",
                        alleRetninger: (o["alle"] as? NSNumber)?.boolValue ?? false)
        }
        let varslet = call.getArray("varslet", String.self) ?? []
        let lyd = call.getBool("lyd")
        DispatchQueue.main.async {
            let motor = self.hentMotor()
            if let lyd = lyd { motor.lyd = lyd }
            motor.oppdater(farer: farer, varslet: varslet)
            call.resolve(["antall": farer.count])
        }
    }

    @objc func status(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            call.resolve([
                "aktiv": self.motor?.aktiv ?? false,
                "bakgrunn": Varselmotor.harBakgrunnsposisjon
            ])
        }
    }

    private static func tall(_ verdi: Any?) -> Double? {
        if let n = verdi as? NSNumber { return n.doubleValue }
        return verdi as? Double
    }
}
