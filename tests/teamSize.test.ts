import { expect, test } from 'bun:test';
import { describeTeamSize } from '../src/helper/teamSize';

const team = (...roles: string[]) => roles.map((role) => ({ role }));

test('counts Vorstand and Admin as members and Frischlinge separately', () => {
  expect(describeTeamSize(team('Admin', 'Vorstand', 'Mitglied', 'Frischling'))).toBe('3 Mitglieder und 1 Frischling (Anwärter)');
  expect(describeTeamSize(team('Mitglied', 'Frischling', 'Frischling'))).toBe('1 Mitglied und 2 Frischlinge (Anwärter)');
});

test('leaves out what there is none of', () => {
  expect(describeTeamSize(team('Mitglied', 'Mitglied'))).toBe('2 Mitglieder');
  expect(describeTeamSize([])).toBeNull();
});
