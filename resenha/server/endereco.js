// Descobre o endereço que os celulares devem abrir.
import { networkInterfaces } from 'node:os';

const PLACA_VIRTUAL = /vethernet|virtualbox|vbox|vmware|vmnet|docker|^br-|^veth|virbr|wsl|hyper-v|tailscale|zerotier|hamachi|^tun|^tap|^utun|vpn/i;
const PLACA_WIFI = /wi-?fi|wlan|^wl|wireless|^en0$/i;

function nota(nome, ip) {
  let pontos = 0;
  if (/^(192\.168|10|172\.(1[6-9]|2\d|3[01]))\./.test(ip)) pontos += 4;
  if (PLACA_WIFI.test(nome)) pontos += 1;
  if (PLACA_VIRTUAL.test(nome)) pontos -= 8;
  if (/^192\.168\.56\./.test(ip)) pontos -= 8; // rede padrão do VirtualBox
  if (/^169\.254\./.test(ip)) pontos -= 8; // placa sem rede
  return pontos;
}

/** IPs deste computador, do mais provável de funcionar na sala para o menos. */
export function ipsLocais(placas = networkInterfaces()) {
  return Object.entries(placas)
    .flatMap(([nome, enderecos]) => enderecos
      .filter(({ family, internal }) => family === 'IPv4' && !internal)
      .map(({ address }) => ({ ip: address, pontos: nota(nome, address) })))
    .sort((a, b) => b.pontos - a.pontos)
    .map(({ ip }) => ip);
}

/** PUBLIC_URL manda, se existir (túnel). Senão, usa o IP da rede local. */
export function enderecoPublico({ porta, publicUrl = process.env.PUBLIC_URL, placas } = {}) {
  const informado = publicUrl?.trim().replace(/^["']|["']$/g, '').replace(/\/+$/, '');
  if (informado) return /^https?:\/\//i.test(informado) ? informado : `https://${informado}`;
  const [ip = 'localhost'] = ipsLocais(placas);
  return `http://${ip}:${porta}`;
}
