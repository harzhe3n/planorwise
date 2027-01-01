// swift-tools-version: 5.9
import PackageDescription

let package = Package(
    name: "PlanorwiseMobile",
    platforms: [.iOS(.v16)],
    products: [
        .library(name: "PlanorwiseMobile", targets: ["PlanorwiseMobile"])
    ],
    targets: [
        .target(
            name: "PlanorwiseMobile",
            resources: [
                .copy("Resources/www")
            ]
        )
    ]
)
