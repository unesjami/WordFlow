import {describe,it,expect,vi} from 'vitest';
import {renderToStaticMarkup} from 'react-dom/server';
import type {User} from '@supabase/supabase-js';
import {PasswordSettings} from './PasswordSettings';
vi.mock('../../services/supabase',()=>({supabase:{auth:{}}}));
const account=(email:string|undefined,providers:string[]=['email']):User=>({id:'settings-test',aud:'authenticated',email,app_metadata:{providers},user_metadata:{},created_at:'2026-01-01T00:00:00Z'});
describe('persistent account settings rows',()=>{
 it('renders email and password immediately without awaiting vocabulary sync',()=>{
  const html=renderToStaticMarkup(<PasswordSettings user={account('test@example.com')}/>);
  expect(html).toContain('Email address');expect(html).toContain('test@example.com');expect(html).toContain('Change email');expect(html).toContain('Change password');
  expect(html).toContain('wf-setting-row wf-account-email');expect(html).toContain('wf-setting-row wf-account-password-row');
 });
 it('keeps both rows when an account email is temporarily unavailable',()=>{
  const html=renderToStaticMarkup(<PasswordSettings user={account(undefined)}/>);
  expect(html).toContain('No email address');expect(html).toContain('Change email');expect(html).toContain('Change password');
  expect(html).toMatch(/<button[^>]*disabled=""[^>]*>Change email<\/button>/);
 });
 it('keeps Google-only accounts and the Add password action visible',()=>{
  const html=renderToStaticMarkup(<PasswordSettings user={account('test@example.com',['google'])}/>);
  expect(html).toContain('Change email');expect(html).toContain('Add password');
 });
 it('keeps rows visible while account actions are temporarily disabled',()=>{
  const html=renderToStaticMarkup(<PasswordSettings user={account('test@example.com')} disabled/>);
  expect(html).toContain('Email address');expect(html).toContain('Change password');expect((html.match(/disabled=""/g)??[]).length).toBe(2);
 });
 it('renders the updated email on a subsequent account render',()=>{
  const html=renderToStaticMarkup(<PasswordSettings user={account('updated@example.com')}/>);
  expect(html).toContain('updated@example.com');expect(html).not.toContain('test@example.com');
 });
});
