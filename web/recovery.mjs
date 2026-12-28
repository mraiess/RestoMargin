import {tr} from "./language.mjs"
export function recoveryControls(document,request,hash) {
  const get=id=>document.getElementById(id)
  if (get("recovery").hidden) return
  for (const [id,purpose] of [["forgot","reset"],["verify","verify"]]) {
    get(id).onclick=async ()=>{
      const email=get("email").value.trim()
      if (!email) {
        get("delivery").textContent=tr("Indiquez votre adresse e-mail.")
        return
      }
      get(id).disabled=true
      try {
        await request("request-link",{email,purpose})
        get("delivery").textContent=tr("Si ce compte est éligible, vous recevrez un e-mail.")
      } catch(error) {get("delivery").textContent=error.message}
      finally {get(id).disabled=false}
    }
  }
  const link=/^#(reset|verify)=([0-9a-f]{64})$/.exec(hash??"")
  if (!link) return
  const password=link[1]==="reset"
  get("auth").hidden=true
  get("linkForm").hidden=false
  get("newPasswordLabel").hidden=!password
  get("newPassword").required=password
  get("linkTitle").textContent=password?tr("Réinitialiser le mot de passe"):tr("Vérifier votre adresse")
  get("back").onclick=()=>{
    get("newPassword").value=""
    get("auth").hidden=false
    get("linkForm").hidden=true
  }
  get("linkForm").onsubmit=async event=>{
    event.preventDefault()
    get("confirmLink").disabled=true
    try {
      const data={code:link[2]}
      if (password) data.password=get("newPassword").value
      await request("consume-link",data)
      get("newPassword").value=""
      get("newPasswordLabel").hidden=get("confirmLink").hidden=true
      get("linkStatus").textContent=password?tr("Mot de passe modifié. Reconnectez-vous."):tr("Adresse vérifiée.")
    } catch {
      get("linkStatus").textContent=tr("Lien invalide ou expiré. Demandez un nouveau lien.")
      get("confirmLink").disabled=false
    }
  }
}
