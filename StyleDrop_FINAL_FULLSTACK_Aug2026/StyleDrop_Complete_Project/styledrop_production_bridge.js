/* StyleDrop production bridge: keeps the existing UI while moving auth/orders/admin mutations to the Node server. */
(() => {
  const S = window.__sd;
  if (!S) return;
  const api = async (url, options = {}) => {
    const r = await fetch(url, { credentials: 'same-origin', headers: { 'Content-Type': 'application/json', ...(options.headers || {}) }, ...options });
    let data = {};
    try { data = await r.json(); } catch {}
    if (!r.ok) { const e = new Error(data.error || `Request failed (${r.status})`); e.data = data; throw e; }
    return data;
  };
  const setLocal = (k, v) => localStorage.setItem(k, JSON.stringify(v));
  const syncStore = async () => {
    const p = await api('/api/products');
    S.items = p.items || []; S.categories = p.categories || [];
    setLocal('items', S.items); setLocal('categories', S.categories);
    if (S.currentUser) {
      const o = await api('/api/orders'); S.orders = o.orders || []; setLocal('orders', S.orders);
      if (S.currentUser.role === 'admin') { const u = await api('/api/admin/users'); S.users = u.users || []; setLocal('users', S.users); }
    }
    try { S.renderProducts('all', document.getElementById('searchInput')?.value || ''); S.renderAdminDashboard(); } catch {}
  };
  const enter = user => {
    S.currentUser = user;
    sessionStorage.setItem('currentUser', JSON.stringify(user));
    S.checkAuth();
    return syncStore().catch(console.error);
  };
  const status = (id, msg, cls='error') => { const el=document.getElementById(id); if(el) el.innerHTML=`<div class="status-msg ${cls}">${msg}</div>`; };

  // Server-backed login.
  const loginForm = document.getElementById('loginForm');
  if (loginForm) loginForm.onsubmit = async e => {
    e.preventDefault();
    try {
      const d = await api('/api/auth/login', { method:'POST', body: JSON.stringify({ identifier: document.getElementById('loginUsername').value.trim(), password: document.getElementById('loginPassword').value }) });
      await enter(d.user);
    } catch (err) {
      if (err.data?.code === 'EMAIL_NOT_VERIFIED') {
        const email = document.getElementById('loginUsername').value.trim();
        if (confirm('Your email is not verified. Send a new verification code?')) {
          try { const d=await api('/api/auth/resend-verification',{method:'POST',body:JSON.stringify({email})}); const c=d.developmentCode?`\nDevelopment code: ${d.developmentCode}`:''; const entered=prompt(`Enter the verification code.${c}`); if(entered){const v=await api('/api/auth/verify-email',{method:'POST',body:JSON.stringify({email,code:entered})}); await enter(v.user);} } catch(e2){status('loginStatus',e2.message);}
        }
      } else status('loginStatus', err.message);
    }
  };

  // Server-backed registration + email verification.
  const regForm = document.getElementById('registerForm');
  if (regForm) regForm.onsubmit = async e => {
    e.preventDefault();
    const body = { firstName:document.getElementById('regFirstName').value.trim(), lastName:document.getElementById('regLastName').value.trim(), email:document.getElementById('regEmail').value.trim(), phone:document.getElementById('regPhone').value.trim(), dob:document.getElementById('regDob').value, location:document.getElementById('regLocation').value.trim(), address:document.getElementById('regAddress').value.trim(), password:document.getElementById('regPassword').value };
    try {
      const d = await api('/api/auth/register',{method:'POST',body:JSON.stringify(body)});
      const dev = d.developmentCode ? `\nDevelopment code: ${d.developmentCode}` : '';
      const entered = prompt(`Account created. Enter the email verification code sent to ${body.email}.${dev}`);
      if (!entered) return status('registerStatus','Verification is required before you can sign in.','warning');
      const v = await api('/api/auth/verify-email',{method:'POST',body:JSON.stringify({email:body.email,code:entered})});
      status('registerStatus','Email verified successfully.','success');
      await enter(v.user);
    } catch(err) { status('registerStatus',err.message); }
  };

  // Real Google credential verification happens on the server.
  window.startGoogleSignIn = async () => {
    try {
      const cfg = await api('/api/config');
      if (!cfg.googleClientId) return status('loginStatus','Google Login is not configured on the server. Add GOOGLE_CLIENT_ID in Render environment variables.','warning');
      if (!window.google?.accounts?.id) return status('loginStatus','Google Sign-In is still loading. Please try again.');
      google.accounts.id.initialize({ client_id:cfg.googleClientId, callback: async response => {
        try { const d=await api('/api/auth/google',{method:'POST',body:JSON.stringify({credential:response.credential})}); await enter(d.user); }
        catch(err){ status('loginStatus',err.message); }
      }, auto_select:false, cancel_on_tap_outside:true });
      google.accounts.id.prompt();
    } catch(err) { status('loginStatus',err.message); }
  };

  // Forgot password flow.
  const fp = document.getElementById('forgotPasswordLink');
  if (fp) fp.onclick = async () => {
    const email = prompt('Enter the email address on your StyleDrop account:'); if(!email) return;
    try {
      const d=await api('/api/auth/forgot-password',{method:'POST',body:JSON.stringify({email:email.trim()})});
      const dev=d.developmentCode?`\nDevelopment code: ${d.developmentCode}`:'';
      const c=prompt(`Enter the password reset code.${dev}`); if(!c) return;
      const np=prompt('Enter your new password (minimum 8 characters):'); if(!np) return;
      await api('/api/auth/reset-password',{method:'POST',body:JSON.stringify({email:email.trim(),code:c,password:np})});
      alert('Password changed successfully. You can now sign in.');
    } catch(err){ alert(err.message); }
  };

  // Logout destroys the HttpOnly server session as well as the UI session.
  const logoutBtn=document.getElementById('logoutBtn');
  if(logoutBtn) logoutBtn.onclick=async()=>{ try{await api('/api/auth/logout',{method:'POST'});}catch{} S.currentUser=null; sessionStorage.removeItem('currentUser'); S.checkAuth(); };

  // Server-backed checkout. The existing cart UI remains unchanged.
  const checkout=document.getElementById('checkoutBtn');
  if(checkout) checkout.onclick=async()=>{
    const user=S.currentUser, cart=S.cart;
    if(!user || user.role==='admin') return alert('Please sign in as a customer before checkout.');
    if(!cart.length) return alert('Your cart is empty!');
    const fullName=prompt('Full name:', `${user.firstName||''} ${user.lastName||''}`.trim()); if(!fullName) return;
    const phone=prompt('Active phone / WhatsApp number:', user.phone||''); if(!phone) return;
    const address=prompt('Complete delivery address:', user.address||user.location||''); if(!address) return;
    const email=prompt('Email:', user.email||''); if(!email) return;
    const paymentMethod=prompt('Payment method: Cash on Delivery, Mobile Money, or Credit Card','Cash on Delivery') || 'Cash on Delivery';
    const total=cart.reduce((sum,i)=>sum + Number(i.price)*Number(i.qty),0);
    try {
      const d=await api('/api/orders',{method:'POST',body:JSON.stringify({customerName:fullName,phone,address,email,paymentMethod,items:cart.map(i=>({id:i.id,name:i.name,price:i.price,qty:i.qty,image:i.image,category:i.category})),total})});
      S.cart=[]; S.orders=[...(S.orders||[]),d.order]; setLocal('orders',S.orders); S.updateCart();
      alert(`Order #${d.order.id} placed successfully.`);
      const cfg=window.STYLEDROP_CONFIG||{}; const wa=String(cfg.ADMIN_WHATSAPP||'233257053921').replace(/\D/g,'');
      const lines=d.order.items.map((i,n)=>`${n+1}. ${i.name} | Product ID: ${i.id} | Qty: ${i.qty} | Price: $${(i.price*i.qty).toFixed(2)}`).join('\n');
      const msg=`🛍️ STYLEDROP — NEW ORDER\n\nOrder ID: #${d.order.id}\nCustomer: ${fullName}\nActive Contact: ${phone}\nEmail: ${email}\nDelivery Address: ${address}\nPayment: ${paymentMethod}\nTotal: $${total.toFixed(2)}\n\nORDER ITEMS:\n${lines}`;
      window.open(`https://wa.me/${wa}?text=${encodeURIComponent(msg)}`,'_blank','noopener');
      await syncStore();
    } catch(err){ alert(err.message); }
  };

  // Keep admin mutations server-side while preserving the existing dashboard.
  window.updateUserStatus = async (id,status) => { try { await api(`/api/admin/users/${id}`,{method:'PATCH',body:JSON.stringify({status})}); await syncStore(); } catch(e){alert(e.message);} };
  window.deleteProduct = async id => { if(!confirm('Delete this product?')) return; try { await api(`/api/admin/products/${id}`,{method:'DELETE'}); await syncStore(); } catch(e){alert(e.message);} };
  window.advanceOrderStatus = async id => { const order=S.orders.find(o=>Number(o.id)===Number(id)); const statuses=['Order Received','Payment Successful','Processing','Out for Delivery','Delivered']; const i=Math.max(0,statuses.indexOf(order?.status)); const next=statuses[Math.min(i+1,statuses.length-1)]; try { await api(`/api/orders/${id}/status`,{method:'PATCH',body:JSON.stringify({status:next})}); await syncStore(); } catch(e){alert(e.message);} };
  window.confirmMomoPayment = async id => { try { await api(`/api/orders/${id}/status`,{method:'PATCH',body:JSON.stringify({status:'Payment Successful'})}); await syncStore(); alert(`Mobile Money payment for Order #${id} confirmed.`); } catch(e){alert(e.message);} };

  const addForm=document.getElementById('addItemForm');
  if(addForm) addForm.onsubmit=async e=>{
    e.preventDefault(); const finalImage=document.getElementById('prodImage').value.trim();
    const body={name:document.getElementById('prodName').value.trim(),category:document.getElementById('prodCategory').value,price:Number(document.getElementById('prodPrice').value),deliveryTime:document.getElementById('prodTime').value.trim(),image:finalImage,stock:Number(document.getElementById('prodStock')?.value||20)};
    try { const d=await api('/api/admin/products',{method:'POST',body:JSON.stringify(body)}); alert(`"${d.item.name}" added successfully.`); addForm.reset(); await syncStore(); } catch(err){alert(err.message);} 
  };

  // Initial authoritative session/data check.
  (async()=>{
    try { const d=await api('/api/auth/me'); await enter(d.user); }
    catch { S.currentUser=null; sessionStorage.removeItem('currentUser'); S.checkAuth(); }
  })();
})();
