import { randomUUID } from 'node:crypto'
import { writeFile } from 'node:fs/promises'
import path from 'node:path'
import { getPayload } from 'payload'
if(process.env.CMS_ENV!=='local'||!process.env.NORDLYS_BROWSER_DATA_DIR||process.env.CMS_DATA_DIR!==process.env.NORDLYS_BROWSER_DATA_DIR)throw new Error('Use test:browser for isolated browser fixtures.')
const {default:config}=await import('../src/payload.config')
const {blogs}=await import('../../src/shared/data/blog')
const {importLegacy}=await import('../src/publishing/import-legacy')
const payload=await getPayload({config})
try{
  await payload.db.migrate()
  const accounts=[]
  for(const role of ['admin','publisher'] as const){
    const account={name:role==='admin'?'Browser Administrator':'Browser Publisher',role,email:role+'@browser.example.test',password:'Disposable browser password '+randomUUID(),active:true}
    await payload.create({collection:'users',context:{accountProvisioning:true},data:account})
    accounts.push(account)
  }
  await writeFile(path.join(process.env.CMS_DATA_DIR!,'accounts.json'),JSON.stringify(accounts),{mode:0o600})
  // Cell adoptions for the review list (#248): five paid, one unpaid and one cancelled.
  const now=new Date().toISOString()
  const adoption=(n:number,data:Record<string,unknown>)=>payload.create({collection:'panel-adoptions',data:{reference:'BROWSER-'+n,
    status:'paid',kind:'cells',panels:['T'+n],panelCount:1,amount:100,expiresAt:now,paidAt:now,showName:true,nameReview:'pending',...data}})
  await adoption(1,{displayName:'Kari Nordmann'})
  await adoption(2,{displayName:'Ola Nordmann',giftTo:'Per Nordmann'})
  await adoption(3,{displayName:'Eksempel AS'})
  await adoption(4,{displayName:'Anonym giver',showName:false,nameReview:'none'})
  await adoption(5,{displayName:'Gave uten celle',kind:'donation',panels:[],panelCount:0,amount:250})
  await adoption(6,{displayName:'Not paid yet',status:'pending',paidAt:null})
  await adoption(7,{displayName:'Cancelled attempt',status:'cancelled',paidAt:null})
  console.log('Legacy browser fixture:',await importLegacy(payload,blogs,path.resolve('..')))
}finally{await payload.destroy()}
