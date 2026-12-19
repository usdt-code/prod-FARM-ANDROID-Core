import { remote, type Browser } from 'webdriverio';

/** Build explicit UiAutomator2 capabilities for a registered Android target. */
export function androidAppiumCapabilities(
    udid: string,
    options: { appPackage?: string; appActivity?: string; noReset?: boolean } = {},
): WebdriverIO.Capabilities & Record<string, unknown> {
    if (!udid.trim()) throw new Error('An Android device serial is required');
    const capabilities: WebdriverIO.Capabilities & Record<string, unknown> = {
        platformName: 'Android',
        'appium:automationName': 'UiAutomator2',
        'appium:udid': udid,
        'appium:deviceName': udid,
        'appium:noReset': options.noReset ?? true,
        'appium:newCommandTimeout': 180,
        'appium:autoGrantPermissions': false,
    };
    if (options.appPackage) capabilities['appium:appPackage'] = options.appPackage;
    if (options.appActivity) capabilities['appium:appActivity'] = options.appActivity;
    return capabilities;
}

/** Open a standard Appium session against the configured private Appium server. */
export async function createAndroidAppiumSession(
    udid: string,
    options: { appPackage?: string; appActivity?: string; noReset?: boolean } = {},
): Promise<Browser> {
    return remote({
        protocol: process.env.APPIUM_PROTOCOL === 'https' ? 'https' : 'http',
        hostname: process.env.APPIUM_HOST ?? '127.0.0.1',
        port: Number(process.env.APPIUM_PORT ?? 4725),
        path: process.env.APPIUM_BASE_PATH ?? '/',
        logLevel: 'warn',
        capabilities: androidAppiumCapabilities(udid, options),
    });
}
