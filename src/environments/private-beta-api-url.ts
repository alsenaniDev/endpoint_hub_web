const defaultPrivateBetaApiPort = 5050;

/**
 * Private Beta is loopback-only. A launcher may choose a different local API
 * port through `?apiPort=NNNN`; malformed or non-loopback values deliberately
 * fall back to the documented default rather than becoming an external URL.
 */
export function privateBetaApiUrl(search = typeof window === 'undefined' ? '' : window.location.search): string {
  const port = Number(new URLSearchParams(search).get('apiPort'));
  const validPort = Number.isInteger(port) && port >= 1024 && port <= 65535;
  return `http://127.0.0.1:${validPort ? port : defaultPrivateBetaApiPort}/api`;
}
