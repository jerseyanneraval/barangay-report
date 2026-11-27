const base = 'http://localhost:3000/api';

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

async function request(path, options = {}) {
  const response = await fetch(`${base}${path}`, options);
  const text = await response.text();
  let body = null;
  if (text) {
    try {
      body = JSON.parse(text);
    } catch {
      body = text;
    }
  }
  return { status: response.status, body };
}

const png = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);

const health = await request('/health');
assert(health.status === 200, `health ${health.status}`);

const noToken = await request('/reports');
assert(noToken.status === 401, `expected 401 without token, got ${noToken.status}`);

const categories = await request('/categories');
assert(categories.status === 200 && categories.body.length >= 4, 'categories missing');
const categoryId = categories.body[0].id;

const created = await request('/reports', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    categoryId,
    description: 'The streetlight in front of the barangay hall is broken.',
    location: 'Purok 3, near the barangay hall',
  }),
});
assert(created.status === 201, `create report ${created.status} ${JSON.stringify(created.body)}`);
assert(created.body.reportCode.startsWith('BR-'), 'missing report code');
const reportCode = created.body.reportCode;

const tracked = await request(`/reports/track/${reportCode}`);
assert(tracked.status === 200 && tracked.body.status === 'submitted', 'track failed');

const login = await request('/auth/login', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    email: 'admin@barangay.local',
    password: 'Admin@12345',
  }),
});
assert(login.status === 200 && login.body.accessToken, `login ${login.status}`);
const token = login.body.accessToken;
const auth = { Authorization: `Bearer ${token}` };

const me = await request('/auth/me', { headers: auth });
assert(me.status === 200 && me.body.role === 'admin', 'me failed');

const staffView = await request(`/reports/code/${reportCode}`, { headers: auth });
assert(staffView.status === 200, 'staff lookup failed');
const reportId = staffView.body.id;

const listed = await request('/reports?page=1&limit=10', { headers: auth });
assert(listed.status === 200 && listed.body.meta.total >= 1, 'list failed');

const patched = await request(`/reports/${reportId}`, {
  method: 'PATCH',
  headers: { ...auth, 'Content-Type': 'application/json' },
  body: JSON.stringify({ staffNotes: 'Assigned to the maintenance team.' }),
});
assert(patched.status === 200 && patched.body.staffNotes.includes('maintenance'), 'patch failed');

const status = await request(`/reports/${reportId}/status`, {
  method: 'POST',
  headers: { ...auth, 'Content-Type': 'application/json' },
  body: JSON.stringify({
    status: 'verified',
    note: 'Confirmed on site. The streetlight is out.',
  }),
});
assert(status.status === 200 && status.body.status === 'verified', `status ${status.status}`);

const history = await request(`/reports/${reportId}/history`, { headers: auth });
assert(history.status === 200 && history.body.length === 2, 'history failed');

const summary = await request('/reports/summary', { headers: auth });
assert(summary.status === 200 && summary.body.total >= 1, 'summary failed');

const form = new FormData();
form.append('photo', new Blob([png], { type: 'image/png' }), 'streetlight.png');
const uploaded = await request(`/reports/${reportId}/attachments`, {
  method: 'POST',
  headers: auth,
  body: form,
});
assert(uploaded.status === 201, `upload ${uploaded.status} ${JSON.stringify(uploaded.body)}`);
const attachmentId = uploaded.body.id;
const file = await fetch(`http://localhost:3000${uploaded.body.url}`);
assert(file.status === 200, `static file ${file.status}`);

const attachment = await request(`/attachments/${attachmentId}`, { headers: auth });
assert(attachment.status === 200, 'get attachment failed');

const files = await request(`/reports/${reportId}/attachments`, { headers: auth });
assert(files.status === 200 && files.body.length === 1, 'list attachments failed');

const category = await request('/categories', {
  method: 'POST',
  headers: { ...auth, 'Content-Type': 'application/json' },
  body: JSON.stringify({
    name: 'Clogged Drainage',
    description: 'Canals and drains that are blocked.',
  }),
});
assert(category.status === 201, `create category ${category.status}`);

const categoryUpdated = await request(`/categories/${category.body.id}`, {
  method: 'PATCH',
  headers: { ...auth, 'Content-Type': 'application/json' },
  body: JSON.stringify({ description: 'Blocked canals, drains, and culverts.' }),
});
assert(categoryUpdated.status === 200, 'patch category failed');

const allCategories = await request('/categories/all', { headers: auth });
assert(allCategories.status === 200, 'all categories failed');

const user = await request('/users', {
  method: 'POST',
  headers: { ...auth, 'Content-Type': 'application/json' },
  body: JSON.stringify({
    fullName: 'Maria Santos',
    email: 'maria.santos@barangay.local',
    password: 'Staff@12345',
    role: 'staff',
  }),
});
assert(user.status === 201, `create user ${user.status} ${JSON.stringify(user.body)}`);

const users = await request('/users', { headers: auth });
assert(users.status === 200 && users.body.length >= 2, 'list users failed');

const userUpdated = await request(`/users/${user.body.id}`, {
  method: 'PATCH',
  headers: { ...auth, 'Content-Type': 'application/json' },
  body: JSON.stringify({ fullName: 'Maria D. Santos' }),
});
assert(userUpdated.status === 200, 'patch user failed');

const staffLogin = await request('/auth/login', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    email: 'maria.santos@barangay.local',
    password: 'Staff@12345',
  }),
});
assert(staffLogin.status === 200, 'staff login failed');
const staffAuth = { Authorization: `Bearer ${staffLogin.body.accessToken}` };
const forbidden = await request('/users', { headers: staffAuth });
assert(forbidden.status === 403, `staff should be forbidden, got ${forbidden.status}`);

const removedAttachment = await request(`/attachments/${attachmentId}`, {
  method: 'DELETE',
  headers: auth,
});
assert(removedAttachment.status === 204, `delete attachment ${removedAttachment.status}`);

const removedReport = await request(`/reports/${reportId}`, {
  method: 'DELETE',
  headers: auth,
});
assert(removedReport.status === 204, `delete report ${removedReport.status}`);

const removedUser = await request(`/users/${user.body.id}`, {
  method: 'DELETE',
  headers: auth,
});
assert(removedUser.status === 204, `delete user ${removedUser.status}`);

const removedCategory = await request(`/categories/${category.body.id}`, {
  method: 'DELETE',
  headers: auth,
});
assert(removedCategory.status === 204, `delete category ${removedCategory.status}`);

const missing = await request('/reports/track/BR-ZZZZZZ');
assert(missing.status === 404, 'missing report should be 404');

console.log('All API checks passed.');
