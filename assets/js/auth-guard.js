(function (global) {
    'use strict';

    const KEYS = Object.freeze({
        loginPage: 'index.html',
        token: 'ruwai_token',
        email: 'ruwai_email',
        role: 'ruwai_role',
        satker: 'ruwai_satker',
        session: 'ruwai_session',
        name: 'ruwai_name',
        adminMode: 'bps_lampung_admin_mode',
        cacheNews: 'ruwai_cached_news_v1'
    });

    const ADMIN_ROLES = Object.freeze(['superadmin', 'admin', 'admin_utama']);
    const BPS_EMAIL_REGEX = /^[a-z0-9._%+-]+@bps\.go\.id$/i;

    function safeGetStorage(key) {
        let localVal = '';
        let sessionVal = '';
        try {
            localVal = localStorage.getItem(key) || '';
        } catch (_) {}
        try {
            sessionVal = sessionStorage.getItem(key) || '';
        } catch (_) {}
        return (localVal || sessionVal).trim();
    }

    function safeSetLocal(key, value) {
        try {
            localStorage.setItem(key, value);
        } catch (_) {}
    }

    function safeRemoveStorage(key) {
        try {
            localStorage.removeItem(key);
        } catch (_) {}
        try {
            sessionStorage.removeItem(key);
        } catch (_) {}
    }

    function isValidBpsEmail(email) {
        const normalized = String(email || '').trim().toLowerCase();
        return Boolean(normalized && BPS_EMAIL_REGEX.test(normalized));
    }

    function isValidToken(token, minLength) {
        const minLen = typeof minLength === 'number' && minLength > 0 ? minLength : 1;
        return String(token || '').trim().length >= minLen;
    }

    function isAdminRole(role) {
        return ADMIN_ROLES.includes(String(role || '').trim().toLowerCase());
    }

    function formatRoleLabel(role, isAdmin) {
        if (isAdmin) return 'Admin';
        if (String(role || '').trim().toLowerCase() === 'editor') return 'Editor Humas';
        return 'Viewer';
    }

    function readSession(options) {
        const opts = options || {};
        const minTokenLength = typeof opts.minTokenLength === 'number' ? opts.minTokenLength : 1;
        try {
            const token = safeGetStorage(KEYS.token);
            const email = safeGetStorage(KEYS.email).toLowerCase();
            if (!isValidToken(token, minTokenLength) || !isValidBpsEmail(email)) {
                return null;
            }
            const role = (safeGetStorage(KEYS.role) || 'viewer').toLowerCase();
            const satker = safeGetStorage(KEYS.satker) || '1800';
            const isAdmin = isAdminRole(role);
            return {
                token,
                email,
                role,
                satker,
                isAdmin,
                roleLabel: formatRoleLabel(role, isAdmin)
            };
        } catch (_) {
            return null;
        }
    }

    function clearSession(extraKeys) {
        const keysToRemove = [
            KEYS.token,
            KEYS.email,
            KEYS.role,
            KEYS.satker,
            KEYS.session,
            KEYS.name,
            KEYS.adminMode
        ];
        if (Array.isArray(extraKeys)) {
            extraKeys.forEach((k) => {
                if (k && !keysToRemove.includes(k)) keysToRemove.push(k);
            });
        }
        keysToRemove.forEach(safeRemoveStorage);
        try {
            delete global.__RUWAI_SESSION__;
        } catch (_) {
            global.__RUWAI_SESSION__ = undefined;
        }
    }

    function redirectToLogin(options) {
        const opts = options || {};
        const loginPage = opts.loginPage || KEYS.loginPage;
        const includeNext = opts.includeNext !== false;
        const fallbackNext = opts.fallbackNext || 'dashboard.html';
        try {
            if (includeNext) {
                const currentFile = global.location.pathname.split('/').pop() || fallbackNext;
                global.location.replace(`${loginPage}?next=${encodeURIComponent(currentFile)}`);
            } else {
                global.location.replace(loginPage);
            }
        } catch (_) {
            global.location.replace(loginPage);
        }
    }

    function enforcePreRenderGuard(options) {
        const session = readSession(options);
        if (!session) {
            redirectToLogin(options);
            return null;
        }
        global.__RUWAI_SESSION__ = session;
        return session;
    }

    function applyAdminVisibility(isAdmin, options) {
        const opts = options || {};
        const adminFlag = Boolean(isAdmin);
        document.querySelectorAll('.admin-only').forEach((el) => {
            el.classList.toggle('hidden', !adminFlag);
        });
        if (!adminFlag && typeof opts.onNonAdmin === 'function') {
            opts.onNonAdmin();
        }
    }

    function updateStoredRole(role, satker) {
        const freshRole = String(role || 'viewer').trim().toLowerCase();
        const currentSession = global.__RUWAI_SESSION__ || readSession();
        const freshSatker = String(satker || (currentSession && currentSession.satker) || '1800').trim();
        safeSetLocal(KEYS.role, freshRole);
        safeSetLocal(KEYS.satker, freshSatker);
        const isAdmin = isAdminRole(freshRole);
        if (currentSession) {
            global.__RUWAI_SESSION__ = Object.assign({}, currentSession, {
                role: freshRole,
                satker: freshSatker,
                isAdmin,
                roleLabel: formatRoleLabel(freshRole, isAdmin)
            });
        }
        return {
            role: freshRole,
            satker: freshSatker,
            isAdmin,
            roleLabel: formatRoleLabel(freshRole, isAdmin)
        };
    }

    global.RuwaiAuth = Object.freeze({
        KEYS,
        ADMIN_ROLES,
        isValidBpsEmail,
        isValidToken,
        isAdminRole,
        formatRoleLabel,
        readSession,
        clearSession,
        redirectToLogin,
        enforcePreRenderGuard,
        applyAdminVisibility,
        updateStoredRole
    });
})(window);
