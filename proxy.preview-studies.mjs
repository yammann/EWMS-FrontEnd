// معاينة لوحة مؤشرات الدراسات قبل تعديل الباكاند — للتطوير المحلي فقط، لا يُنشر ولا يُستعمل في الإنتاج.
// التشغيل:  npx ng serve --port 4300 --proxy-config proxy.preview-studies.mjs
// - كل طلبات /api و/hubs تذهب إلى الباكاند المحلي كالمعتاد (https://localhost:7181).
// - GET /api/Dashboard/Studies يُجاب ببيانات تجريبية من هذا الملف (الرابط غير موجود في الباكاند بعد).
// - ردّا تسجيل الدخول و/Auth/Permissions تُضاف إليهما صلاحية ViewStudyDashboard ليظهر الرابط وتفتح الصفحة.
// احذف هذا الملف بعد نشر تعديل الباكاند.
import https from 'node:https';

const TARGET = 'https://localhost:7181';
const EXTRA_PERMISSION = 'ViewStudyDashboard';

const c = (awaitingAssignment, assigned, startOrdered, responded, cancelled, delivered) =>
  ({ awaitingAssignment, assigned, startOrdered, responded, cancelled, delivered });

const branches = [
  { studyBranchId: 1, name: 'المركزية', code: 0, counts: c(63, 16, 3, 24, 5, 42), estimatedCostSyp: 182_000_000, unconvertedCostCount: 0 },
  { studyBranchId: 4, name: 'الوسطى', code: 3, counts: c(26, 18, 0, 6, 2, 96), estimatedCostSyp: 64_000_000, unconvertedCostCount: 0 },
  { studyBranchId: 2, name: 'الشمالية', code: 1, counts: c(46, 18, 0, 8, 4, 32), estimatedCostSyp: 25_000_000, unconvertedCostCount: 0 },
  { studyBranchId: 5, name: 'الغربية', code: 4, counts: c(17, 10, 0, 3, 0, 46), estimatedCostSyp: 24_000_000, unconvertedCostCount: 0 },
  { studyBranchId: 3, name: 'الجنوبية', code: 2, counts: c(14, 4, 0, 9, 5, 26), estimatedCostSyp: 11_000_000, unconvertedCostCount: 0 },
  { studyBranchId: 6, name: 'الشرقية', code: 5, counts: c(13, 10, 0, 6, 0, 6), estimatedCostSyp: 2_000_000, unconvertedCostCount: 0 }
].map(b => ({ ...b, total: Object.values(b.counts).reduce((s, n) => s + n, 0) }));

const sum = key => branches.reduce((s, b) => s + b.counts[key], 0);
const sample = {
  branchName: 'بيانات تجريبية — فرع الدراسات',
  total: branches.reduce((s, b) => s + b.total, 0),
  counts: c(sum('awaitingAssignment'), sum('assigned'), sum('startOrdered'), sum('responded'), sum('cancelled'), sum('delivered')),
  byStudyBranch: branches,
  generatedAt: new Date().toISOString()
};

const readBody = req => new Promise((resolve, reject) => {
  const chunks = [];
  req.on('data', d => chunks.push(d));
  req.on('end', () => resolve(Buffer.concat(chunks)));
  req.on('error', reject);
});

/** يمرر الطلب إلى الباكاند المحلي ويعيد ردّه كاملاً (بلا ضغط ليُقرأ JSON) */
const forward = (req, body) => new Promise((resolve, reject) => {
  const headers = { ...req.headers, host: 'localhost:7181' };
  delete headers['accept-encoding'];
  if (body) headers['content-length'] = String(body.length);
  const out = https.request(TARGET + req.url, { method: req.method, headers, rejectUnauthorized: false }, res => {
    const chunks = [];
    res.on('data', d => chunks.push(d));
    res.on('end', () => resolve({ status: res.statusCode ?? 502, headers: res.headers, body: Buffer.concat(chunks).toString('utf8') }));
  });
  out.on('error', reject);
  if (body) out.write(body);
  out.end();
});

const sendJson = (res, status, payload) => {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8' });
  res.end(typeof payload === 'string' ? payload : JSON.stringify(payload));
};

export default {
  '/api': {
    target: TARGET,
    secure: false,
    changeOrigin: true,
    bypass: async (req, res) => {
      const path = (req.url ?? '').split('?')[0].toLowerCase();
      if (req.method === 'GET' && path === '/api/dashboard/studies') {
        sendJson(res, 200, sample);
        return req.url;
      }
      const isLogin = req.method === 'POST' && path === '/api/auth/login';
      const isPermissions = req.method === 'GET' && path === '/api/auth/permissions';
      if (!isLogin && !isPermissions) return undefined;

      const reply = await forward(req, isLogin ? await readBody(req) : undefined);
      let body = reply.body;
      if (reply.status === 200) {
        const json = JSON.parse(body);
        if (Array.isArray(json.permissions) && !json.permissions.includes(EXTRA_PERMISSION)) json.permissions.push(EXTRA_PERMISSION);
        body = JSON.stringify(json);
      }
      sendJson(res, reply.status, body);
      return req.url;
    }
  },
  '/hubs': { target: TARGET, secure: false, changeOrigin: true, ws: true }
};
