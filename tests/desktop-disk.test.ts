import { test } from 'vitest'
import assert from 'node:assert/strict'
import { createCipheriv, createHash, pbkdf2Sync } from 'node:crypto'
import { decryptCookieRows, desktopCookiesPath } from '../src/doubao/desktop-disk.js'

function encrypt(host: string, value: string, password: string): string {
  const key = pbkdf2Sync(password, 'saltysalt', 1003, 16, 'sha1')
  const cipher = createCipheriv('aes-128-cbc', key, Buffer.alloc(16, 0x20))
  const body = Buffer.concat([createHash('sha256').update(host).digest(), Buffer.from(value, 'utf8')])
  return Buffer.concat([Buffer.from('v10'), cipher.update(body), cipher.final()]).toString('hex')
}

test('decrypts macOS v10 cookie rows with the SHA256 host prefix', () => {
  const password = 'fixture-safe-storage-password'
  const cookies = decryptCookieRows([
    { host_key: '.doubao.com', name: 'sessionid', ev: encrypt('.doubao.com', 'session-value', password) },
    { host_key: '.doubao.com', name: 'sid_tt', ev: encrypt('.doubao.com', 'tt-value', password) },
    { host_key: '.doubao.com', name: 'plain', ev: '', value: 'plain-value' },
    { host_key: '.doubao.com', name: 'broken', ev: 'deadbeef' },
  ], password, 'darwin')
  assert.equal(cookies.sessionid, 'session-value')
  assert.equal(cookies.sid_tt, 'tt-value')
  assert.equal(cookies.plain, 'plain-value')
  assert.equal(cookies.broken, undefined)
})

test('only macOS has a known disk cookie path in this fork', () => {
  assert.match(desktopCookiesPath('darwin', '/home/fixture') ?? '', /Library\/Application Support\/Doubao\/Default\/Cookies$/)
  assert.equal(desktopCookiesPath('win32', 'C:/fixture'), undefined)
})
