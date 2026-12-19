import sharp from 'sharp';
import { AndroidAdb } from './adb.js';
import type { RemoteAction, RemoteControl, ScreenInfo } from '../wda-remote.js';

/** ADB-backed remote control for Android emulators and devices. */
export class AndroidRemoteControl implements RemoteControl {
    private cachedScreenInfo?: ScreenInfo;
    constructor(
        readonly deviceUdid: string,
        private readonly adb = new AndroidAdb(),
    ) {}

    async getScreenInfo(udid: string): Promise<ScreenInfo> {
        this.assertTarget(udid);
        const info = await this.adb.screenInfo(udid);
        const value = { screenSize: { width: info.width, height: info.height }, scale: 1 };
        this.cachedScreenInfo = value;
        return value;
    }

    async getScreenshot(udid: string): Promise<Buffer> {
        this.assertTarget(udid);
        return this.adb.screenshot(udid);
    }

    /** Multipart MJPEG-compatible stream built from periodic emulator screenshots. */
    async getMjpegStream(udid: string, signal?: AbortSignal): Promise<Response> {
        this.assertTarget(udid);
        const boundary = 'android-frame';
        const encoder = new TextEncoder();
        let stopped = false;
        const stream = new ReadableStream<Uint8Array>({
            start: (controller) => {
                const stop = () => {
                    stopped = true;
                    try { controller.close(); } catch { /* already closed */ }
                };
                signal?.addEventListener('abort', stop, { once: true });
                void (async () => {
                    try {
                        while (!stopped && !signal?.aborted) {
                            const png = await this.adb.screenshot(udid);
                            const frame = await sharp(png).jpeg({ quality: 72 }).toBuffer();
                            if (stopped || signal?.aborted) break;
                            controller.enqueue(encoder.encode(`--${boundary}\r\nContent-Type: image/jpeg\r\nContent-Length: ${frame.length}\r\n\r\n`));
                            controller.enqueue(new Uint8Array(frame));
                            controller.enqueue(encoder.encode('\r\n'));
                            await new Promise((resolve) => setTimeout(resolve, 700));
                        }
                    } catch (error) {
                        if (!stopped) controller.error(error);
                    } finally {
                        stopped = true;
                        signal?.removeEventListener('abort', stop);
                        try { controller.close(); } catch { /* already closed */ }
                    }
                })();
            },
            cancel: () => { stopped = true; },
        });
        return new Response(stream, {
            headers: { 'content-type': `multipart/x-mixed-replace; boundary=${boundary}`, 'cache-control': 'no-store' },
        });
    }

    async performAction(udid: string, action: RemoteAction): Promise<void> {
        this.assertTarget(udid);
        switch (action.type) {
            case 'tap':
                this.validatePoint(action.x, action.y);
                await this.adb.tap(udid, action.x, action.y);
                return;
            case 'swipe':
                this.validatePoint(action.startX, action.startY);
                this.validatePoint(action.endX, action.endY);
                await this.adb.swipe(udid, action.startX, action.startY, action.endX, action.endY, action.durationMs);
                return;
            case 'home':
                await this.adb.keyevent(udid, 3);
                return;
            case 'lock':
                await this.adb.keyevent(udid, 26);
                return;
            case 'wake':
                await this.adb.keyevent(udid, 224);
                return;
            case 'unlock':
                await this.adb.keyevent(udid, 224);
                return;
            case 'volumeUp':
                await this.adb.keyevent(udid, 24);
                return;
            case 'volumeDown':
                await this.adb.keyevent(udid, 25);
                return;
        }
    }

    async isLocked(udid: string): Promise<boolean> {
        this.assertTarget(udid);
        const value = await this.adb.shell(udid, ['dumpsys', 'window']);
        return /mDreamingLockscreen=true|isStatusBarKeyguard=true|mShowingLockscreen=true/.test(value);
    }

    private assertTarget(udid: string): void {
        if (udid !== this.deviceUdid) throw new Error('Android remote control is not configured for this device');
    }

    private validatePoint(x: number, y: number): void {
        const screen = this.cachedScreenInfo?.screenSize ?? { width: 100_000, height: 100_000 };
        if (!Number.isFinite(x) || !Number.isFinite(y) || x < 0 || y < 0 || x > screen.width || y > screen.height) {
            throw new Error('Touch coordinates are outside the Android screen');
        }
    }
}
