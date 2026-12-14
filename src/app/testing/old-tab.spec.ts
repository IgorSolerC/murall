import { TestBed } from '@angular/core/testing';
import { forgetNewerBuild } from '../core/keep-unknown';
import { NewerBuild, TRIED_KEY } from '../core/newer-build';
import { thawStorage } from '../core/storage';

/**
 * Para um teste que mostra a aba velha (core/newer-build.ts): a trava não recarrega a página de verdade (o que
 * derrubaria o Karma) e a aba fica à vista. `done` desfaz tudo (o armazenamento volta a gravar, a aba deixa de ser a
 * velha); chame num `finally`.
 */
export function holdOldTab(): { newer: NewerBuild; reload: jasmine.Spy; done: () => void } {
  const newer = TestBed.inject(NewerBuild);
  const reload = jasmine.createSpy('reload');
  newer.reload = reload;
  newer.hidden = () => false;
  return {
    newer,
    reload,
    done: () => {
      newer.blocked.set(null);
      thawStorage();
      forgetNewerBuild();
      sessionStorage.removeItem(TRIED_KEY);
    },
  };
}
