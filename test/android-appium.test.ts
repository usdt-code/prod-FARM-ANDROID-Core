import test from 'node:test';
import assert from 'node:assert/strict';

import { androidAppiumCapabilities } from '../src/devices/android/appium.js';

test('Android Appium capabilities target UiAutomator2 and the exact ADB serial', () => {
    const capabilities = androidAppiumCapabilities('emulator-5554', {
        appPackage: 'com.example.testapp',
        appActivity: '.MainActivity',
    });
    assert.equal(capabilities.platformName, 'Android');
    assert.equal(capabilities['appium:automationName'], 'UiAutomator2');
    assert.equal(capabilities['appium:udid'], 'emulator-5554');
    assert.equal(capabilities['appium:appPackage'], 'com.example.testapp');
    assert.equal(capabilities['appium:appActivity'], '.MainActivity');
    assert.equal(capabilities['appium:noReset'], true);
});

test('Android Appium capabilities reject an empty device serial', () => {
    assert.throws(() => androidAppiumCapabilities('  '), /serial is required/);
});
