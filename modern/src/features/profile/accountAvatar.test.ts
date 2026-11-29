import {describe,it,expect} from 'vitest';
import type {User} from '@supabase/supabase-js';
import {accountAvatarUrl} from './accountAvatar';
const photo='https://lh3.googleusercontent.com/a/example';
describe('account profile photo',()=>{
 it('uses the Google identity photo before general metadata',()=>{
  const user={user_metadata:{avatar_url:'https://lh3.googleusercontent.com/old'},identities:[{provider:'google',identity_data:{picture:photo}}]} as Pick<User,'user_metadata'|'identities'>;
  expect(accountAvatarUrl(user)).toBe(photo);
 });
 it('uses account metadata if identities are absent',()=>{
  expect(accountAvatarUrl({user_metadata:{avatar_url:photo}})).toBe(photo);
 });
 it('rejects untrusted, non-HTTPS and malformed photo URLs',()=>{
  for(const value of ['http://lh3.googleusercontent.com/a','https://googleusercontent.com.example.com/a','javascript:alert(1)','https://other.example/a','bad'])expect(accountAvatarUrl({user_metadata:{picture:value}})).toBe('');
  expect(accountAvatarUrl({user_metadata:{}})).toBe('');
 });
});
