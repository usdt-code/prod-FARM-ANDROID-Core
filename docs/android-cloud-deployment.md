# Android cloud device workers

This repository is being ported from local iOS/WDA devices to Android virtual devices. The original scheduler, PostgreSQL schema, task envelopes, plugin IDs and task versions, dashboard workflows, API contracts, and task history are intended to remain stable.

## Target topology

- **Web/API:** existing Fastify dashboard and API.
- **Database/queue:** existing PostgreSQL and pg-boss.
- **Worker control plane:** schedules and assigns work to registered Android device workers.
- **Android worker nodes:** Linux hosts with hardware virtualization (KVM), Android Emulator, Android SDK Platform Tools (ADB), Appium with UiAutomator2, and one isolated emulator process per device.
- **Device transport:** private worker network; ADB and Appium ports are not exposed to the public internet.
- **Media and screen:** per-device media staging, screenshots, and a stream relay consumed by the existing dashboard.

## Capacity target

The initial target is 50 concurrent Android virtual devices. This is a fleet target, not a claim that one VM can run 50 emulators. Capacity must be measured on the selected cloud instance family using the intended Android image, screen resolution, app workload, and stream settings. The rollout should start with one emulator, then 5, then 10, and only scale to 50 after CPU, RAM, disk I/O, graphics, and network measurements are acceptable.

## Runtime requirements

- Linux x86_64 hosts with KVM access enabled by the cloud provider.
- A pinned Android Emulator system image and SDK Platform Tools version.
- ADB server bound to a private interface only.
- Appium with the UiAutomator2 driver installed.
- One unique ADB serial, Appium system port, and stream endpoint per emulator.
- Health checks for emulator boot completion, ADB device state, Appium /status, and screen capture.
- Worker registration and leases so a device is assigned to at most one active execution.
- Graceful shutdown and lease recovery when a node becomes unavailable.

## Security and operations

Do not publish ADB, Appium, emulator-console, or streaming ports directly to the public internet. Use private networking and authenticated control-plane access. Store credentials in the deployment secret manager, not in devices.json or source control. Apply CPU/memory limits per emulator and collect per-device health and resource metrics.

## Porting sequence

1. Add and test Android ADB discovery/control primitives.
2. Add Android device registry and supervisor while preserving the existing device identity and plugin contracts.
3. Add UiAutomator2 sessions and the Android remote-control implementation.
4. Connect the Android runtime to the existing worker, API, and dashboard.
5. Port registration checks, screen streaming, screenshots, media transfer, and coordinate calibration.
6. Port each existing task's device-specific selectors and app interactions without changing task payloads, versions, or scheduling semantics.
7. Run regression tests and staged concurrency tests before switching the default runtime.

The iOS implementation remains present during the migration until Android parity has been verified. No database migration is needed merely to add the Android discovery foundation.
