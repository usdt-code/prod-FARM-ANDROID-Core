import { createRequire } from 'node:module';

import { modelNameForProductType } from './coordinates.js';
import { discoverAndroidDevices, discoverAndroidDeviceIds } from './android/discovery.js';

const require = createRequire(import.meta.url);
interface IosUtilities {
    getConnectedDevices(): Promise<string[]>;
    getDeviceName(udid: string): Promise<string>;
    getOSVersion(udid: string): Promise<string>;
    getDeviceInfo(udid: string): Promise<{ ProductType?: string; HardwareModel?: string }>;
}
const { utilities } = require('appium-ios-device') as { utilities: IosUtilities };

export interface Device {
    platform?: 'ios' | 'android';
    name: string;
    osVersion: string;
    udid: string;
    productType?: string;
    hardwareModel?: string;
    modelName?: string;
}

export async function discoverConnectedDevices(): Promise<Device[]> {
    const [iosUdids, androidDevices] = await Promise.all([
        utilities.getConnectedDevices(),
        discoverAndroidDevices().catch(() => []),
    ]);
    const iosDevices = await Promise.all(iosUdids.map(async (udid) => {
        const [name, osVersion, info] = await Promise.all([
            utilities.getDeviceName(udid), utilities.getOSVersion(udid), utilities.getDeviceInfo(udid),
        ]);
        const modelName = modelNameForProductType(info.ProductType);
        return {
            name, osVersion, udid,
            ...(info.ProductType ? { productType: info.ProductType } : {}),
            ...(info.HardwareModel ? { hardwareModel: info.HardwareModel } : {}),
            ...(modelName ? { modelName } : {}),
        };
    }));
    const android: Device[] = androidDevices.filter(({ state }) => state === 'device').map((device) => ({
        platform: 'android' as const,
        name: device.name,
        osVersion: device.osVersion,
        udid: device.udid,
        ...(device.productType ? { productType: device.productType } : {}),
        ...(device.model ? { hardwareModel: device.model } : {}),
        modelName: device.name,
    }));
    return [...iosDevices, ...android];
}

export async function discoverConnectedDeviceUdids(): Promise<string[]> {
    const [ios, android] = await Promise.all([
        utilities.getConnectedDevices(),
        discoverAndroidDeviceIds().catch(() => []),
    ]);
    return [...new Set([...ios, ...android])];
}
