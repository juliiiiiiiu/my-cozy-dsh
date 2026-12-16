// The v1.0.12 hero (441641d). Only these three prints differ from the shared
// asset table. Keep the original pixel dimensions and the 750 × 310 stage.

export const greetings = {
  en: { morning: 'Good morning! 🌿', afternoon: 'Good afternoon! 🌿', evening: 'Good evening! 🌿',
    welcome: "Let's start a new conversation.", detail: 'Take a moment to gather your thoughts and explore new ideas.' },
  zh: { morning: '早安！ 🌿', noon: '午安！ 🌿', afternoon: '下午好！ 🌿', evening: '晚上好！ 🌿',
    welcome: '来开始一个新会话吧～', detail: '在窗边小憩片刻，整理思路，探索新的灵感。' }
};

// Serialized into mountScene. The winter and classic floor share the same DOM
// anchor, but never leave both sets of prints or their controls on the page.
export function classicHome(floor, assets, makeImg) {
  function print(name, src, width, left, right, bottom) {
    const node = makeImg('dsh-home-' + name, src);
    // Undo the winter canvas's inset:0 and height:100% only on these prints.
    Object.assign(node.style, { inset: 'auto', height: 'auto', width: width + 'px', bottom: bottom + 'px' });
    if (left !== null) node.style.left = left + 'px';
    else node.style.right = right + 'px';
    return node;
  }
  const groups = [
    [print('chair', assets.homeChair, 240, -20, null, 0), print('dog', assets.sleepingDog, 225, 80, null, 0)],
    [print('drawer', assets.drawer, 190, null, 16, 10), print('bowl', assets.bowl, 115, null, 54, 192),
      print('cat', assets.watchingCat, 92, null, 177, 4)]
  ];
  let parked = null;
  function restoreWinter() {
    if (!parked) return;
    floor.dataset.visible = '0';
    floor.removeAttribute('aria-hidden');
    floor.replaceChildren(...parked);
    parked = null;
  }
  function layout(card, center, left, right) {
    if (!parked) {
      parked = Array.from(floor.children);
      floor.setAttribute('aria-hidden', 'true');
      floor.replaceChildren(...groups.flat());
    }
    const r = card.getBoundingClientRect();
    const bottom = Math.min(center.getBoundingClientRect().bottom, window.innerHeight) - 12;
    const width = right - left;
    const scale = Math.min(1, width / 750, (bottom - r.bottom - 18) / 310);
    if (!r.width || !r.height || r.right < left || r.left > right || scale < .4) {
      floor.dataset.visible = '0';
      return;
    }
    Object.assign(floor.style, { left: left + 'px', top: bottom - 310 * scale + 'px',
      width: width / scale + 'px', transform: 'scale(' + scale + ')' });
    floor.dataset.visible = '1';
    const obstacles = [];
    for (const control of center.querySelectorAll('button,a,input,textarea,select,[role="button"],[role="tab"],[contenteditable="true"]')) {
      if (control.closest('[hidden]')) continue;
      const box = control.getBoundingClientRect();
      if (box.width && box.height) obstacles.push(box);
    }
    for (const group of groups) {
      const overlap = group.some(node => {
        const art = node.getBoundingClientRect();
        return obstacles.some(b => b.left < art.right && b.right > art.left && b.top < art.bottom && b.bottom > art.top);
      });
      for (const node of group) node.style.visibility = overlap ? 'hidden' : '';
    }
  }
  return { layout, restoreWinter };
}
