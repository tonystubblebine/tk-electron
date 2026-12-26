const tabsEl = document.getElementById('tabs');

function render({ tabs, activeId }) {
  tabsEl.replaceChildren(
    ...tabs.map((t) => {
      const el = document.createElement('div');
      el.className = 'tab' + (t.id === activeId ? ' active' : '');
      el.title = t.title;
      if (t.favicon) {
        const img = document.createElement('img');
        img.src = t.favicon;
        img.onerror = () => img.remove();
        el.append(img);
      }
      const title = document.createElement('span');
      title.className = 'title';
      title.textContent = t.title || 'TK';
      const close = document.createElement('span');
      close.className = 'close';
      close.textContent = '×';
      close.onclick = (e) => { e.stopPropagation(); window.tabs.close(t.id); };
      el.append(title, close);
      el.onmousedown = (e) => { if (e.button === 1) { window.tabs.close(t.id); } else if (e.button === 0) { window.tabs.select(t.id); } };
      return el;
    }),
  );
}

document.getElementById('new').onclick = () => window.tabs.newTab();
window.tabs.onState(render);
window.tabs.ready();
