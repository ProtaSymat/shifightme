import { startBot } from './bot'

const code = process.argv[2]?.toUpperCase()
if (!code) {
  console.error('Usage : npm run bot -- CODE')
  process.exit(1)
}
const port = Number(process.env.PORT ?? 3101)
startBot({ url: `http://localhost:${port}`, code, name: 'Partenaire' })
console.log(`Bot envoyé dans la room ${code}`)
