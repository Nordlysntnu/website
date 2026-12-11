import { test, expect, type Page } from '@playwright/test'
import { readFile, mkdir } from 'node:fs/promises'
import path from 'node:path'
// The Cell adoptions list and edit view (#248). The adoptions are made by scripts/setup-browser.ts.
const dataDir=process.env.NORDLYS_BROWSER_DATA_DIR!
type Account={name:string;email:string;password:string;role:string}
const accounts:Account[]=JSON.parse(await readFile(path.join(dataDir,'accounts.json'),'utf8'))
const admin=accounts.find(a=>a.role==='admin')!
const shots=process.env.NORDLYS_SCREENSHOT_DIR||path.join(dataDir,'screenshots')
await mkdir(shots,{recursive:true})
async function login(page:Page){
  await page.goto('/admin/login')
  await page.getByLabel(/^Email/i).fill(admin.email)
  await page.locator('input[type="password"]').fill(admin.password)
  await page.getByRole('button',{name:/^Log ?in$/i}).click()
  await expect(page.getByRole('heading',{name:/Good stories|Your next story/})).toBeVisible()
}
async function review(page:Page,reference:string){
  const response=await page.request.get('/api/panel-adoptions?depth=0&where[reference][equals]='+reference,{headers:{Origin:'http://127.0.0.1:3010'}})
  expect(response.ok()).toBe(true)
  return (await response.json()).docs[0]?.nameReview
}
const row=(page:Page,name:string)=>page.getByRole('row').filter({hasText:name})

test('Cell adoptions: paid by default, empty cells, Approve and Hide, and the diploma link (#248)',async({page})=>{
  await login(page)
  await page.goto('/admin/collections/panel-adoptions')
  await expect(page.getByText('Showing paid adoptions.')).toBeVisible()
  await expect(page.locator('table tbody tr')).toHaveCount(5)
  await expect(page.getByText('Not paid yet')).toHaveCount(0)
  await expect(page.locator('table')).not.toContainText('<No ')
  await expect(row(page,'Eksempel AS')).toContainText('Company?')
  await expect(row(page,'Anonym giver').getByRole('button')).toHaveCount(0)
  await page.screenshot({path:path.join(shots,'adoptions-list-before.png'),fullPage:true})

  await row(page,'Kari Nordmann').getByRole('button',{name:'Approve'}).click()
  await expect(row(page,'Kari Nordmann')).toContainText('Approved')
  await expect.poll(()=>review(page,'BROWSER-1')).toBe('approved')

  let warning=''
  page.once('dialog',dialog=>{warning=dialog.message();void dialog.accept()})
  await row(page,'Ola Nordmann').getByRole('button',{name:'Hide'}).click()
  await expect(row(page,'Ola Nordmann')).toContainText('Hidden')
  expect(warning).toContain('Vipps business portal')
  await expect.poll(()=>review(page,'BROWSER-2')).toBe('hidden')
  await page.screenshot({path:path.join(shots,'adoptions-list-after.png'),fullPage:true})

  await page.getByRole('link',{name:'Show all attempts'}).click()
  await expect(page.locator('table tbody tr')).toHaveCount(7)
  await expect(page.getByText('Not paid yet')).toBeVisible()
  await page.getByRole('link',{name:'Show paid adoptions'}).click()
  await expect(page.locator('table tbody tr')).toHaveCount(5)

  await row(page,'Eksempel AS').getByRole('link',{name:'Eksempel AS'}).click()
  const diploma=page.getByRole('link',{name:'Open diploma'})
  await expect(diploma).toHaveAttribute('href',/\/adopt\/diploma\?reference=BROWSER-3$/)
  await expect(page.getByRole('button',{name:'Hide and save'})).toBeVisible()
  await page.screenshot({path:path.join(shots,'adoption-edit.png'),fullPage:true})
  await page.getByRole('button',{name:'Approve and save'}).click()
  await expect.poll(()=>review(page,'BROWSER-3')).toBe('approved')
  await expect(page.getByRole('button',{name:'Hide and save'})).toBeVisible()
  await expect(page.getByRole('button',{name:'Approve and save'})).toHaveCount(0)

  await page.goto('/admin/collections/panel-adoptions')
  await row(page,'Gave uten celle').getByRole('link',{name:'Gave uten celle'}).click()
  await expect(page.getByRole('button',{name:'Approve and save'})).toBeVisible()
  await expect(page.getByRole('link',{name:'Open diploma'})).toHaveCount(0)
})
