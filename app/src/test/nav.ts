import { fireEvent } from '@testing-library/react';
import { SCREEN_DEFS } from '../lib/screens';

/** Navigate as a person does: pick the screen in the sidebar. */
export function goTo(container: HTMLElement, label: string): void {
  const def = SCREEN_DEFS.find((d) => d.label === label)!;
  fireEvent.click(container.querySelector(`.nav-tab[data-screen="${def.id}"]`)!);
}
