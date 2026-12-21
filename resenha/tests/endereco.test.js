import { test } from 'node:test';
import assert from 'node:assert/strict';
import { enderecoPublico, ipsLocais } from '../server/endereco.js';

const v4 = (address, internal = false) => ({ family: 'IPv4', address, internal });

test('num Windows com placas virtuais, escolhe o Wi-Fi', () => {
  const placas = {
    'VirtualBox Host-Only Network': [v4('192.168.56.1')],
    'vEthernet (WSL)': [v4('172.20.0.1')],
    'Ethernet': [v4('169.254.10.2')],
    'Wi-Fi': [{ family: 'IPv6', address: 'fe80::1', internal: false }, v4('192.168.0.15')],
    'Loopback Pseudo-Interface 1': [v4('127.0.0.1', true)],
  };
  assert.equal(ipsLocais(placas)[0], '192.168.0.15');
  assert.equal(enderecoPublico({ porta: 3000, publicUrl: '', placas }), 'http://192.168.0.15:3000');
});

test('sem rede, cai para localhost', () => {
  assert.equal(enderecoPublico({ porta: 3000, publicUrl: undefined, placas: {} }), 'http://localhost:3000');
});

test('PUBLIC_URL manda, mesmo digitada com sobras', () => {
  const casos = ['https://abc.trycloudflare.com', ' https://abc.trycloudflare.com/ ', 'abc.trycloudflare.com', '"https://abc.trycloudflare.com"'];
  for (const publicUrl of casos) {
    assert.equal(enderecoPublico({ porta: 3000, publicUrl }), 'https://abc.trycloudflare.com');
  }
});
