const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();

  // Track console errors
  const errors = [];
  page.on('console', msg => {
    if (msg.type() === 'error') {
      errors.push(msg.text());
    }
  });

  page.on('pageerror', error => {
    errors.push(error.message);
  });

  try {
    console.log('Navigating to http://localhost:5173...');
    await page.goto('http://localhost:5173', { waitUntil: 'networkidle', timeout: 30000 });

    // Wait a bit for React to hydrate
    await page.waitForTimeout(2000);

    // Check for white screen - body should have content
    const bodyText = await page.locator('body').textContent();
    const hasContent = bodyText && bodyText.trim().length > 100;

    // Check for error boundary
    const errorBoundary = await page.locator('text=Something went wrong').count();
    const hasErrorBoundary = errorBoundary > 0;

    // Check for loading state
    const loadingText = await page.locator('text=Loading KomaruChess').count();
    const isLoading = loadingText > 0;

    // Check for login page (if not authenticated)
    const loginText = await page.locator('text=Welcome to KomaruChess').count();
    const isLoginPage = loginText > 0;

    // Check for main app elements
    const hasHeader = await page.locator('text=KomaruChess').first().count();
    const hasSidebar = await page.locator('text=Play').count();

    console.log('\n--- Test Results ---');
    console.log('Page loaded:', hasContent ? 'YES' : 'NO');
    console.log('Has content:', bodyText ? bodyText.trim().length + ' chars' : 'EMPTY');
    console.log('Error boundary shown:', hasErrorBoundary ? 'YES' : 'NO');
    console.log('Still loading:', isLoading ? 'YES' : 'NO');
    console.log('Login page shown:', isLoginPage ? 'YES' : 'NO');
    console.log('Header visible:', hasHeader > 0 ? 'YES' : 'NO');
    console.log('Sidebar visible:', hasSidebar > 0 ? 'YES' : 'NO');
    console.log('Console errors:', errors.length);

    if (errors.length > 0) {
      console.log('\nErrors found:');
      errors.forEach(e => console.log(' - ' + e));
    }

    if (hasErrorBoundary) {
      console.log('\n❌ FAIL: Error boundary triggered (white screen prevented)');
      process.exit(1);
    } else if (!hasContent) {
      console.log('\n❌ FAIL: White screen detected (no content)');
      process.exit(1);
    } else if (isLoading) {
      console.log('\n⚠️  WARN: Still in loading state');
    } else if (isLoginPage) {
      console.log('\n✅ PASS: Login page displayed correctly (expected for unauthenticated user)');
    } else if (hasHeader && hasSidebar) {
      console.log('\n✅ PASS: Main app loaded successfully');
    } else {
      console.log('\n✅ PASS: Page loaded with content');
    }

    await browser.close();
    process.exit(0);
  } catch (err) {
    console.error('Test failed with error:', err.message);
    await browser.close();
    process.exit(1);
  }
})();