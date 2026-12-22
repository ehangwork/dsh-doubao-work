/**
 * Read the logged-in Doubao desktop client's cookie jar from disk.
 *
 * This is the no-client-process path: macOS stores the Chromium cookie
 * database encrypted with a key in Keychain ("Doubao Safe Storage"). Reading
 * it needs neither the desktop app running nor its DevTools port. Only macOS
 * is implemented; other platforms fall back to the signed desktop bridge.
 */
import { execFile } from 'node:child_process';
import { createDecipheriv, createHash, pbkdf2Sync } from 'node:crypto';
import { homedir } from 'node:os';
import { join } from 'node:path';
const EXEC_TIMEOUT_MS = 15_000;
function run(file, args, signal) {
    return new Promise((resolve, reject) => {
        execFile(file, [...args], { encoding: 'utf8', maxBuffer: 8 * 1024 * 1024, timeout: EXEC_TIMEOUT_MS, signal }, (error, stdout) => {
            if (error)
                reject(error);
            else
                resolve(stdout);
        });
    });
}
export function desktopCookiesPath(platform = process.platform, home = homedir()) {
    if (platform !== 'darwin')
        return undefined;
    return join(home, 'Library', 'Application Support', 'Doubao', 'Default', 'Cookies');
}
/** Decrypt the Chromium cookie rows (v10/v11, macOS PBKDF2 + AES-CBC). */
export function decryptCookieRows(rows, password, platform = process.platform) {
    if (platform !== 'darwin')
        throw new Error('当前系统不支持从磁盘解密豆包客户端 Cookie。');
    const key = pbkdf2Sync(password, 'saltysalt', 1003, 16, 'sha1');
    const out = {};
    for (const row of rows) {
        if (typeof row?.name !== 'string' || !row.name)
            continue;
        if (row.value) {
            out[row.name] = row.value;
            continue;
        }
        let buf = Buffer.from(row.ev ?? '', 'hex');
        if (buf.length < 4)
            continue;
        const version = buf.subarray(0, 3).toString();
        if (version !== 'v10' && version !== 'v11')
            continue;
        buf = buf.subarray(3);
        try {
            const decipher = createDecipheriv('aes-128-cbc', key, Buffer.alloc(16, 0x20));
            let plain = Buffer.concat([decipher.update(buf), decipher.final()]);
            // Cookie DB schema >= 24 prefixes the plaintext with SHA256(host_key).
            const hostHash = createHash('sha256').update(row.host_key).digest();
            if (plain.length >= 32 && plain.subarray(0, 32).equals(hostHash))
                plain = plain.subarray(32);
            out[row.name] = plain.toString('utf8');
        }
        catch { /* A malformed or foreign row must not hide the rest of the jar. */ }
    }
    return out;
}
/**
 * Return the Cookie header for *.doubao.com from the logged-in desktop client.
 * Returns undefined when no usable login cookie is present.
 */
export async function readDesktopCookieHeader(options = {}) {
    const platform = options.platform ?? process.platform;
    const db = desktopCookiesPath(platform, options.home);
    if (!db)
        return undefined;
    const password = (await run('security', ['find-generic-password', '-s', 'Doubao Safe Storage', '-w'], options.signal)).trim();
    if (!password)
        return undefined;
    const raw = await run('sqlite3', ['-json', db, "select host_key,name,hex(encrypted_value) as ev from cookies where host_key like '%doubao%'"], options.signal);
    let rows;
    try {
        rows = raw.trim() ? JSON.parse(raw) : [];
    }
    catch {
        rows = [];
    }
    if (!Array.isArray(rows) || rows.length === 0)
        return undefined;
    const cookies = decryptCookieRows(rows, password, platform);
    const pairs = Object.entries(cookies).filter(([name, value]) => /^[!#$%&'*+.^_`|~0-9a-z-]+$/i.test(name) && typeof value === 'string' && value.length > 0 && !/[\r\n;]/.test(value));
    const cookie = pairs.map(([name, value]) => `${name}=${value}`).join('; ');
    if (!/(?:^|;\s*)(?:sessionid|sessionid_ss|sid_guard|sid_tt)=/.test(cookie))
        return undefined;
    return cookie;
}
//# sourceMappingURL=desktop-disk.js.map