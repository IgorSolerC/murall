import { roveRadios, swallowNextClick, tabStep } from './focus';

describe('tabStep (as setas numa fileira de abas)', () => {
  it('← e → dão a volta; Home e End vão às pontas', () => {
    expect(tabStep('ArrowRight', 0, 3)).toBe(1);
    expect(tabStep('ArrowRight', 2, 3)).toBe(0);
    expect(tabStep('ArrowLeft', 0, 3)).toBe(2);
    expect(tabStep('Home', 2, 3)).toBe(0);
    expect(tabStep('End', 0, 3)).toBe(2);
  });

  it('↑ e ↓ contam como ← e →, a não ser numa fileira só deitada', () => {
    expect(tabStep('ArrowDown', 0, 3)).toBe(1);
    expect(tabStep('ArrowUp', 0, 3)).toBe(2);
    expect(tabStep('ArrowDown', 0, 3, false)).toBe(-1);
  });

  it('outra tecla não é de aba e lista vazia nunca devolve NaN', () => {
    expect(tabStep('Enter', 1, 3)).toBe(-1);
    expect(tabStep('a', 1, 3)).toBe(-1);
    expect(tabStep('ArrowRight', 0, 0)).toBe(-1);
    expect(tabStep('ArrowLeft', 0, 0)).toBe(-1);
    expect(tabStep('End', 0, 0)).toBe(-1);
  });
});

describe('roveRadios', () => {
  it('pula opções desabilitadas ao navegar com as setas', () => {
    const group = document.createElement('div');
    group.innerHTML = `<button role="radio">A</button><button role="radio" disabled>B</button><button role="radio" aria-disabled="true">C</button><button role="radio">D</button>`;
    document.body.appendChild(group);
    const radios = [...group.querySelectorAll<HTMLButtonElement>('[role="radio"]')];
    group.addEventListener('keydown', roveRadios);
    radios[0].focus();
    radios[0].dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true }));
    expect(document.activeElement).toBe(radios[3]);
    group.remove();
  });
});

describe('swallowNextClick', () => {
  it('engole só o primeiro clique, e só logo depois de soltar', async () => {
    const el = document.createElement('div');
    document.body.appendChild(el);
    let clicks = 0;
    el.addEventListener('click', () => clicks++);
    swallowNextClick(el);
    el.click();
    expect(clicks).toBe(0);
    el.click();
    expect(clicks).toBe(1);
    swallowNextClick(el);
    await new Promise((r) => setTimeout(r));
    el.click();
    expect(clicks).toBe(2);
    el.remove();
  });
});
