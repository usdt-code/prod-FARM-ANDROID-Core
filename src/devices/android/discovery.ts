import { AndroidAdb, type AdbDevice } from './adb.js';

export interface AndroidDevice {
    udid: string;
    name: string;
    osVersion: string;
    productType?: string;
    model?: string;
    state: AdbDevice['state'];
    transportId?: string;
}

export interface AndroidDiscoveryOptions {
    adb?: AndroidAdb;
}

/** Discovers local emulators and remote ADB-connected Android devices. */
export async function discoverAndroidDevices(options: AndroidDiscoveryOptions = {}): Promise<AndroidDevice[]> {
    const adb = options.adb ?? new AndroidAdb();
    const entries = await adb.devices();
    return Promise.all(entries.map(async (entry) => {
        const [manufacturer, model, release] = entry.state === 'device'
            ? await Promise.all([
                adb.property(entry.serial, 'ro.product.manufacturer'),
                adb.property(entry.serial, 'ro.product.model'),
                adb.property(entry.serial, 'ro.build.version.release'),
            ])
            : ['', '', ''];
        const name = [manufacturer, model].filter(Boolean).join(' ').trim() || entry.details.model || entry.serial;
        return {
            udid: entry.serial,
            name,
            osVersion: release || 'unknown',
            ...(entry.details.product ? { productType: entry.details.product } : {}),
            ...(model ? { model } : {}),
            state: entry.state,
            ...(entry.details.transport_id ? { transportId: entry.details.transport_id } : {}),
        };
    }));
}

export async function discoverAndroidDeviceIds(adb = new AndroidAdb()): Promise<string[]> {
    return (await adb.devices()).filter((device) => device.state === 'device').map((device) => device.serial);
}
