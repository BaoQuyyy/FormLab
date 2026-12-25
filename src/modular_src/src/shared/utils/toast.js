export function createToastManager(containerId = 'toastWrap') {
  return function showToast(msg, actionLabel, onAction) {
    const wrap = document.getElementById(containerId);
    if (!wrap) return;
    wrap.innerHTML = '';
    const el = document.createElement('div');
    el.className = 'island-toast pointer-events-auto flex items-center gap-3 px-4 py-2.5 text-[13px] font-medium';
    const txt = document.createElement('span');
    txt.textContent = msg;
    el.appendChild(txt);
    if (actionLabel && typeof onAction === 'function') {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'text-amber-300 font-semibold hover:underline';
      btn.textContent = actionLabel;
      btn.addEventListener('click', () => {
        onAction();
        el.classList.add('out');
        setTimeout(() => el.remove(), 220);
      });
      el.appendChild(btn);
    }
    wrap.appendChild(el);
    setTimeout(() => {
      if (!el.isConnected) return;
      el.classList.add('out');
      setTimeout(() => el.remove(), 220);
    }, 3400);
  };
}
