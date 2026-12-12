import { config } from 'dotenv'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createHash } from 'node:crypto'
const folder = path.dirname(fileURLToPath(import.meta.url))
export const root = path.resolve(folder, '../..')
if (process.env.NODE_ENV !== 'test')
  config({ path: [path.join(root, 'server', '.env'), path.join(root, '.env')], quiet: true })
export const port = Number(process.env.PORT || 8080)
export const dataDir = path.resolve(process.env.SILVER_DATA || path.join(root, 'data'))
export const base = new URL(process.env.PUBLIC_ORIGIN || 'http://localhost:' + port)
export const key = process.env.API_KEY || ''
export const local = ['127.0.0.1', 'localhost'].includes(base.hostname)
export const timezone = process.env.TZ || 'Asia/Seoul'
export const secure = base.protocol === 'https:'
export const hash = (text: string) => createHash('sha256').update(text).digest('hex')
if (
  key.length > 512 ||
  !Number.isInteger(port) ||
  port < 1 ||
  port > 65535 ||
  (!local && (!secure || key.length < 24)) ||
  (!secure && base.protocol !== 'http:') ||
  base.username ||
  base.password ||
  base.pathname !== '/' ||
  base.hash ||
  base.search
)
  throw Error('외부 서비스는 HTTPS 주소와 24자 이상의 API_KEY가 필요합니다.')
new Intl.DateTimeFormat('ko', { timeZone: timezone })
