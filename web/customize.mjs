import {t} from "./insight.mjs"
import {applyBrand} from "./screens.mjs"

export function customize(doc,{get,el,row,button,save}){
  let rules=[],version=-1,logo="",products=[],dirty=false
  const status=get("brandStatus"),submit=get("brandSave")
  function preview(){
    dirty=true
    const img=get("logoPreview")
    img.hidden=!logo
    if(logo) img.src=logo
    status.textContent=""
  }
  get("accent").onchange=get("footerMessage").oninput=preview
  get("logoFile").onchange=async e=>{
    const file=e.target.files[0]
    if(!file) return
    submit.disabled=true
    try{
      if(file.size>8000000 || !["image/jpeg","image/png","image/webp"].includes(file.type)) throw Error()
      const source=await createImageBitmap(file)
      const canvas=doc.createElement("canvas")
      const scale=Math.min(1,84/Math.max(source.width,source.height))
      canvas.width=Math.max(1,Math.round(source.width*scale))
      canvas.height=Math.max(1,Math.round(source.height*scale))
      canvas.getContext("2d").drawImage(source,0,0,canvas.width,canvas.height)
      source.close()
      logo=canvas.toDataURL("image/png")
      preview()
    }catch{status.textContent=t("Choisissez une image PNG, JPEG ou WebP de moins de 8 Mo.","Choose a PNG, JPEG or WebP image under 8 MB.")}
    finally{submit.disabled=false;e.target.value=""}
  }
  get("clearLogo").onclick=()=>{logo="";preview()}
  function show(){
    const name=id=>products.find(p=>p.sku===id)?.name??id
    get("pairs").replaceChildren(...rules.map(([a,b],i)=>row(el("b",name(a)+" → "+name(b)),
      button(t("Retirer","Remove"),()=>{rules.splice(i,1);preview();show()}))))
  }
  get("pairAdd").onclick=()=>{
    const a=get("trigger").value,b=get("suggested").value
    if(!a || !b || a===b || rules.length>=32 || rules.some(([x,y])=>x===a && y===b)){
      status.textContent=t("Choisissez une autre paire. Limite de 32.","Choose a different pair. Limit of 32.")
      return
    }
    rules.push([a,b]);preview();show()
  }
  get("identityForm").onsubmit=e=>{
    e.preventDefault()
    return save(submit,"preferences",{version,logo,rules,accent:get("accent").value,footer:get("footerMessage").value.trim()},()=>{
      dirty=false;status.textContent=t("Préférences enregistrées.","Preferences saved.")
    })
  }
  function load(settings,catalog){
    applyBrand(doc,settings.brand)
    products=catalog
    for(const select of [get("trigger"),get("suggested")]){
      const prev=select.value
      select.replaceChildren(...catalog.map(p=>{
        const o=el("option",p.name+" · "+p.sku);o.value=p.sku;o.selected=prev===p.sku;return o
      }))
    }
    if(dirty || settings.version===version) return
    const brand=settings.brand??{}
    version=settings.version
    rules=settings.rules.slice()
    for(const o of get("accent").querySelectorAll("option")) o.selected=o.value===(brand.accent??"pine")
    get("footerMessage").value=brand.footer??""
    logo=brand.logo??""
    get("logoPreview").hidden=!logo
    if(logo) get("logoPreview").src=logo
    show()
  }
  return load
}
