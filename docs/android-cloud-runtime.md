# Android cloud runtime (port plan)

This branch keeps the existing task/plugin/database/API contracts and adds an Android execution target. The first cloud milestone is a single Linux host with Android SDK, KVM acceleration, ADB, Appium 2 + UiAutomator2, PostgreSQL, and the existing web/worker processes.

## Runtime requirements

- Linux x86_64 host with hardware virtualization/KVM enabled (verify `/dev/kvm` before provisioning).
- Node.js 22+, Java 17, Android command-line tools, platform-tools, and a pinned Android system image.
- Appium UiAutomator2 driver installed with `npm run appium:install-uiautomator2`.
- PostgreSQL and the existing database migrations.
- Persistent volumes for PostgreSQL, `.scheduler-data/assets`, device registry/secrets, and logs.

## Device capacity

Do not assume that 50 emulators fit on one EC2 instance. Capacity depends on image/API level, RAM per emulator, vCPU contention, graphics mode, and workload. Start with one disposable emulator and measure boot time, idle/active RSS, CPU, screenshot latency, and task throughput. Scale with measured per-emulator resource use; use multiple hosts when a single host becomes saturated.

## Security and cost guardrails

- No public ADB listener. Bind ADB to the private host/network and restrict security groups to the minimum required sources.
- Do not place AWS keys, GitHub tokens, app credentials, or device secrets in the repository or workflow logs.
- Use GitHub OIDC for deployment identity; never use long-lived AWS access keys in GitHub secrets.
- Provisioning templates are not applied automatically. No EC2 instances are launched by this repository change.
- Require explicit approval before creating paid compute, NAT gateways, load balancers, or persistent disks.

## Current migration boundary

The repository has preliminary ADB discovery helpers and an existing UiAutomator2 install script. The production device registry, remote-control routing, registration wizard, video streaming, and TikTok plugin are still being adapted to Android. Passing CI does not mean the Android runtime is production-ready. Keep iOS behavior available until Android parity tests pass.

## Registering a test emulator (manual bootstrap)

Until the Android registration UI is implemented, an Android emulator can be added to the private, git-ignored `devices.json` registry after it is visible in `adb devices`:

```json
[
  {
    "platform": "android",
    "name": "Android Emulator 01",
    "udid": "emulator-5554",
    "pluginData": {}
  }
]
```

Use the exact serial returned by ADB. Do not commit `devices.json`; it is runtime state and may contain sensitive device configuration. The Android remote-control adapter supports screenshots, touch/swipe, home, lock/wake key events, and basic lock-state detection. Its dashboard stream converts screenshots to JPEG frames. An ADB wake event is not a secure lock-screen bypass.

## Remaining implementation work

- Android registration now has a separate readiness path: ADB connection, Appium reachability, UiAutomator2 session creation, and screenshot capture are checked without invoking Xcode/WDA. The existing dashboard can use the normal prepare/verify/finalize actions; Android prepare runs the UiAutomator2 verification path. A physical Android device or emulator is tagged with its platform and saved as an Android registry entry.
- The worker's generic device operations have an ADB path. Plugin subprocesses now receive `ANDROID_UDID`, `ANDROID_PLATFORM`, and `APPIUM_AUTOMATION_NAME=UiAutomator2` for Android targets. A reusable `createAndroidAppiumSession()` helper and capability tests are available; individual plugins must explicitly adopt this helper before they can run Android-specific app workflows. UiAutomator2 installation alone does not port iOS-specific task code.
- Existing TikTok task modules still depend on WDA/XCUITest and are not Android-compatible. This branch does not claim feature parity for those modules.
- Add end-to-end tests for the dashboard registration routes and a real emulator-backed registration run before treating this as production-ready. The generic verification does not launch or interact with a social app, and it does not validate plugin-specific workflows.
