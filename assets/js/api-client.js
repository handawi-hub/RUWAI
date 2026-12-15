(function (global) {
    'use strict';

    const DEFAULT_ENDPOINT = 'https://script.google.com/macros/s/AKfycbz6rjK1i0nCWf9i2ZgH6yblzCdeiz4Cq9hMeKbrEbEZImr5vRUEel8KIP4H2c0UWYMnAA/exec';

    function getConfiguredEndpoint(customEndpoint) {
        const authCfg = global.RUWAI_AUTH || {};
        return String(customEndpoint || authCfg.endpoint || DEFAULT_ENDPOINT).trim() || DEFAULT_ENDPOINT;
    }

    function normalizeEndpoint(rawUrl, fallbackEndpoint) {
        let url = String(rawUrl || '').trim();
        if (!url) return fallbackEndpoint || '';
        if (url.includes('/edit')) {
            url = url.replace(/\/edit(\?.*)?$/, '/exec');
        }
        if (url.includes('script.google.com/macros/s/') && !url.includes('/exec')) {
            const parts = url.split('?');
            const base = parts[0].replace(/\/+$/, '');
            const query = parts[1] ? `?${parts[1]}` : '';
            url = `${base}/exec${query}`;
        }
        return url;
    }

    function buildUrl(endpoint, params) {
        const base = normalizeEndpoint(getConfiguredEndpoint(endpoint), DEFAULT_ENDPOINT);
        const parts = base.split('?');
        const baseUrl = parts[0];
        const searchParams = new URLSearchParams(parts[1] || '');
        if (params && typeof params === 'object') {
            Object.keys(params).forEach((key) => {
                const val = params[key];
                if (val !== undefined && val !== null && val !== '') {
                    searchParams.set(key, String(val));
                }
            });
        }
        const qs = searchParams.toString();
        return qs ? `${baseUrl}?${qs}` : baseUrl;
    }

    function isUnauthorizedResponse(data) {
        if (!data || typeof data !== 'object') return false;
        return Boolean(
            data.unauthorized === true ||
            data.status === 'unauthorized' ||
            data.status === 'expired'
        );
    }

    function resolveSession(sessionArg) {
        if (sessionArg && sessionArg.token) return sessionArg;
        if (global.RuwaiAuth && typeof global.RuwaiAuth.readSession === 'function') {
            return global.RuwaiAuth.readSession();
        }
        return null;
    }

    function handleUnauthorized(data, options) {
        const opts = options || {};
        if (typeof opts.onUnauthorized === 'function') {
            opts.onUnauthorized(data);
        }
    }

    async function requestGet(options) {
        const opts = options || {};
        const url = buildUrl(opts.endpoint, opts.params);
        const timeoutMs = typeof opts.timeoutMs === 'number' ? opts.timeoutMs : 15000;
        const controller = new AbortController();
        const timeoutId = timeoutMs > 0 ? setTimeout(() => controller.abort(), timeoutMs) : null;

        try {
            const response = await fetch(url, {
                method: 'GET',
                signal: controller.signal,
                cache: 'no-cache'
            });
            if (timeoutId) clearTimeout(timeoutId);
            if (!response.ok) {
                throw new Error(`HTTP ${response.status}${response.statusText ? ` (${response.statusText})` : ''}`);
            }
            const data = await response.json();
            if (isUnauthorizedResponse(data)) {
                handleUnauthorized(data, opts);
            }
            return data;
        } catch (err) {
            if (timeoutId) clearTimeout(timeoutId);
            throw err;
        }
    }

    async function requestPost(action, payload, options) {
        const opts = options || {};
        const url = normalizeEndpoint(getConfiguredEndpoint(opts.endpoint), DEFAULT_ENDPOINT).split('?')[0];
        const session = resolveSession(opts.session);
        const bodyData = Object.assign(
            { action },
            session
                ? {
                    token: session.token,
                    sessionToken: session.token,
                    email: session.email,
                    satker: session.satker
                }
                : {},
            payload || {}
        );

        const timeoutMs = typeof opts.timeoutMs === 'number' ? opts.timeoutMs : 0;
        const controller = timeoutMs > 0 ? new AbortController() : null;
        const timeoutId = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;

        try {
            const fetchOpts = {
                method: 'POST',
                headers: { 'Content-Type': 'text/plain;charset=utf-8' },
                body: JSON.stringify(bodyData)
            };
            if (controller) fetchOpts.signal = controller.signal;

            const response = await fetch(url, fetchOpts);
            if (timeoutId) clearTimeout(timeoutId);
            if (!response.ok) {
                throw new Error(`HTTP ${response.status}${response.statusText ? ` (${response.statusText})` : ''}`);
            }
            const data = await response.json();
            if (isUnauthorizedResponse(data)) {
                handleUnauthorized(data, opts);
            }
            return data;
        } catch (err) {
            if (timeoutId) clearTimeout(timeoutId);
            throw err;
        }
    }

    function fetchMonitoring(sessionArg, options) {
        const opts = options || {};
        const session = resolveSession(sessionArg);
        if (!session) return Promise.reject(new Error('Sesi RUWAI tidak ditemukan.'));
        return requestGet(Object.assign({}, opts, {
            params: Object.assign({
                token: session.token,
                sessionToken: session.token,
                email: session.email,
                satker: session.satker
            }, opts.params || {})
        }));
    }

    function fetchAgents(sessionArg, options) {
        const opts = options || {};
        const session = resolveSession(sessionArg);
        if (!session) return Promise.reject(new Error('Sesi RUWAI tidak ditemukan.'));
        return requestGet(Object.assign({ timeoutMs: 12000 }, opts, {
            params: Object.assign({
                mode: 'agents',
                token: session.token,
                sessionToken: session.token,
                email: session.email
            }, opts.params || {})
        }));
    }

    function verifyAdmin(sessionArg, options) {
        const opts = options || {};
        const session = resolveSession(sessionArg);
        if (!session) return Promise.reject(new Error('Sesi RUWAI tidak ditemukan.'));
        return requestGet(Object.assign({ timeoutMs: 12000 }, opts, {
            params: Object.assign({
                mode: 'verifyAdmin',
                token: session.token,
                sessionToken: session.token,
                email: session.email
            }, opts.params || {})
        }));
    }

    function verifySession(sessionArg, options) {
        const opts = options || {};
        const session = resolveSession(sessionArg);
        if (!session) return Promise.reject(new Error('Sesi RUWAI tidak ditemukan.'));
        return requestPost('verify_session', {}, Object.assign({}, opts, { session }));
    }

    function uploadBrs(sessionArg, filePayload, options) {
        const opts = options || {};
        const session = resolveSession(sessionArg);
        if (!session) return Promise.reject(new Error('Sesi RUWAI tidak ditemukan.'));
        return requestPost('uploadBrs', filePayload, Object.assign({}, opts, { session }));
    }

    function generateExecutiveReport(sessionArg, reportParams, options) {
        const opts = options || {};
        const session = resolveSession(sessionArg);
        if (!session) return Promise.reject(new Error('Sesi RUWAI tidak ditemukan.'));
        return requestPost('generateExecutiveReport', reportParams, Object.assign({}, opts, { session }));
    }

    function generateContentPackBrs(sessionOrPayload, payloadOrOptions, maybeOptions) {
        let sessionArg = null;
        let payload = {};
        let opts = {};

        if (sessionOrPayload && typeof sessionOrPayload === 'object' && sessionOrPayload.token) {
            sessionArg = sessionOrPayload;
            payload = (payloadOrOptions && typeof payloadOrOptions === 'object') ? payloadOrOptions : {};
            opts = (maybeOptions && typeof maybeOptions === 'object') ? maybeOptions : {};
        } else {
            payload = (sessionOrPayload && typeof sessionOrPayload === 'object') ? sessionOrPayload : {};
            opts = (payloadOrOptions && typeof payloadOrOptions === 'object') ? payloadOrOptions : {};
            sessionArg = opts.session || null;
        }

        const session = resolveSession(sessionArg);
        if (!session) {
            handleUnauthorized({ status: 'unauthorized', error: 'Sesi RUWAI tidak ditemukan.' }, opts);
            return Promise.reject(new Error('Sesi RUWAI tidak ditemukan.'));
        }

        return requestPost('generateContentPackBrs', payload, Object.assign({}, opts, { session }));
    }

    function fetchIssueClusters(sessionArg, options) {
        const opts = options || {};
        const session = resolveSession(sessionArg);
        if (!session) return Promise.reject(new Error('Sesi RUWAI tidak ditemukan.'));
        return requestGet(Object.assign({ timeoutMs: 15000 }, opts, {
            params: Object.assign({
                mode: 'issues', ...(kanal && kanal !== 'ALL' ? { kanal } : {}),
                token: session.token,
                sessionToken: session.token,
                email: session.email
            }, opts.params || {})
        }));
    }

    function triggerRefreshIssues(sessionArg, payload, options) {
        const opts = options || {};
        const session = resolveSession(sessionArg);
        if (!session) {
            handleUnauthorized({ status: 'unauthorized', error: 'Sesi RUWAI tidak ditemukan.' }, opts);
            return Promise.reject(new Error('Sesi RUWAI tidak ditemukan.'));
        }
        return requestPost('refreshIssues', payload || {}, Object.assign({ timeoutMs: 90000 }, opts, { session }));
    }

    const RuwaiApiInstance = Object.freeze({
        DEFAULT_ENDPOINT,
        getConfiguredEndpoint,
        normalizeEndpoint,
        buildUrl,
        isUnauthorizedResponse,
        requestGet,
        requestPost,
        fetchMonitoring,
        fetchAgents,
        fetchIssueClusters,
        triggerRefreshIssues,
        verifyAdmin,
        verifySession,
        uploadBrs,
        generateExecutiveReport,
        generateContentPackBrs
    });

    global.RuwaiApi = RuwaiApiInstance;
    global.RuwaiApiClient = RuwaiApiInstance;
})(window);
