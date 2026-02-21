// ─── API Base Config ──────────────────────────────────────────────────────────
const API_BASE = '/api';

function getToken() { return localStorage.getItem('cp_token'); }
function getUser() {
    try { return JSON.parse(localStorage.getItem('cp_user') || 'null'); }
    catch { return null; }
}
function setAuthData(data) {
    if (data.token) localStorage.setItem('cp_token', data.token);
    if (data.refreshToken) localStorage.setItem('cp_refresh', data.refreshToken);
    if (data.user) localStorage.setItem('cp_user', JSON.stringify(data.user));
}
function clearAuth() {
    localStorage.removeItem('cp_token');
    localStorage.removeItem('cp_refresh');
    localStorage.removeItem('cp_user');
}
function isLoggedIn() { return !!getToken(); }
function isAdmin() {
    const u = getUser();
    return u && (u.role === 'super-admin' || u._adminRole);
}

// ─── Fetch wrapper ────────────────────────────────────────────────────────────
async function apiFetch(path, options = {}) {
    const token = getToken();
    const headers = { 'Content-Type': 'application/json', ...options.headers };
    if (token) headers['Authorization'] = `Bearer ${token}`;

    const res = await fetch(`${API_BASE}${path}`, { ...options, headers });

    if (res.status === 401) {
        // Try refresh
        const refreshToken = localStorage.getItem('cp_refresh');
        if (refreshToken) {
            const r = await fetch(`${API_BASE}/auth/refresh`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ refreshToken })
            });
            if (r.ok) {
                const d = await r.json();
                setAuthData(d);
                headers['Authorization'] = `Bearer ${d.token}`;
                return fetch(`${API_BASE}${path}`, { ...options, headers });
            } else {
                clearAuth();
                window.location.href = '/login.html';
            }
        }
    }

    if (!res.ok) {
        const err = await res.json().catch(() => ({ message: res.statusText }));
        throw Object.assign(new Error(err.message || 'Request failed'), { status: res.status, data: err });
    }

    return res.json();
}

// ─── Common API methods ────────────────────────────────────────────────────────
const api = {
    get: (path) => apiFetch(path),
    post: (path, body) => apiFetch(path, { method: 'POST', body: JSON.stringify(body) }),
    patch: (path, body) => apiFetch(path, { method: 'PATCH', body: JSON.stringify(body) }),
    delete: (path) => apiFetch(path, { method: 'DELETE' }),

    // Auth
    register: body => api.post('/auth/register', body),
    login: body => api.post('/auth/login', body),
    getMe: () => api.get('/auth/me'),

    // Complaints
    createComplaint: body => api.post('/complaints', body),
    getComplaints: (q) => api.get(`/complaints?${new URLSearchParams(q)}`),
    getComplaint: (id) => api.get(`/complaints/${id}`),
    myComplaints: () => api.get('/complaints/my'),
    upvote: (id) => api.post(`/complaints/${id}/upvote`, {}),
    comment: (id, text) => api.post(`/complaints/${id}/comment`, { text }),
    updateStatus: (id, body) => api.patch(`/complaints/${id}/status`, body),
    validateFix: (id) => api.post(`/complaints/${id}/validate`, {}),

    // Departments (public + admin management)
    getDepartments: () => api.get('/departments'),
    createDepartment: body => api.post('/admins/departments', body),
    deleteDepartment: id => api.delete(`/departments/${id}`),

    // Admin / Officer management
    adminComplaints: (q) => api.get(`/admins/me/complaints?${new URLSearchParams(q)}`),
    assignedComplaints: (q) => api.get(`/admins/me/complaints?${new URLSearchParams({ ...q, assignedToMe: 'true' })}`),
    assignOfficer: (adminId, complaintId) => api.post(`/admins/${adminId}/assign`, { complaintId }),
    getAdmins: () => api.get('/admins'),
    createAdmin: body => api.post('/admins', body),
    createOfficer: body => api.post('/admins/officers', body),
    getDeptOfficers: deptId => api.get(`/admins/departments/${deptId}/officers`),

    // Leaderboard & Feed
    leaderboard: (q) => api.get(`/leaderboard?${new URLSearchParams(q)}`),
    feed: (q) => api.get(`/feed?${new URLSearchParams(q)}`),
};

// ─── Helpers ──────────────────────────────────────────────────────────────────
function statusBadge(status) {
    const labels = {
        open: 'Open', confirmed: 'Confirmed', in_progress: 'In Progress',
        fixed_by_admin: 'Fixed', validated_by_citizen: 'Validated',
        rejected: 'Rejected', merged: 'Merged', closed: 'Closed'
    };
    return `<span class="badge badge-${status}">${labels[status] || status}</span>`;
}
function priorityBadge(p) {
    return `<span class="badge badge-${p}">${p?.charAt(0).toUpperCase() + p?.slice(1)}</span>`;
}
function deptIconHtml(dept) {
    if (!dept) return '';
    return `<span class="dept-icon dept-${dept.code}" title="${dept.name}"><i class="fa-solid ${dept.iconClass || 'fa-building'}"></i></span>`;
}
function relativeTime(date) {
    const diff = Date.now() - new Date(date).getTime();
    const mins = Math.floor(diff / 60000);
    if (mins < 1) return 'just now';
    if (mins < 60) return `${mins}m ago`;
    const hrs = Math.floor(mins / 60);
    if (hrs < 24) return `${hrs}h ago`;
    return `${Math.floor(hrs / 24)}d ago`;
}
function toast(msg, type = 'info') {
    let container = document.getElementById('toast-container');
    if (!container) {
        container = document.createElement('div');
        container.id = 'toast-container';
        container.className = 'toast-container';
        document.body.appendChild(container);
    }
    const t = document.createElement('div');
    t.className = `toast toast-${type}`;
    t.textContent = msg;
    container.appendChild(t);
    setTimeout(() => t.remove(), 3500);
}
function showError(elementId, msg) {
    const el = document.getElementById(elementId);
    if (el) { el.textContent = msg; el.className = 'alert alert-error mt-8'; }
}
function requireAuth(redirectAdmin = false) {
    if (!isLoggedIn()) { window.location.href = '/login.html'; return false; }
    if (redirectAdmin && isAdmin()) { window.location.href = '/admin-dashboard.html'; return false; }
    return true;
}
function requireAdminAuth() {
    if (!isLoggedIn()) { window.location.href = '/admin-login.html'; return false; }
    return true;
}

// Expose globally
window.api = api;
window.getUser = getUser;
window.isLoggedIn = isLoggedIn;
window.isAdmin = isAdmin;
window.setAuthData = setAuthData;
window.clearAuth = clearAuth;
window.statusBadge = statusBadge;
window.priorityBadge = priorityBadge;
window.deptIconHtml = deptIconHtml;
window.relativeTime = relativeTime;
window.toast = toast;
window.showError = showError;
window.requireAuth = requireAuth;
window.requireAdminAuth = requireAdminAuth;
