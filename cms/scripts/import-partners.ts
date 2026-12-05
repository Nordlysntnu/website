// One-time import of the partners that were written into the website, with their logos (#175).
// Changes nothing when the CMS already has partners. Run after npm run db:migrate.
import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { getPayload } from 'payload'
import { importPartners } from '../src/lib/partner-import'
import { partnerList } from '../../src/features/partners/partner-list.mjs'
if(existsSync('.env.local'))process.loadEnvFile('.env.local')
const logoDir=fileURLToPath(new URL('../../src/features/partners/sponsor-logos',import.meta.url))
const {default:config}=await import('../src/payload.config')
const payload=await getPayload({config})
try{console.log(await importPartners(payload,partnerList,logoDir))}finally{await payload.destroy()}
