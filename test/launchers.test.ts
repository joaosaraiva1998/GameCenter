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

describe('Epic and GOG Galaxy launcher accounts', () => {
  it('Epic: only the RememberMe flag is read, never its Data', async () => {
    const { epicRemembered } = await import('../src/main/accounts/launchers');
    expect(epicRemembered('[RememberMe]\r\nEnable=True\r\nData=secret\r\n')).toBe(true);
    expect(epicRemembered('[RememberMe]\nEnable=False\n')).toBe(false);
    expect(epicRemembered('[Other]\nEnable=True\n')).toBe(false);
  });
  it('GOG Galaxy: the user id is the numeric web cache folder', async () => {
    const { gogUserId } = await import('../src/main/accounts/launchers');
    expect(gogUserId(['common', '48628349957132247'])).toBe('48628349957132247');
    expect(gogUserId(['common'])).toBeUndefined();
  });
});
