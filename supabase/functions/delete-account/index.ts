import { createClient } from 'npm:@supabase/supabase-js@2.49.4';

const headers = {
  'Access-Control-Allow-Origin': 'https://wordflow-web.pages.dev',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Content-Type': 'application/json',
  'Cache-Control': 'no-store',
};
const reply = (status: number, body: object) => new Response(JSON.stringify(body), {status, headers});
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, {status:204, headers});
  if (req.method !== 'POST') return reply(405, {error:'Method not allowed'});
  const token = req.headers.get('Authorization')?.match(/^Bearer (\S+)$/i)?.[1];
  if (!token) return reply(401, {error:'Sign in required'});
  try {
    const body = await req.json().catch(() => null);
    if (body?.confirmation !== 'DELETE' || typeof body.email !== 'string' || Object.keys(body).length !== 2) return reply(400, {error:'Confirmation required'});
    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {auth:{persistSession:false,autoRefreshToken:false}});
    const {data:{user},error:authError} = await admin.auth.getUser(token);
    if (authError || !user) return reply(401, {error:'Sign in required'});
    if (!user.email || body.email.trim().toLowerCase() !== user.email.trim().toLowerCase()) return reply(400, {error:'Email confirmation does not match'});
    const {error:signOutError} = await admin.auth.admin.signOut(token,'global');
    if (signOutError) return reply(503, {error:'Unable to revoke sessions'});
    const {error:deleteError} = await admin.auth.admin.deleteUser(user.id,false);
    if (deleteError) return reply(500, {error:'Could not delete account'});
    return reply(200, {deleted:true});
  } catch {
    return reply(500, {error:'Could not delete account'});
  }
});