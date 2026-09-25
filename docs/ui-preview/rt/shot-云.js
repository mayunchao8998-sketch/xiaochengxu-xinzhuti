const { chromium } = require(process.env.PW || 'playwright');
(async () => { const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium-1194/chrome-linux/chrome' }).catch(() => chromium.launch());
  const p = await b.newPage({ viewport: { width: 1900, height: 3000 } });
  for (const f of process.argv.slice(2)) { await p.goto('file://' + f); await p.waitForTimeout(1500); await p.screenshot({ path: f.replace(/\.html$/, '.png'), fullPage: true }); console.log('shot', f); }
  await b.close(); })();
