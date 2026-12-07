// ===== STEP 1: paste YOUR Supabase details here =====
// Supabase dashboard -> Project Settings -> API
// Use the Project URL and the "anon" public key. NEVER the service-role key.
const CONFIG = {
  SUPABASE_URL: 'YOUR_SUPABASE_URL',          // e.g. https://abcdxyz.supabase.co
  SUPABASE_ANON_KEY: 'YOUR_SUPABASE_ANON_KEY' // starts with eyJ...
};

// Friendly warning if not configured yet
if (CONFIG.SUPABASE_URL.startsWith('YOUR_') || CONFIG.SUPABASE_ANON_KEY.startsWith('YOUR_')) {
  document.addEventListener('DOMContentLoaded', () => {
    const b = document.createElement('div');
    b.style.cssText = 'position:fixed;top:0;left:0;right:0;z-index:9999;background:#b91c1c;color:#fff;padding:10px;text-align:center;font:14px sans-serif';
    b.textContent = 'Setup needed: open config.js and add your Supabase URL + anon key (see README).';
    document.body.appendChild(b);
  });
}
