import { describe, it, expect } from 'vitest';
import { fireEvent } from '@testing-library/react';
import { renderApp } from '../../test/render';
import { CpIvScreen } from '../CpIvScreen';

const rows = (c: HTMLElement) => [...c.querySelectorAll('.cpiv-table tbody tr')];
const set = (c: HTMLElement, id: string, v: string) => fireEvent.change(c.querySelector(`#${id}`)!, { target: { value: v } });

describe('CP → IV screen', () => {
  it('opens on the Meltan example, already solved', () => {
    const { container } = renderApp(<CpIvScreen />);
    expect(container.querySelector('.cpiv-big')?.textContent).toMatch(/13 rolls fit/);
    expect(rows(container)).toHaveLength(13);
    expect(rows(container)[0].textContent).toMatch(/6 \/ 15 \/ 7/);
    expect(container.textContent).toMatch(/HP at level 40 tells these apart \(105, 106, 107, 108, 109\)/);
  });

  it('narrows to one roll from the final HP and the appraisal', () => {
    const { container } = renderApp(<CpIvScreen />);
    set(container, 'cpiv-hp1', '107');
    expect(rows(container)).toHaveLength(2);
    fireEvent.click([...container.querySelectorAll('.chip-btn')].find((b) => b.textContent === 'Defense')!);
    expect(container.querySelector('.cpiv-big')?.textContent).toMatch(/7 \/ 14 \/ 6.*60%.*level 2/);
    fireEvent.click([...container.querySelectorAll('.chip-btn')].find((b) => b.textContent === 'Defense')!);
    expect(rows(container)).toHaveLength(2);
  });

  it('switches the ceiling to 50 and says when nothing fits', () => {
    const { container } = renderApp(<CpIvScreen />);
    fireEvent.click([...container.querySelectorAll('.seg-btn')].find((b) => b.textContent === '50')!);
    expect(container.querySelector('label[for="cpiv-cp1"]')?.textContent).toMatch(/CP at 50/);
    expect(container.textContent).toMatch(/none reaches CP 967 at level 50/);
    set(container, 'cpiv-cp0', '9999');
    expect(container.textContent).toMatch(/No roll gives that starting CP and HP/);
    set(container, 'cpiv-cp0', '');
    expect(container.textContent).toMatch(/Pick a species and enter/);
  });

  it('filters by the lowest possible IV and the starting level', () => {
    const { container } = renderApp(<CpIvScreen />);
    set(container, 'cpiv-lv0', '2');
    expect(rows(container)).toHaveLength(13);
    set(container, 'cpiv-lv0', '');
    fireEvent.click(container.querySelector('[aria-label="Lowest possible IV"]')!);
    fireEvent.click([...document.querySelectorAll('[role="option"]')].find((o) => o.textContent?.includes('Lucky'))!);
    expect(container.textContent).toMatch(/0 rolls fit/);
  });
});
