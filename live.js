// Inventario en vivo (Firebase Firestore). Sin configuración, no hace nada.
let cfg;try{cfg=(await import('./firebase-config.js')).default}catch{}
if(cfg&&cfg.apiKey&&window.CF){
  const B='https://www.gstatic.com/firebasejs/10.14.1/';
  try{
    const [{initializeApp},{getAuth,signInAnonymously,onAuthStateChanged},{getFirestore,collection,onSnapshot,doc,runTransaction,serverTimestamp}]=
      await Promise.all([import(B+'firebase-app.js'),import(B+'firebase-auth.js'),import(B+'firebase-firestore.js')]);
    const app=initializeApp(cfg),auth=getAuth(app),db=getFirestore(app);
    const user=await new Promise((res,rej)=>{let first=true;onAuthStateChanged(auth,u=>{if(u)res(u);else if(first){first=false;signInAnonymously(auth).catch(rej)}})});
    const HOLD=30*60*1000;
    onSnapshot(collection(db,'u'),snap=>{
      const m={};
      snap.forEach(d=>{const x=d.data({serverTimestamps:'estimate'});m[d.id]={s:x.s,by:x.by,until:(x.t?x.t.toMillis():Date.now())+HOLD}});
      CF.apply(m,user.uid);
    },err=>console.warn('live',err));
    CF.set({async reserve(L){
      try{
        return await runTransaction(db,async tx=>{
          const now=Date.now(),take=[],lack=[];
          for(const {id,n} of L){
            const free=[];
            for(let k=1;k<=CF.qty(id)&&free.length<n;k++){
              const ref=doc(db,'u',id+'~'+k),x=(await tx.get(ref));const d=x.exists()?x.data():null;
              if(!d||d.s==='a'||(d.s==='r'&&d.t&&d.t.toMillis()+HOLD+5000<=now))free.push(ref);
            }
            free.length<n?lack.push(id):take.push(...free);
          }
          if(lack.length)return {ok:false,names:lack};
          take.forEach(r=>tx.set(r,{s:'r',by:user.uid,t:serverTimestamp()}));
          return {ok:true};
        });
      }catch(e){if(e&&e.code==='permission-denied')return {ok:false,retry:true,names:[]};throw e}
    }});
  }catch(e){console.warn('Inventario en vivo desactivado',e)}
}
