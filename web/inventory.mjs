import {t} from "./insight.mjs"

export function stockroom({get,el,row,button,save}){
  let editing,items=[],links=[],products=[],dish,dirty=false
  const select=get("recipeDish")
  function edit(item,add=false){
    editing=item
    get("rawMode").textContent=add?t("Réapprovisionner","Refill"):item?t("Corriger le stock","Adjust count"):t("Nouvel ingrédient","New ingredient")
    get("rawName").readOnly=get("rawUnit").disabled=!!item
    get("rawName").value=item?.name??""
    for(const option of get("rawUnit").querySelectorAll("option")) option.selected=option.value===(item?.unit??"pc")
    get("rawUnits").value=add?"":String(item?.units??"")
    get("rawAmount").textContent=add?t("Quantité ajoutée","Quantity to add"):t("Quantité comptée","Counted quantity")
    get("rawForm").dataset.mode=add?"add":"set"
    get("rawReason").value=add?t("Réapprovisionnement","Refill"):""
    get("rawForm").hidden=false
    get(item?"rawUnits":"rawName").focus?.()
  }
  get("addRaw").onclick=()=>edit()
  get("rawClose").onclick=()=>get("rawForm").hidden=true
  get("rawForm").onsubmit=e=>{
    e.preventDefault()
    return save(get("rawSubmit"),"ingredient",{name:get("rawName").value.trim(),unit:get("rawUnit").value??"pc",
      units:Number(get("rawUnits").value),version:editing?.version??0,
      reason:get("rawReason").value,mode:get("rawForm").dataset.mode},()=>get("rawForm").hidden=true)
  }
  const parts=()=>[...get("recipeItems").querySelectorAll("input")].filter(node=>Number(node.value)>0)
    .map(node=>({name:node.dataset.name,amount:Number(node.value)}))
  function quote(){
    const chosen=parts()
    let limit=Infinity
    for(const part of chosen){
      if(!Number.isSafeInteger(part.amount)){get("recipeQuote").textContent="—";return}
      const item=items.find(i=>i.name===part.name)
      limit=Math.min(limit,Math.floor(item.units/part.amount))
    }
    get("recipeQuote").textContent=chosen.length?t("Portions possibles · ","Possible portions · ")+limit:t("Aucun ingrédient lié.","No ingredients linked.")
  }
  function load(){
    dirty=false
    dish=products.find(p=>p.sku===select.value)??products[0]
    if(!dish) return
    const chosen=links.filter(p=>p.sku===dish.sku)
    get("recipeItems").replaceChildren(...items.map(item=>{
      const label=el("label",item.name+" · "+item.unit)
      const input=el("input","")
      input.type="number";input.min="0";input.step="1";input.dataset.name=item.name
      input.value=String(chosen.find(p=>p.name===item.name)?.amount??0)
      input.oninput=()=>{dirty=true;quote()}
      label.append(input)
      return label
    }))
    quote()
  }
  select.onchange=get("loadRecipe").onclick=load
  get("recipeForm").onsubmit=e=>{
    e.preventDefault()
    return save(get("recipeSubmit"),"recipe",{sku:dish.sku,version:dish.version,parts:parts()},()=>{
      dirty=false
      get("recipeFeedback").textContent=t("Recette enregistrée.","Recipe saved.")
    })
  }
  return (catalog,inventory)=>{
    if(!inventory) return
    items=inventory.items
    links=inventory.links
    products=catalog.filter(p=>!p.parts)
    get("rawList").replaceChildren(...items.map(item=>row(el("b",item.name),
      el("span",item.units+" "+item.unit,item.units?"":"danger"),
      button(t("Réapprovisionner","Refill"),()=>edit(item,true)),button(t("Corriger","Adjust"),()=>edit(item)))))
    get("rawMoves").replaceChildren(...inventory.movements.map(m=>row(el("span",m.name+" · "+m.local.replace("T"," ")),
      el("span",m.ticketId?t("Vente","Sale"):m.reason),el("b",(m.delta>0?"+":"")+m.delta+" → "+m.balance+" "+m.unit))))
    get("recipeForm").hidden=!items.length || !products.length
    if(!dirty){
      const selected=select.value
      select.replaceChildren(...products.map(p=>{
        const o=el("option",p.name+" · "+p.sku);o.value=p.sku;o.selected=selected===p.sku;return o
      }))
      load()
    }else quote()
  }
}
