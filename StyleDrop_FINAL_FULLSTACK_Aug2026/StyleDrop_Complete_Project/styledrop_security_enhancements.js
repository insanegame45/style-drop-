
/* StyleDrop security + checkout guard enhancements */
(function(){
  const SD = window.StyleDropSecurity = window.StyleDropSecurity || {};

  SD.getUsers = () => {
    try { return JSON.parse(localStorage.getItem('styledrop_users') || localStorage.getItem('users') || '[]'); }
    catch(e){ return []; }
  };

  SD.isRegisteredEmail = function(email){
    const e = String(email || '').trim().toLowerCase();
    return !!e && SD.getUsers().some(u => String(u.email || '').trim().toLowerCase() === e);
  };

  SD.requireRegisteredEmail = function(email){
    if(!SD.isRegisteredEmail(email)){
      throw new Error('This email is not registered. Please register before logging in.');
    }
    return true;
  };

  SD.isAdminSession = function(){
    return sessionStorage.getItem('styledrop_admin_authenticated') === 'true';
  };

  SD.requireAdmin = function(){
    if(!SD.isAdminSession()){
      window.location.href = 'login.html?admin=1';
      return false;
    }
    return true;
  };

  SD.canCheckout = function(){
    const logged = localStorage.getItem('styledrop_logged_in') === 'true' ||
                   localStorage.getItem('isLoggedIn') === 'true' ||
                   sessionStorage.getItem('styledrop_logged_in') === 'true';
    return logged;
  };

  SD.validateRequired = function(form){
    if(!form) return false;
    const required = form.querySelectorAll('[required]');
    for(const field of required){
      if(!String(field.value || '').trim()){
        field.focus();
        alert('Please complete all required information before placing your order.');
        return false;
      }
    }
    return true;
  };

  // Product management: editable delivery time and product fields.
  SD.saveProductEdit = function(productId, changes){
    const keys = ['styledrop_products','products'];
    for(const key of keys){
      try{
        const arr = JSON.parse(localStorage.getItem(key) || '[]');
        const i = arr.findIndex(p => String(p.id) === String(productId));
        if(i >= 0){
          arr[i] = Object.assign({}, arr[i], changes);
          localStorage.setItem(key, JSON.stringify(arr));
          return arr[i];
        }
      }catch(e){}
    }
    return null;
  };

  // Ensure a refresh always starts the storefront at Home.
  window.addEventListener('pageshow', function(){
    try {
      const nav = performance.getEntriesByType('navigation')[0];
      if(nav && nav.type === 'reload'){
        const home = document.querySelector('[data-page="home"], #home, a[href="#home"]');
        if(home) home.click();
      }
    } catch(e){}
  });
})();
