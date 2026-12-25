// in-app message box; with requireWord the button works only after the word is typed
export function ask(text: string, requireWord = '', okLabel = 'OK', cancel = true): Promise<boolean> {
  return new Promise(resolve => {
    const back = document.createElement('div');
    back.className = 'modal-back';
    back.innerHTML = '<div class="modal" role="dialog" aria-modal="true"><p></p><input autocapitalize="characters"><div class="action-row"><button type="button" class="btn"></button><button type="button" class="btn secondary">Cancel</button></div></div>';
    const input = back.querySelector('input')!;
    const [ok, no] = Array.from(back.querySelectorAll('button'));
    back.querySelector('p')!.textContent = text;
    ok.textContent = okLabel;
    if (requireWord) {
      input.placeholder = `Type ${requireWord}`; ok.disabled = true; ok.className = 'btn danger';
      input.oninput = () => { ok.disabled = input.value.trim().toUpperCase() !== requireWord; };
    } else input.remove();
    if (!cancel) no.remove();
    const close = (v: boolean) => { back.remove(); window.removeEventListener('hashchange', leave); resolve(v); };
    const leave = () => close(false);
    window.addEventListener('hashchange', leave);
    ok.onclick = () => close(true);
    no.onclick = () => close(false);
    document.body.appendChild(back);
  });
}
