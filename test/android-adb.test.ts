import test from 'node:test';
import assert from 'node:assert/strict';

import { parseAdbDevices } from '../src/devices/android/adb.js';

test('parses emulator, remote ADB and unavailable device states', () => {
    const devices = parseAdbDevices([
        'List of devices attached',
        'emulator-5554 device product:sdk_gphone64_x86_64 model:Pixel_7 transport_id:1',
        '10.0.0.8:5555 device product:sdk_gphone64_x86_64 model:Cloud_Android transport_id:2',
        'emulator-5556 offline',
        'ZY22 unauthorized usb:1-2',
        '* daemon started successfully *',
        '',
    ].join('\n'));

    assert.equal(devices.length, 4);
    assert.equal(devices[0]?.serial, 'emulator-5554');
    assert.equal(devices[0]?.state, 'device');
    assert.equal(devices[0]?.details.model, 'Pixel_7');
    assert.equal(devices[1]?.serial, '10.0.0.8:5555');
    assert.equal(devices[2]?.state, 'offline');
    assert.equal(devices[3]?.state, 'unauthorized');
});

test('ignores malformed lines and adb daemon chatter', () => {
    assert.deepEqual(parseAdbDevices('List of devices attached\n* daemon not running\nnot-a-device\n'), []);
});
