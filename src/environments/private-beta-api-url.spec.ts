import { privateBetaApiUrl } from './private-beta-api-url';

describe('Private Beta loopback API URL', () => {
  it('uses the documented loopback default without a port override', () => {
    expect(privateBetaApiUrl('')).toBe('http://127.0.0.1:5050/api');
  });

  it('accepts only a valid local port override', () => {
    expect(privateBetaApiUrl('?apiPort=5051')).toBe('http://127.0.0.1:5051/api');
    expect(privateBetaApiUrl('?apiPort=80')).toBe('http://127.0.0.1:5050/api');
    expect(privateBetaApiUrl('?apiPort=https://outside.invalid')).toBe('http://127.0.0.1:5050/api');
  });
});
