// Validation for administrator-supplied meal and kitchen image URLs (L-05).
//
// The server never fetches these URLs. It only checks that what is stored can be
// shown safely by the app: HTTPS, no embedded credentials, no local or private
// network destinations, and (when IMAGE_ALLOWED_HOSTS is set) an approved host.

const MAX_LENGTH = 1000;

const invalid = (field, reason) =>
  Object.assign(new Error(`Enter a valid ${field}: ${reason}`), { status: 400, code: 'INVALID_IMAGE_URL' });

function ipv4Parts(host) {
  const parts = host.split('.');
  if (parts.length !== 4 || parts.some((part) => !/^\d{1,3}$/.test(part))) return null;
  const numbers = parts.map(Number);
  return numbers.every((n) => n <= 255) ? numbers : null;
}

// True for loopback, private, link-local, carrier-grade NAT, unspecified, multicast
// and reserved IPv4 ranges, and the IPv6 equivalents.
export function privateAddress(host) {
  const v4 = ipv4Parts(host);
  if (v4) {
    const [a, b] = v4;
    return (
      a === 0 ||
      a === 10 ||
      a === 127 ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 192 && b === 0) ||
      (a === 198 && (b === 18 || b === 19)) ||
      a >= 224
    );
  }
  if (host.startsWith('[') && host.endsWith(']')) {
    const v6 = host.slice(1, -1).toLowerCase();
    if (v6 === '::' || v6 === '::1') return true;
    if (/^f[cd][0-9a-f]{2}:/.test(v6)) return true; // unique local fc00::/7
    if (/^fe[89ab][0-9a-f]:/.test(v6)) return true; // link-local fe80::/10
    if (/^ff[0-9a-f]{2}:/.test(v6)) return true; // multicast
    const mapped = v6.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
    if (mapped) return privateAddress(mapped[1]);
    const mappedHex = v6.match(/^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/);
    if (mappedHex) {
      const high = parseInt(mappedHex[1], 16),
        low = parseInt(mappedHex[2], 16);
      return privateAddress(`${high >> 8}.${high & 255}.${low >> 8}.${low & 255}`);
    }
    return false;
  }
  return false;
}

const localHostname = (host) =>
  host === 'localhost' ||
  host.endsWith('.localhost') ||
  host.endsWith('.local') ||
  host.endsWith('.internal') ||
  host.endsWith('.lan') ||
  host.endsWith('.home.arpa') ||
  !host.includes('.');

// IMAGE_ALLOWED_HOSTS: comma-separated exact hosts ("images.example.com") or
// suffixes starting with a dot (".cdn.example.com").
export function allowedHostsFrom(env = process.env) {
  return (env.IMAGE_ALLOWED_HOSTS ?? '')
    .split(',')
    .map((entry) => entry.trim().toLowerCase())
    .filter(Boolean);
}

export function hostApproved(host, allowed) {
  if (!allowed.length) return true;
  return allowed.some((entry) => (entry.startsWith('.') ? host.endsWith(entry) : host === entry));
}

export function validateImageUrl(value, field = 'image URL', env = process.env) {
  if (typeof value !== 'string' || !value.trim()) throw invalid(field, 'a URL is required.');
  const raw = value.trim();
  if (raw.length > MAX_LENGTH) throw invalid(field, `use at most ${MAX_LENGTH} characters.`);
  if (/[\s\u0000-\u001f\u007f\\]/.test(raw)) throw invalid(field, 'the URL contains unsupported characters.');
  let url;
  try {
    url = new URL(raw);
  } catch {
    throw invalid(field, 'the URL is malformed.');
  }
  if (url.protocol !== 'https:') throw invalid(field, 'only https:// image addresses are accepted.');
  if (url.username || url.password || raw.slice(8).split(/[/?#]/)[0].includes('@'))
    throw invalid(field, 'the URL must not contain credentials.');
  if (url.port && url.port !== '443') throw invalid(field, 'custom ports are not accepted.');
  const host = url.hostname.toLowerCase().replace(/\.$/, '');
  if (!host || localHostname(host) || privateAddress(host))
    throw invalid(field, 'local and private network addresses are not accepted.');
  if (!hostApproved(host, allowedHostsFrom(env))) throw invalid(field, 'this image host is not approved.');
  return url.toString();
}
