/**
 * Starts the admin service. It loads the saved admin data, listens for requests, and
 * saves the data again when Docker stops it (SIGTERM) or Ctrl+C is pressed (SIGINT).
 */

import { createServer } from 'node:http'
import { createHandler } from './app.ts'
import { loadConfig } from './config.ts'
import { PostgresLibrary } from './library.ts'
import { AdminStore } from './store.ts'

const log = (message: string) => console.log(`[admin] ${message}`)

const config = loadConfig()
const store = new AdminStore(config.dataFile)
store.load(log)
const library = new PostgresLibrary(config.database)

const server = createServer(
  createHandler({
    apiUrl: config.apiUrl,
    jwtSecret: config.jwtSecret,
    store,
    library,
    log,
    admin: config.admin,
    adminOffReason: config.adminOffReason,
    sessionMinutes: config.sessionMinutes,
  }),
)
server.listen(config.port, () => {
  log(`Listening on port ${config.port}; passing other requests to ${config.apiUrl}.`)
  log(config.adminOffReason ?? `The admin "${config.admin?.username}" can sign in.`)
})

let stopping = false
function stop(signal: string): void {
  if (stopping) return
  stopping = true
  log(`${signal}: saving the admin data and stopping.`)
  store.save()
  server.close()
  server.closeAllConnections()
  library.close().finally(() => process.exit(0))
}
process.on('SIGTERM', () => stop('SIGTERM'))
process.on('SIGINT', () => stop('SIGINT'))
