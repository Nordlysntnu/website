// One-time import of the team from the website's JSON files, with web versions of the photos (#174).
// Changes nothing when the CMS already has team members or projects. Run after npm run db:migrate.
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { getPayload } from 'payload'
import { importTeam } from '../src/lib/team-import'
if(existsSync('.env.local'))process.loadEnvFile('.env.local')
const data=new URL('../../src/features/team/data/',import.meta.url)
const read=(name:string)=>JSON.parse(readFileSync(new URL(name,data),'utf8'))
const profiles=read('members.json')
const definitions=readdirSync(new URL('projects/',data)).filter(name=>/^\d{4}\.json$/.test(name)).sort().map(name=>read('projects/'+name))
const publicDir=fileURLToPath(new URL('../../public',import.meta.url))
const {default:config}=await import('../src/payload.config')
const payload=await getPayload({config})
try{console.log(await importTeam(payload,profiles,definitions,publicDir))}finally{await payload.destroy()}
