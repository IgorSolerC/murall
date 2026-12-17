import { provideZonelessChangeDetection, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { CloudAccount } from './cloud-account';
import { KanbanPeople } from './kanban-people';
import { assignedOf, peopleLine } from './board-people';
import { SharedGroup } from './shared-groups';
import { SharedGroupsStore } from './shared-groups-store';

/** Quem pode ser alocado nas anotações de um quadro (PLANO-ALOCAR-PESSOAS.md). */
describe('KanbanPeople: as pessoas do grupo de um quadro', () => {
  const ANA = { codigo: 'AAAA-1111', nome: 'Ana', foto: { emoji: '🐱', cor: 'rosa' as const } };
  const BIA = { codigo: 'BBBB-2222', nome: 'Bia', foto: null };
  const ZECA = { codigo: 'ZZZZ-3333', nome: 'Zeca', foto: null };
  const group = (papel: SharedGroup['papel'], membros: SharedGroup['membros']): SharedGroup => ({
    id: 'gTrabalho001',
    dono: ANA,
    papel,
    rev: 1,
    versao: 1,
    dados: { nome: 'Trabalho' },
    publico: false,
    notas: 0,
    membros,
    atualizadoEm: '',
  });
  let current: SharedGroup | undefined;

  function setup(me = BIA.codigo) {
    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        { provide: SharedGroupsStore, useValue: { groupOfBoard: (id: string) => (id === 'q-trabalho' ? current : undefined) } },
        { provide: CloudAccount, useValue: { account: signal({ codigo: me }) } },
      ],
    });
    return TestBed.inject(KanbanPeople);
  }

  afterEach(() => TestBed.resetTestingModule());

  it('você primeiro, depois o dono e os outros pelo nome; a mesma lista para todas as fichas', () => {
    current = group('editor', [
      { ...ZECA, papel: 'leitor', desde: '' },
      { ...BIA, papel: 'editor', desde: '' },
    ]);
    const people = setup();
    const team = people.of('q-trabalho')!;
    expect(team.people.map((p) => [p.nome, p.role])).toEqual([
      ['Bia', 'Você'],
      ['Ana', 'Dono'],
      ['Zeca', 'Leitor'],
    ]);
    expect(team.canAssign).toBeTrue();
    expect(people.of('q-trabalho')).toBe(team);
    // mexer no quadro regrava o documento do grupo (outro objeto): sem mudar as pessoas, a mesma lista
    current = { ...current, rev: 2, dados: { nome: 'Trabalho', kanban: {} } };
    expect(people.of('q-trabalho')).toBe(team);
    current = { ...current, membros: [...current.membros, { ...ANA, codigo: 'CCCC-4444', nome: 'Cris', papel: 'editor', desde: '' }] };
    expect(people.of('q-trabalho')).not.toBe(team);
    expect(assignedOf(team, [ZECA.codigo, 'SAIU-0000', ANA.codigo]).map((p) => p.nome)).toEqual(['Zeca', 'Ana']);
    expect(peopleLine(assignedOf(team, [ANA.codigo, BIA.codigo, ZECA.codigo]))).toBe('Ana, você e Zeca');
  });

  it('num quadro só seu, ou num grupo sem mais ninguém, ninguém; quem só lê não aloca', () => {
    current = group('dono', []);
    const people = setup(ANA.codigo);
    expect(people.of('q-trabalho')).toBeNull();
    expect(people.of('q-outro')).toBeNull();
    current = group('leitor', [{ ...BIA, papel: 'leitor', desde: '' }]);
    expect(people.of('q-trabalho')?.canAssign).toBeFalse();
  });
});
