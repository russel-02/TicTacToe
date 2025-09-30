// modal helpers that use ids from the HTML
const overlay = document.getElementById('overlay');
const modalTitle = document.getElementById('modalTitle');
const modalMessage = document.getElementById('modalMessage');
const modalButtons = document.getElementById('modalButtons');

export function showOverlay(title, message, buttons = [{ text:'Close', action: hideOverlay }]) {
  modalTitle.textContent = title || '';
  if (typeof message === 'string') modalMessage.textContent = message;
  else modalMessage.innerHTML = message || '';
  modalButtons.innerHTML = '';
  buttons.forEach(b => {
    const btn = document.createElement('button');
    btn.textContent = b.text || 'OK';
    if (b.className) btn.className = b.className;
    btn.onclick = () => {
      try { b.action && b.action(); } catch(e){ console.error(e); }
      if (!b.keepOpen) hideOverlay();
    };
    modalButtons.appendChild(btn);
  });
  overlay.classList.remove('hidden');
}

export function hideOverlay(){
  overlay.classList.add('hidden');
}