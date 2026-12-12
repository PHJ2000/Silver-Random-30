import { request } from 'node:http'
import { base, port } from './config.js'
const probe = request(
  { hostname: '127.0.0.1', port, path: '/health', headers: { host: base.host }, timeout: 3200 },
  (response) => {
    response.resume()
    if (response.statusCode !== 200) process.exitCode = 1
  },
)
probe.on('timeout', () => probe.destroy())
probe.on('error', () => {
  process.exitCode = 1
})
probe.end()
