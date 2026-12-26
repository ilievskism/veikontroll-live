// swift-tools-version: 5.9
// Navnet må være VeikontrollBakgrunn: Capacitor lager det fra npm-navnet «veikontroll-bakgrunn».
import PackageDescription

let package = Package(
    name: "VeikontrollBakgrunn",
    platforms: [.iOS(.v15)],
    products: [
        .library(name: "VeikontrollBakgrunn", targets: ["BakgrunnsvarselPlugin"])
    ],
    dependencies: [
        .package(url: "https://github.com/ionic-team/capacitor-swift-pm.git", from: "8.0.0")
    ],
    targets: [
        .target(
            name: "BakgrunnsvarselPlugin",
            dependencies: [
                .product(name: "Capacitor", package: "capacitor-swift-pm"),
                .product(name: "Cordova", package: "capacitor-swift-pm")
            ],
            path: "ios/Sources/BakgrunnsvarselPlugin")
    ]
)
