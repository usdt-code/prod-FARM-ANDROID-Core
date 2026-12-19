import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

export interface AdbOptions {
    executable?: string;
    timeoutMs?: number;
    maxBuffer?: number;
}

export interface AdbDevice {
    serial: string;
    state: 'device' | 'offline' | 'unauthorized' | 'unknown';
    details: Record<string, string>;
}

export interface AndroidScreenInfo {
    width: number;
    height: number;
    density: number;
}

export class AdbError extends Error {
    constructor(message: string, readonly serial?: string) {
        super(message);
        this.name = 'AdbError';
    }
}

/** ADB wrapper. Each operation is scoped to one serial. */
export class AndroidAdb {
    readonly executable: string;
    readonly timeoutMs: number;
    readonly maxBuffer: number;

    constructor(options: AdbOptions = {}) {
        this.executable = options.executable ?? process.env.ADB_PATH ?? 'adb';
        this.timeoutMs = options.timeoutMs ?? 15_000;
        this.maxBuffer = options.maxBuffer ?? 16 * 1024 * 1024;
    }

    private async execute(args: string[], serial?: string, timeoutMs = this.timeoutMs): Promise<Buffer> {
        const scoped = serial ? ['-s', serial, ...args] : args;
        try {
            const result = await execFileAsync(this.executable, scoped, {
                encoding: 'buffer',
                timeout: timeoutMs,
                maxBuffer: this.maxBuffer,
                windowsHide: true,
            });
            return result.stdout;
        } catch (error) {
            const detail = error instanceof Error ? error.message : String(error);
            throw new AdbError('ADB command failed' + (serial ? ' for ' + serial : '') + ': ' + detail, serial);
        }
    }

    async version(): Promise<string> {
        return (await this.execute(['version'])).toString('utf8').trim();
    }

    async devices(): Promise<AdbDevice[]> {
        return parseAdbDevices((await this.execute(['devices', '-l'])).toString('utf8'));
    }

    async connect(address: string): Promise<string> {
        if (!/^[a-zA-Z0-9.:[\\]-]+$/.test(address)) throw new Error('Invalid ADB address');
        return (await this.execute(['connect', address])).toString('utf8').trim();
    }

    async disconnect(address: string): Promise<string> {
        return (await this.execute(['disconnect', address])).toString('utf8').trim();
    }

    async shell(serial: string, args: string[], timeoutMs = this.timeoutMs): Promise<string> {
        if (!args.length || args.some((arg) => arg.includes('\0'))) throw new Error('Invalid ADB shell arguments');
        return (await this.execute(['shell', ...args], serial, timeoutMs)).toString('utf8').trim();
    }

    async property(serial: string, name: string): Promise<string> {
        if (!/^[a-zA-Z0-9._-]+$/.test(name)) throw new Error('Invalid Android property name');
        return this.shell(serial, ['getprop', name]);
    }

    async screenInfo(serial: string): Promise<AndroidScreenInfo> {
        const [sizeOutput, densityOutput] = await Promise.all([
            this.shell(serial, ['wm', 'size']),
            this.shell(serial, ['wm', 'density']),
        ]);
        const size = /(?:Physical|Override) size:\\s*(\\d+)x(\\d+)/.exec(sizeOutput);
        const density = /(?:Physical|Override) density:\\s*(\\d+)/.exec(densityOutput);
        if (!size || !density) throw new AdbError('Could not read Android screen size/density', serial);
        return { width: Number(size[1]), height: Number(size[2]), density: Number(density[1]) };
    }

    async tap(serial: string, x: number, y: number): Promise<void> {
        this.assertPoint(x, y);
        await this.shell(serial, ['input', 'tap', String(Math.round(x)), String(Math.round(y))]);
    }

    async swipe(serial: string, x1: number, y1: number, x2: number, y2: number, durationMs: number): Promise<void> {
        [x1, y1, x2, y2].forEach((value) => this.assertCoordinate(value));
        if (!Number.isInteger(durationMs) || durationMs < 0 || durationMs > 120_000) {
            throw new Error('Swipe duration must be an integer between 0 and 120000 ms');
        }
        await this.shell(serial, ['input', 'swipe', ...[x1, y1, x2, y2].map((v) => String(Math.round(v))), String(durationMs)]);
    }

    async keyevent(serial: string, key: number): Promise<void> {
        if (!Number.isInteger(key) || key < 0 || key > 300) throw new Error('Invalid Android key event');
        await this.shell(serial, ['input', 'keyevent', String(key)]);
    }

    async install(serial: string, apkPath: string): Promise<string> {
        return (await this.execute(['install', '-r', apkPath], serial, 180_000)).toString('utf8').trim();
    }

    async push(serial: string, localPath: string, remotePath: string): Promise<string> {
        return (await this.execute(['push', localPath, remotePath], serial, 180_000)).toString('utf8').trim();
    }

    async screenshot(serial: string): Promise<Buffer> {
        return this.execute(['exec-out', 'screencap', '-p'], serial, 30_000);
    }

    async launch(serial: string, packageName: string, activity?: string): Promise<void> {
        if (!/^[a-zA-Z0-9_.]+$/.test(packageName)) throw new Error('Invalid Android package name');
        if (activity && !/^[a-zA-Z0-9_.$/]+$/.test(activity)) throw new Error('Invalid Android activity');
        if (activity) await this.shell(serial, ['am', 'start', '-n', packageName + '/' + activity]);
        else await this.shell(serial, ['monkey', '-p', packageName, '-c', 'android.intent.category.LAUNCHER', '1']);
    }

    async stopApp(serial: string, packageName: string): Promise<void> {
        if (!/^[a-zA-Z0-9_.]+$/.test(packageName)) throw new Error('Invalid Android package name');
        await this.shell(serial, ['am', 'force-stop', packageName]);
    }

    async isOnline(serial: string): Promise<boolean> {
        const devices = await this.devices();
        return devices.some((device) => device.serial === serial && device.state === 'device');
    }

    private assertPoint(x: number, y: number): void {
        this.assertCoordinate(x);
        this.assertCoordinate(y);
    }

    private assertCoordinate(value: number): void {
        if (!Number.isFinite(value) || value < 0 || value > 100_000) {
            throw new Error('Invalid Android screen coordinate');
        }
    }
}

export function parseAdbDevices(output: string): AdbDevice[] {
    return output.split(/\\r?\\n/).slice(1).flatMap((line) => {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith('*')) return [];
        const match = /^(\\S+)\\s+(device|offline|unauthorized)(?:\\s+(.*))?$/.exec(trimmed);
        if (!match) return [];
        const details: Record<string, string> = {};
        for (const item of (match[3] ?? '').split(/\\s+/).filter(Boolean)) {
            const separator = item.indexOf(':');
            if (separator > 0) details[item.slice(0, separator)] = item.slice(separator + 1);
        }
        return [{ serial: match[1]!, state: match[2] as AdbDevice['state'], details }];
    });
}
