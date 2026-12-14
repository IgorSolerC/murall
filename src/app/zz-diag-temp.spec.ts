// TEMPORÁRIO: diagnóstico das falhas de ordem de rich-editor.grows.spec.ts. Sem it nem describe.
export {};

const estado = () => ({
  w: innerWidth,
  h: innerHeight,
  vvh: visualViewport?.height,
  vvt: visualViewport?.offsetTop,
  sy: scrollY,
  docH: document.documentElement.scrollHeight,
  bodyH: document.body.getBoundingClientRect().height,
  htmlCls: document.documentElement.className,
  htmlSt: document.documentElement.getAttribute('style'),
  bodyCls: document.body.className,
  bodySt: document.body.getAttribute('style'),
  body: [...document.body.children]
    .filter((e) => !['SCRIPT', 'STYLE', 'LINK'].includes(e.tagName))
    .map((e) => {
      const r = e.getBoundingClientRect();
      return `${e.tagName}.${e.className}#${e.id}@${Math.round(r.top)}+${Math.round(r.height)}`;
    }),
  fonts: [...document.fonts].filter((f) => f.status === 'loaded').map((f) => `${f.family} ${f.weight}`),
  ls: Object.keys(localStorage),
});

let n = 0;
(jasmine.getEnv() as any).addReporter({
  jasmineStarted: () => console.log('DIAG inicio ' + JSON.stringify(estado())),
  specStarted: (r: any) => {
    n++;
    if (r.fullName.startsWith('a folha que cresce')) console.log(`DIAG antes #${n} ${r.description.slice(0, 50)} ` + JSON.stringify(estado()));
  },
  specDone: (r: any) => {
    if (r.fullName.startsWith('a folha que cresce')) console.log(`DIAG fim #${n} ${r.status} ${r.description.slice(0, 50)} ` + JSON.stringify(r.failedExpectations.map((f: any) => f.message)));
  },
  jasmineDone: (r: any) => console.log(`DIAG semente ${r.order.seed} total ${n} ${r.overallStatus}`),
});
