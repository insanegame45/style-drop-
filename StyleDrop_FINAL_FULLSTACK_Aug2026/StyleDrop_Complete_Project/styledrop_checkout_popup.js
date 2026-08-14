
/* StyleDrop checkout information popup */
(function () {
  'use strict';

  function createCheckoutPopup() {
    if (document.getElementById('sd-checkout-info-modal')) return;

    const modal = document.createElement('div');
    modal.id = 'sd-checkout-info-modal';
    modal.innerHTML = `
      <div class="sd-ci-backdrop"></div>
      <div class="sd-ci-dialog" role="dialog" aria-modal="true" aria-labelledby="sd-ci-title">
        <button type="button" class="sd-ci-close" aria-label="Close">&times;</button>
        <div class="sd-ci-icon">🛍️</div>
        <h2 id="sd-ci-title">Complete Your Checkout</h2>
        <p class="sd-ci-subtitle">Please provide your delivery information before placing your order.</p>

        <form id="sd-checkout-info-form" novalidate>
          <label>Full Name <span>*</span>
            <input id="sd-full-name" name="fullName" type="text" autocomplete="name" required placeholder="Enter your full name">
            <small class="sd-ci-error"></small>
          </label>

          <label>Active Contact <span>*</span>
            <input id="sd-contact" name="contact" type="tel" autocomplete="tel" required placeholder="Enter your active phone number">
            <small class="sd-ci-error"></small>
          </label>

          <label>Delivery Address <span>*</span>
            <textarea id="sd-address" name="address" autocomplete="street-address" required placeholder="Enter your delivery address"></textarea>
            <small class="sd-ci-error"></small>
          </label>

          <label>Email <span>*</span>
            <input id="sd-email" name="email" type="email" autocomplete="email" required placeholder="Enter your email address">
            <small class="sd-ci-error"></small>
          </label>

          <div class="sd-ci-actions">
            <button type="button" class="sd-ci-cancel">Cancel</button>
            <button type="submit" class="sd-ci-submit">Continue to Order</button>
          </div>
        </form>
      </div>
    `;

    const style = document.createElement('style');
    style.textContent = `
      #sd-checkout-info-modal { position:fixed; inset:0; z-index:999999; display:none; font-family:inherit; }
      #sd-checkout-info-modal.sd-open { display:block; }
      .sd-ci-backdrop { position:absolute; inset:0; background:rgba(0,0,0,.65); backdrop-filter:blur(4px); }
      .sd-ci-dialog {
        position:relative; z-index:2; width:min(92vw,520px); max-height:92vh; overflow:auto;
        margin:4vh auto 0; padding:28px; border-radius:18px; background:#fff;
        box-shadow:0 20px 60px rgba(0,0,0,.3); color:#171717;
      }
      .sd-ci-close {
        position:absolute; right:14px; top:10px; border:0; background:none;
        font-size:30px; line-height:1; cursor:pointer; color:#666;
      }
      .sd-ci-icon { font-size:30px; margin-bottom:4px; }
      .sd-ci-dialog h2 { margin:0 35px 6px 0; font-size:24px; }
      .sd-ci-subtitle { margin:0 0 20px; color:#666; font-size:14px; }
      #sd-checkout-info-form label { display:block; margin:0 0 14px; font-weight:600; font-size:14px; }
      #sd-checkout-info-form label > span { color:#d22; }
      #sd-checkout-info-form input, #sd-checkout-info-form textarea {
        display:block; width:100%; box-sizing:border-box; margin-top:6px; padding:12px 13px;
        border:1px solid #d5d5d5; border-radius:10px; font:inherit; outline:none;
      }
      #sd-checkout-info-form textarea { min-height:85px; resize:vertical; }
      #sd-checkout-info-form input:focus, #sd-checkout-info-form textarea:focus { border-color:#111; }
      #sd-checkout-info-form .sd-invalid { border-color:#d22 !important; }
      .sd-ci-error { display:block; min-height:15px; margin-top:3px; color:#d22; font-size:12px; font-weight:400; }
      .sd-ci-actions { display:flex; gap:10px; justify-content:flex-end; margin-top:8px; }
      .sd-ci-actions button { border:0; border-radius:10px; padding:12px 18px; cursor:pointer; font-weight:700; }
      .sd-ci-cancel { background:#eee; color:#222; }
      .sd-ci-submit { background:#111; color:#fff; }
      @media(max-width:500px){ .sd-ci-dialog{margin:2vh auto 0;padding:22px;} .sd-ci-actions{flex-direction:column-reverse;} }
    `;
    document.head.appendChild(style);
    document.body.appendChild(modal);

    const form = modal.querySelector('#sd-checkout-info-form');

    function open() {
      modal.classList.add('sd-open');
      const email = localStorage.getItem('styledrop_user_email') || localStorage.getItem('userEmail') || '';
      if (email) modal.querySelector('#sd-email').value = email;
      setTimeout(() => modal.querySelector('#sd-full-name').focus(), 50);
    }

    function close() {
      modal.classList.remove('sd-open');
    }

    function validate() {
      let ok = true;
      const fields = [
        ['sd-full-name', 'Please enter your full name.'],
        ['sd-contact', 'Please enter your active contact number.'],
        ['sd-address', 'Please enter your delivery address.'],
        ['sd-email', 'Please enter your email address.']
      ];

      fields.forEach(([id, message]) => {
        const el = modal.querySelector('#' + id);
        const err = el.parentElement.querySelector('.sd-ci-error');
        el.classList.remove('sd-invalid');
        err.textContent = '';
        if (!String(el.value || '').trim()) {
          el.classList.add('sd-invalid');
          err.textContent = message;
          ok = false;
        }
      });

      const email = modal.querySelector('#sd-email');
      if (email.value.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.value.trim())) {
        email.classList.add('sd-invalid');
        email.parentElement.querySelector('.sd-ci-error').textContent = 'Please enter a valid email address.';
        ok = false;
      }

      const contact = modal.querySelector('#sd-contact');
      const digits = contact.value.replace(/\D/g, '');
      if (contact.value.trim() && digits.length < 7) {
        contact.classList.add('sd-invalid');
        contact.parentElement.querySelector('.sd-ci-error').textContent = 'Please enter a valid active contact number.';
        ok = false;
      }
      return ok;
    }

    modal.querySelector('.sd-ci-close').addEventListener('click', close);
    modal.querySelector('.sd-ci-cancel').addEventListener('click', close);
    modal.querySelector('.sd-ci-backdrop').addEventListener('click', close);

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      if (!validate()) return;

      const info = {
        fullName: modal.querySelector('#sd-full-name').value.trim(),
        contact: modal.querySelector('#sd-contact').value.trim(),
        address: modal.querySelector('#sd-address').value.trim(),
        email: modal.querySelector('#sd-email').value.trim()
      };
      sessionStorage.setItem('styledrop_checkout_info', JSON.stringify(info));

      // Continue through the project's existing checkout/order handler.
      close();
      document.dispatchEvent(new CustomEvent('styledropCheckoutInfoComplete', { detail: info }));

      // If the existing app exposes a checkout function, use it.
      if (typeof window.proceedToCheckout === 'function') window.proceedToCheckout(info);
      else if (typeof window.placeOrder === 'function') window.placeOrder(info);
      else if (typeof window.completeOrder === 'function') window.completeOrder(info);
    });

    window.StyleDropCheckoutPopup = { open, close, validate };
  }

  function isCheckoutTrigger(el) {
    if (!el) return false;
    const txt = ((el.textContent || '') + ' ' + (el.getAttribute('aria-label') || '')).toLowerCase();
    const href = (el.getAttribute('href') || '').toLowerCase();
    return /checkout|check out|proceed to checkout/.test(txt) || /checkout/.test(href);
  }

  document.addEventListener('click', function (e) {
    const trigger = e.target.closest('button, a, [role="button"]');
    if (!isCheckoutTrigger(trigger)) return;

    // Do not intercept admin controls or already-open modal controls.
    if (trigger.closest('#sd-checkout-info-modal') || trigger.closest('.admin-panel, #adminPanel, [data-admin]')) return;

    // Only show the popup when checkout is actually requested.
    e.preventDefault();
    e.stopImmediatePropagation();

    createCheckoutPopup();
    const logged =
      localStorage.getItem('styledrop_logged_in') === 'true' ||
      localStorage.getItem('isLoggedIn') === 'true' ||
      sessionStorage.getItem('styledrop_logged_in') === 'true';

    if (!logged) {
      alert('Please log in before checkout.');
      return;
    }
    window.StyleDropCheckoutPopup.open();
  }, true);

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', createCheckoutPopup);
  else createCheckoutPopup();
})();
