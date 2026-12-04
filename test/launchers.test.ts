import { describe, expect, it } from 'vitest';
import { battlenetAccountName, eaUserId, maskEmail, ubisoftUserName } from '../src/main/accounts/launchers';

describe('accounts signed into the launchers', () => {
  it('masks emails', () => expect(maskEmail('joao@gmail.com')).toBe('j***@gmail.com'));
  it('Battle.net: first saved account name, masked', () => {
    expect(battlenetAccountName('{"Client":{"SavedAccountNames":"joao@gmail.com,outro@x.pt"}}')).toBe('j***@gmail.com');
    expect(battlenetAccountName('{"Client":{}}')).toBeUndefined();
    expect(battlenetAccountName('lixo')).toBeUndefined();
  });
  it('Ubisoft: user.username from settings.yaml', () => {
    expect(ubisoftUserName('misc:\n  username: nope\nuser:\n  language: pt\n  username: JoaoS\n')).toBe('JoaoS');
    expect(ubisoftUserName('user:\n  language: pt\n')).toBeUndefined();
    expect(ubisoftUserName('masters:\n  username: JoaoS\nuser:\n  language: pt\n')).toBe('JoaoS');
  });
  it('EA: the user id from user_<id>.ini', () => {
    expect(eaUserId(['machine.ini', 'user_1012345678.ini'])).toBe('1012345678');
    expect(eaUserId(['machine.ini'])).toBeUndefined();
  });
});
