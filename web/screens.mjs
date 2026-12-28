// Create the window during the click, then hand off only a limited access key.
export async function launchScreen(request,scope){
  const w=window.open("about:blank","_blank")
  if(!w) throw Error(document.documentElement.lang==="en"?"Allow this site's pop-ups.":"Autorisez les fenêtres de ce site.")
  w.opener=null
  try {
    const {token}=await request("screens",{scope})
    w.location.replace("/"+scope+"?lang="+document.documentElement.lang+"#"+token)
  } catch(error){w.close();throw error}
}

export function drawQR(canvas,data) {
  canvas.hidden=!globalThis.qrcode
  if(canvas.hidden) return
  const qr=globalThis.qrcode(0,"M")
  qr.addData(data)
  qr.make()
  const count=qr.getModuleCount(),size=(count+8)*8
  canvas.width=canvas.height=size
  const ctx=canvas.getContext("2d")
  ctx.fillStyle="white";ctx.fillRect(0,0,size,size);ctx.fillStyle="black"
  for (let y=0;y<count;y++) for (let x=0;x<count;x++) if (qr.isDark(y,x)) ctx.fillRect((x+4)*8,(y+4)*8,8,8)
}

export function applyBrand(doc,brand){
  const colors={pine:"#103e35",berry:"#8e2549",ocean:"#164e78",plum:"#543775",clay:"#87431b"}
  const color=colors[brand?.accent]
  if(color) doc.body.style.setProperty("--restaurant",color)
  else doc.body.style.removeProperty?.("--restaurant")
  for(const img of doc.querySelectorAll("img[data-logo]")){
    img.hidden=!brand?.logo
    if(brand?.logo) img.src=brand.logo
    else img.removeAttribute("src")
  }
  const footer=doc.getElementById("receiptFooter")
  if(footer) footer.textContent=brand?.footer??""
}
