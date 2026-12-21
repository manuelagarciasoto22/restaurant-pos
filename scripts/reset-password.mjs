// Sets a new password for a POS user, for when nobody can log in.
// Run it on the restaurant's computer, with the app closed:
//
//   npm run reset-password                 → lists the users
//   npm run reset-password -- veronica     → asks for veronica's new password
//
// It needs access to the computer itself, which is the real protection: whoever
// can run this can also copy the database file.
//
// The hash format MUST match src/main/security/password.ts.

/* eslint-disable @typescript-eslint/explicit-function-return-type -- plain JS script, no types */

import { randomBytes, scryptSync } from 'node:crypto'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { createInterface } from 'node:readline'
import Database from 'better-sqlite3'

const KEY_LENGTH = 64
const OPTIONS = { N: 16384, r: 8, p: 1 }

function hashPassword(password) {
  const salt = randomBytes(16)
  const key = scryptSync(password, salt, KEY_LENGTH, OPTIONS)
  return `scrypt$${salt.toString('base64')}$${key.toString('base64')}`
}

// Same folder Electron uses for app.getPath('userData') on Windows.
function defaultDatabasePath() {
  const appData = process.env.APPDATA
  if (!appData) throw new Error('No se encontró la carpeta APPDATA')
  return join(appData, 'restaurant-pos', 'restaurant.db')
}

// One reader for every question, with a queue: lines that arrive before their
// question is asked are kept instead of lost. Typed characters are never echoed.
function createPrompt() {
  const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: true })
  rl._writeToOutput = () => {}
  const lines = []
  const waiting = []
  rl.on('line', (line) => {
    const resolve = waiting.shift()
    if (resolve) resolve(line)
    else lines.push(line)
  })
  const askHidden = (question) => {
    process.stdout.write(question)
    return new Promise((resolve) => {
      const done = (line) => {
        process.stdout.write('\n')
        resolve(line)
      }
      if (lines.length > 0) done(lines.shift())
      else waiting.push(done)
    })
  }
  return { askHidden, close: () => rl.close() }
}

async function main() {
  const args = process.argv.slice(2)
  const dbFlag = args.indexOf('--db')
  const dbPath = dbFlag >= 0 ? args[dbFlag + 1] : defaultDatabasePath()
  const username = args.find((arg, i) => !arg.startsWith('--') && args[i - 1] !== '--db')

  if (!existsSync(dbPath)) {
    console.error(`No existe la base de datos: ${dbPath}`)
    process.exit(1)
  }
  const db = new Database(dbPath)

  if (!username) {
    const users = db
      .prepare(
        `select u.username, u.name, r.name as role, u.is_active as active
         from users u join roles r on r.id = u.role_id order by u.name`
      )
      .all()
    console.log('Usuarios:')
    for (const user of users) {
      console.log(
        `  ${user.username}  (${user.name}, ${user.role}${user.active ? '' : ', inactivo'})`
      )
    }
    console.log('\nPara cambiar una contraseña: npm run reset-password -- <usuario>')
    return
  }

  const user = db
    .prepare('select id, name from users where username = ?')
    .get(username.trim().toLowerCase())
  if (!user) {
    console.error(
      `No existe el usuario "${username}". Corre el comando sin usuario para ver la lista.`
    )
    process.exit(1)
  }

  const prompt = createPrompt()
  const password = await prompt.askHidden(`Nueva contraseña para ${user.name}: `)
  const confirmation = await prompt.askHidden('Repítela: ')
  prompt.close()

  if (password.length < 6) {
    console.error('La contraseña debe tener mínimo 6 caracteres. No se cambió nada.')
    process.exit(1)
  }
  if (password !== confirmation) {
    console.error('Las contraseñas no coinciden. No se cambió nada.')
    process.exit(1)
  }

  const now = new Date().toISOString()
  db.prepare('update users set password_hash = ?, is_active = 1, updated_at = ? where id = ?').run(
    hashPassword(password),
    now,
    user.id
  )
  console.log(`Listo: ${user.name} ya puede entrar con su nueva contraseña.`)
}

main().catch((error) => {
  console.error(error.message)
  process.exit(1)
})
