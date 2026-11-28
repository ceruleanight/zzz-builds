/**
 * Replaces every native <select> with a menu that matches the navbar
 * "Information" dropdown. The native select stays in the DOM (visually hidden)
 * as the source of truth, so forms, FormData and existing change listeners
 * keep working unchanged.
 */
type Enhanced = { sync: () => void; close: () => void };

const enhanced = new Map<HTMLSelectElement, Enhanced>();
let openSelect: HTMLSelectElement | null = null;

const closeAll = (except?: HTMLSelectElement) => {
  enhanced.forEach((item, select) => {
    if (select !== except) item.close();
  });
  if (openSelect !== except) openSelect = except ?? null;
};

function enhance(select: HTMLSelectElement) {
  if (enhanced.has(select) || select.hidden || select.multiple) return;

  const wrapper = document.createElement('span');
  wrapper.className = 'cselect';

  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'cselect-button';
  button.setAttribute('aria-haspopup', 'listbox');
  button.setAttribute('aria-expanded', 'false');
  const ariaLabel = select.getAttribute('aria-label');
  if (ariaLabel) button.setAttribute('aria-label', ariaLabel);

  const text = document.createElement('span');
  text.className = 'cselect-text';
  const chevron = document.createElement('span');
  chevron.className = 'dropdown-chevron';
  chevron.setAttribute('aria-hidden', 'true');
  button.append(text, chevron);

  const menu = document.createElement('div');
  menu.className = 'cselect-menu';
  menu.setAttribute('role', 'listbox');
  menu.hidden = true;

  select.classList.add('cselect-native');
  select.tabIndex = -1;
  select.setAttribute('aria-hidden', 'true');
  select.after(wrapper);
  wrapper.append(button, menu);

  const items: { option: HTMLOptionElement; el: HTMLButtonElement }[] = [];

  const addOption = (option: HTMLOptionElement, parent: HTMLElement) => {
    const el = document.createElement('button');
    el.type = 'button';
    el.className = 'cselect-option';
    el.setAttribute('role', 'option');
    el.textContent = option.textContent;
    el.disabled = option.disabled;
    el.addEventListener('click', () => {
      choose(option);
    });
    parent.append(el);
    items.push({ option, el });
  };

  Array.from(select.children).forEach((child) => {
    if (child instanceof HTMLOptGroupElement) {
      const heading = document.createElement('div');
      heading.className = 'cselect-group';
      heading.textContent = child.label;
      menu.append(heading);
      Array.from(child.children).forEach((option) => {
        if (option instanceof HTMLOptionElement) addOption(option, menu);
      });
    } else if (child instanceof HTMLOptionElement) {
      addOption(child, menu);
    }
  });

  const sync = () => {
    const selected = select.options[select.selectedIndex];
    text.textContent = selected?.textContent ?? '';
    items.forEach(({ option, el }) => {
      const isSelected = option === selected;
      el.classList.toggle('is-selected', isSelected);
      el.setAttribute('aria-selected', String(isSelected));
    });
  };

  const close = () => {
    menu.hidden = true;
    wrapper.classList.remove('is-open', 'is-right');
    button.setAttribute('aria-expanded', 'false');
  };

  const open = () => {
    closeAll(select);
    menu.hidden = false;
    wrapper.classList.add('is-open');
    button.setAttribute('aria-expanded', 'true');
    wrapper.classList.remove('is-right');
    if (menu.getBoundingClientRect().right > window.innerWidth - 8) {
      wrapper.classList.add('is-right');
    }
    menu.querySelector<HTMLElement>('.is-selected')?.scrollIntoView({
      block: 'nearest',
    });
  };

  function choose(option: HTMLOptionElement) {
    const changed = select.value !== option.value;
    select.value = option.value;
    sync();
    close();
    button.focus();
    if (changed) {
      select.dispatchEvent(new Event('input', { bubbles: true }));
      select.dispatchEvent(new Event('change', { bubbles: true }));
    }
  }

  button.addEventListener('click', () => {
    if (menu.hidden) open();
    else close();
  });

  const move = (direction: 1 | -1) => {
    const enabled = items.filter(({ el }) => !el.disabled);
    const current = enabled.findIndex(({ el }) =>
      el === document.activeElement || el.classList.contains('is-selected'),
    );
    const next = enabled[Math.min(Math.max(current + direction, 0), enabled.length - 1)];
    next?.el.focus();
  };

  wrapper.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !menu.hidden) {
      event.preventDefault();
      event.stopPropagation();
      close();
      button.focus();
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (menu.hidden) open();
      move(event.key === 'ArrowDown' ? 1 : -1);
    }
  });

  // Keep the label in step with programmatic changes (select.value = ...).
  const valueDescriptor = Object.getOwnPropertyDescriptor(
    HTMLSelectElement.prototype,
    'value',
  );
  if (valueDescriptor?.get && valueDescriptor.set) {
    Object.defineProperty(select, 'value', {
      configurable: true,
      get() {
        return valueDescriptor.get!.call(this);
      },
      set(value: string) {
        valueDescriptor.set!.call(this, value);
        sync();
      },
    });
  }
  select.addEventListener('change', sync);
  select.form?.addEventListener('reset', () => setTimeout(sync));

  enhanced.set(select, { sync, close });
  sync();
}

document.querySelectorAll<HTMLSelectElement>('select').forEach(enhance);

document.addEventListener('click', (event) => {
  if (!(event.target instanceof Element) || !event.target.closest('.cselect')) {
    closeAll();
  }
});

document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') closeAll();
});
