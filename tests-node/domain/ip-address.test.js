import test from 'node:test';
import assert from 'node:assert/strict';
import { isIP } from 'node:net';
import { getIpAddressFamily } from '../../src/domain/ip-address.js';

test('IP address familyはNode標準判定とIPv4・IPv6の境界で一致する', () => {
  const addresses = [
    '', '127.0.0.1', '0.0.0.0', '255.255.255.255', '256.0.0.1', '01.2.3.4', '1.2.3', '1.2.3.4.5',
    '::', '::1', '1::', '2001:4860:4860::8888', 'ffff:ffff:ffff:ffff:ffff:ffff:ffff:ffff',
    '::ffff:192.0.2.1', '0:0:0:0:0:0:0:1', '1:2:3:4:5:6:7:8', '1:2:3:4:5:6:7',
    '1:2:3:4:5:6:7:8:9', '1::2::3', 'gggg::1', 'fe80::1%eth0', 'fe80::1%1',
    'fe80::1%eth-0', 'fe80::1%eth.0', 'fe80::1%', 'fe80::1%a b', 'fe80::1%eth_0',
    'fe80::1%eth0%foo', '[::1]',
  ];
  for (const address of addresses) {
    assert.equal(getIpAddressFamily(address), isIP(address), `IP family mismatch: ${address}`);
  }

  const generated = [];
  for (const octet of ['', '0', '00', '01', '1', '255', '256', '999', '+1', '-1', '0x1']) {
    generated.push(`${octet}.1.2.3`, `1.${octet}.2.3`, `1.2.${octet}.3`, `1.2.3.${octet}`);
  }
  const groupValues = ['', '0', '1', 'ffff', '10000', 'gggg'];
  for (let count = 0; count <= 9; count += 1) {
    const groups = Array.from({ length: count }, (_, index) => index % 2 ? '1' : 'a');
    generated.push(groups.join(':'), `::${groups.join(':')}`, `${groups.join(':')}::`);
    for (let split = 0; split <= count; split += 1) {
      generated.push(`${groups.slice(0, split).join(':')}::${groups.slice(split).join(':')}`);
    }
  }
  for (const group of groupValues) generated.push(`${group}:1:2:3:4:5:6:7`, `1:2:3:4:5:6:7:${group}`);
  for (const address of generated) {
    assert.equal(getIpAddressFamily(address), isIP(address), `Generated IP family mismatch: ${address}`);
  }
});

test('IP family判定はNode platform moduleをDomain network rulesから切り離す', async () => {
  const { readFile } = await import('node:fs/promises');
  for (const file of ['mcp-server.js', 'mcp-oauth-metadata.js', 'openapi.js', 'web-research.js']) {
    const source = await readFile(new URL(`../../src/domain/${file}`, import.meta.url), 'utf8');
    assert.doesNotMatch(source, /node:net/u, `${file} should use the pure Domain IP parser`);
  }
});
