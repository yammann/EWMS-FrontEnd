import { defineConfig, devices } from '@playwright/test';

/**
 * اختبارات التدفقات الرئيسية (شبكة أمان لإعادة الهيكلة).
 * تحتاج: الـ API على https://localhost:7181 و`ng serve` على 4200 (يشغّلهما المستخدم).
 * بيانات الدخول من متغيرات البيئة فقط — لا تُحفظ في الشيفرة:
 *   E2E_ADMIN_EMAIL (افتراضي admin@system.com) و E2E_ADMIN_PASSWORD (مطلوب).
 */
export default defineConfig({
  testDir: './e2e',
  timeout: 90_000, // اختبارات crud تحفظ وتعيد القراءة مرات؛ على جهاز مشغول تتجاوز 45 ث
  expect: { timeout: 10_000 },
  fullyParallel: true,
  workers: 3,
  retries: 0,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: process.env['E2E_BASE_URL'] ?? 'http://localhost:4200',
    locale: 'ar',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure'
  },
  projects: [
    // setup يسجّل الدخول؛ وبعد انتهاء كل الاختبارات يحذف cleanup بيانات «e2e …» المتبقية
    { name: 'setup', testMatch: /auth\.setup\.ts/, use: { ...devices['Desktop Chrome'], channel: 'chrome' }, teardown: 'cleanup' },
    { name: 'cleanup', testMatch: /cleanup\.teardown\.ts/ },
    {
      name: 'chrome',
      // Chrome المثبّت على الجهاز — بلا تنزيل متصفح إضافي
      use: { ...devices['Desktop Chrome'], channel: 'chrome', storageState: 'e2e/.auth/admin.json', viewport: { width: 1440, height: 900 } },
      dependencies: ['setup'],
      testIgnore: /auth\.setup\.ts|cleanup\.teardown\.ts|visual-parity\.spec\.ts/
    },
    {
      // مقارنة الشكل بعد الاختبارات الوظيفية: سجلات «e2e …» التي ينشئها crud أثناء تشغيله لا تظهر في اللقطات
      // (إن فشل اختبار وظيفي لا تُشغَّل؛ ولتشغيلها وحدها: npx playwright test --project=visual --no-deps بعد setup)
      name: 'visual',
      use: { ...devices['Desktop Chrome'], channel: 'chrome', storageState: 'e2e/.auth/admin.json', viewport: { width: 1440, height: 900 } },
      dependencies: ['chrome'],
      testMatch: /visual-parity\.spec\.ts/
    }
  ]
});
