function ipv4Groups(value) {
  if (typeof value !== 'string') return null;
  const parts = value.split('.');
  if (parts.length !== 4) return null;
  const groups = [];
  for (const part of parts) {
    if (!/^(?:0|[1-9][0-9]{0,2})$/u.test(part)) return null;
    const number = Number(part);
    if (number > 255) return null;
    groups.push(number);
  }
  return groups;
}

function ipv6Groups(value) {
  if (typeof value !== 'string' || !value || value.includes('[') || value.includes(']')) return null;
  const scopeIndex = value.indexOf('%');
  if (scopeIndex >= 0) {
    if (scopeIndex !== value.lastIndexOf('%') || !/^[A-Za-z0-9.-]+$/u.test(value.slice(scopeIndex + 1))) return null;
  }
  let address = scopeIndex >= 0 ? value.slice(0, scopeIndex) : value;
  if (address.includes('.')) {
    const separator = address.lastIndexOf(':');
    if (separator < 0) return null;
    const ipv4 = ipv4Groups(address.slice(separator + 1));
    if (!ipv4) return null;
    const high = ((ipv4[0] << 8) | ipv4[1]).toString(16);
    const low = ((ipv4[2] << 8) | ipv4[3]).toString(16);
    address = `${address.slice(0, separator)}:${high}:${low}`;
  }

  const compressionIndex = address.indexOf('::');
  if (compressionIndex !== address.lastIndexOf('::')) return null;
  const compressed = compressionIndex >= 0;
  const leftText = compressed ? address.slice(0, compressionIndex) : address;
  const rightText = compressed ? address.slice(compressionIndex + 2) : '';
  const left = leftText ? leftText.split(':') : [];
  const right = rightText ? rightText.split(':') : [];
  const groupCount = left.length + right.length;
  if (compressed ? groupCount >= 8 : groupCount !== 8) return null;
  const groups = [...left, ...Array(compressed ? 8 - groupCount : 0).fill('0'), ...right];
  if (groups.length !== 8 || groups.some((group) => !/^[0-9a-f]{1,4}$/iu.test(group))) return null;
  return groups.map((group) => Number.parseInt(group, 16));
}

/** Return 4 for IPv4, 6 for IPv6, and 0 for invalid input. */
export function getIpAddressFamily(value) {
  if (ipv4Groups(value)) return 4;
  if (ipv6Groups(value)) return 6;
  return 0;
}
