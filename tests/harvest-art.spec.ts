import { expect, test } from '@playwright/test'

test('the fleet keeps clear portrait edges and distinct damage, cargo and shield states',async({page})=>{
  await page.route('**/hangar',route=>route.fulfill({contentType:'text/html',body:'<body></body>'}))
  await page.goto('/hangar')
  const errors=await page.evaluate(async()=>{
    const art='/src/view/harvestArt.ts',units='/src/view/harvestUnits.ts',pixels='/src/view/harvestPixels.ts'
    const {machinePortrait}:typeof import('../src/view/harvestArt')=await import(art)
    const {walker,wyrm,drone,sentinel}:typeof import('../src/view/harvestUnits')=await import(units)
    const {Pixels,paints,fleet,foundry}:typeof import('../src/view/harvestPixels')=await import(pixels)
    const errors:string[]=[]
    const roles=['mother','harvester','sentinel','cage','probe','walker','drone','wyrm','forge','yard','relay'] as const
    for(const role of roles){
      const frames=new Set<string>()
      for(const tick of [0,29,57]){
        const sheet=machinePortrait(role,tick),g=sheet.getContext('2d')!
        frames.add(sheet.toDataURL())
        const {width,height}=sheet
        // The presentation canvas is scaled about its foot pin. Check the
        // outer rows in device coordinates, including the highest wing beat.
        g.resetTransform()
        const data=g.getImageData(0,0,width,height).data
        if(!data.some(v=>v))errors.push(role+' empty')
        g.clearRect(1,1,width-2,height-2)
        if(g.getImageData(0,0,width,height).data.some(v=>v))errors.push(role+' clipped')
      }
      if(frames.size===1)errors.push(role+' frozen')
      if(frames.has(machinePortrait(role,29,true).toDataURL()))errors.push(role+' allegiance')
    }
    // Compare the bodies alone. Changing the health bar or alarm text
    // must not count as a visible overload or an open cargo claw.
    const b=new Pixels(),forge=paints.get(foundry)!,ship=paints.get(fleet)!
    function changed(name:string,draw:(active:boolean)=>void){
      b.clear();draw(false)
      const before=b.image.data.slice()
      b.clear();draw(true)
      if(!before.some((v,i)=>v!==b.image.data[i]))errors.push(name)
    }
    changed('broken cannon',broken=>walker(b,forge,0,0,broken))
    changed('scorch',casting=>wyrm(b,forge,0,Number(casting)))
    changed('cargo',loaded=>drone(b,forge,0,loaded))
    changed('copied skill',repair=>sentinel(b,ship,0,0,repair?'repair':'shield'))
    return errors
  })
  expect(errors).toEqual([])
})
